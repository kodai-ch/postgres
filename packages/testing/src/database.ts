/**
 * PgLite test database utilities
 */

import { PGlite, type PGliteInterface } from "@electric-sql/pglite";
import { IDatabase, ITransaction, SqlQuery, QueryResult } from "@kodai-ch/postgres-core";
import { MigrationRunner } from "@kodai-ch/postgres-migrations";

export interface TestDatabaseConfig {
  migrationsPath: string;
}

/**
 * PgLite-backed transaction implementation
 */
class PgLiteTransaction implements ITransaction {
  constructor(private pglite: PGliteInterface) {}

  async query<T = unknown>(sqlQuery: SqlQuery): Promise<QueryResult<T>> {
    const result = await this.pglite.query(sqlQuery.text, sqlQuery.values);
    return {
      rows: (result.rows || []) as T[],
      rowCount: result.rows?.length || 0,
      command: (result as any).command || "",
    };
  }

  async execute<T = unknown>(sqlQuery: SqlQuery): Promise<T[]> {
    const result = await this.query<T>(sqlQuery);
    return result.rows;
  }

  async queryOne<T = unknown>(sqlQuery: SqlQuery): Promise<T | null> {
    const result = await this.query<T>(sqlQuery);
    return result.rows[0] ?? null;
  }

  async savepoint(name: string): Promise<void> {
    await this.pglite.query(`SAVEPOINT ${name}`);
  }

  async rollbackTo(name: string): Promise<void> {
    await this.pglite.query(`ROLLBACK TO SAVEPOINT ${name}`);
  }

  async releaseSavepoint(name: string): Promise<void> {
    await this.pglite.query(`RELEASE SAVEPOINT ${name}`);
  }
}

/**
 * PgLite-backed database implementation
 */
export class PgLiteDatabase implements IDatabase {
  constructor(private pglite: PGliteInterface) {}

  async query<T = unknown>(query: SqlQuery): Promise<QueryResult<T>> {
    const result = await this.pglite.query(query.text, query.values);
    return {
      rows: (result.rows || []) as T[],
      rowCount: result.rows?.length || 0,
      command: (result as any).command || "",
    };
  }

  async execute<T = unknown>(query: SqlQuery): Promise<T[]> {
    const result = await this.query<T>(query);
    return result.rows;
  }

  async queryOne<T = unknown>(query: SqlQuery): Promise<T | null> {
    const result = await this.query<T>(query);
    return result.rows[0] ?? null;
  }

  async queryExactlyOne<T = unknown>(query: SqlQuery): Promise<T> {
    const result = await this.query<T>(query);
    if (result.rows.length === 0) {
      throw new Error('Expected exactly one row, but got none');
    }
    if (result.rows.length > 1) {
      throw new Error(`Expected exactly one row, but got ${result.rows.length}`);
    }
    return result.rows[0];
  }

  async transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T> {
    await this.pglite.query("BEGIN");
    const tx = new PgLiteTransaction(this.pglite);
    try {
      const result = await fn(tx);
      await this.pglite.query("COMMIT");
      return result;
    } catch (error) {
      await this.pglite.query("ROLLBACK");
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.pglite.close();
  }
}

/**
 * Test database manager that handles PgLite instances
 */
export class TestDatabase {
  private pglite: PGliteInterface;
  private db: IDatabase;
  private config: TestDatabaseConfig;

  constructor(pglite: PGliteInterface, db: IDatabase, config: TestDatabaseConfig) {
    this.pglite = pglite;
    this.db = db;
    this.config = config;
  }

  /**
   * Get the underlying database interface
   */
  get database(): IDatabase {
    return this.db;
  }

  /**
   * Execute a query on the test database
   */
  async execute<T = unknown>(query: SqlQuery): Promise<T[]> {
    return this.db.execute<T>(query);
  }

  /**
   * Execute a query returning a single row
   */
  async queryOne<T = unknown>(query: SqlQuery): Promise<T | null> {
    return this.db.queryOne<T>(query);
  }

  /**
   * Run a transaction
   */
  async transaction<T>(fn: (db: IDatabase) => Promise<T>): Promise<T> {
    return this.db.transaction(async (txn) => {
      // Create a transaction-wrapped database interface
      const txnDb: IDatabase = {
        query: txn.query.bind(txn),
        execute: txn.execute.bind(txn),
        queryOne: txn.queryOne.bind(txn),
        queryExactlyOne: async <T = unknown>(query: SqlQuery): Promise<T> => {
          const result = await txn.query<T>(query);
          if (result.rows.length === 0) {
            throw new Error('Expected exactly one row, but got none');
          }
          if (result.rows.length > 1) {
            throw new Error(`Expected exactly one row, but got ${result.rows.length}`);
          }
          return result.rows[0];
        },
        transaction: async <T>(_fn: (tx: ITransaction) => Promise<T>): Promise<T> => {
          throw new Error('Nested transactions are not supported in PgLite');
        },
        close: async (): Promise<void> => {
          // No-op in transaction context
        },
      };
      return await fn(txnDb);
    });
  }

  /**
   * Close the test database connection
   */
  async close(): Promise<void> {
    await this.pglite.close();
  }
}

/**
 * Factory for creating test databases with migrations
 * 
 * Uses PGlite's clone functionality to efficiently create isolated test databases.
 * The first call to create() initializes a template database with all migrations applied,
 * then subsequent calls clone this template for fast test isolation.
 */
export class TestDatabaseFactory {
  private config: TestDatabaseConfig;
  private templatePglite: PGliteInterface | null = null;

  constructor(config: TestDatabaseConfig) {
    this.config = config;
  }

  /**
   * Initialize the template database with migrations applied.
   * This is called automatically on first use, but can be called manually
   * in global setup to ensure migrations run before tests start.
   */
  async initialize(): Promise<void> {
    if (this.templatePglite) {
      return;
    }

    // Create template database with migrations applied
    this.templatePglite = new PGlite();
    const db = new PgLiteDatabase(this.templatePglite);

    const runner = new MigrationRunner({
      database: db,
      migrationsPath: this.config.migrationsPath,
    });
    await runner.run();
  }

  /**
   * Clean up the template database.
   * Call this in global teardown to release resources.
   */
  async cleanup(): Promise<void> {
    if (this.templatePglite) {
      await this.templatePglite.close();
      this.templatePglite = null;
    }
  }

  /**
   * Create a fresh test database with migrations applied
   * 
   * Uses PGlite's clone() method for fast database creation after the first call.
   */
  async create(): Promise<TestDatabase> {
    // Ensure template is initialized
    await this.initialize();

    // Clone the template database (much faster than running migrations)
    const pglite = await this.templatePglite!.clone();

    // Create a Database adapter that uses the cloned PgLite
    const db = new PgLiteDatabase(pglite);

    return new TestDatabase(pglite, db, this.config);
  }
}
