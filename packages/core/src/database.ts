/**
 * Database connection and query execution
 */

import { Pool, PoolClient, PoolConfig, Client } from 'pg';
import { SqlQuery, QueryResult } from './sql.js';

export interface DatabaseConfig extends PoolConfig {
  connectionString?: string;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  ssl?: boolean | object;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
}

/**
 * Transaction interface for atomic operations
 */
export interface ITransaction {
  /**
   * Execute a query within the transaction
   */
  query<T = unknown>(sqlQuery: SqlQuery): Promise<QueryResult<T>>;

  /**
   * Execute a query returning rows
   */
  execute<T = unknown>(sqlQuery: SqlQuery): Promise<T[]>;

  /**
   * Execute a query returning a single row or null
   */
  queryOne<T = unknown>(sqlQuery: SqlQuery): Promise<T | null>;

  /**
   * Create a savepoint within the transaction
   */
  savepoint(name: string): Promise<void>;

  /**
   * Rollback to a savepoint
   */
  rollbackTo(name: string): Promise<void>;

  /**
   * Release a savepoint
   */
  releaseSavepoint(name: string): Promise<void>;
}

/**
 * Database interface for query execution
 */
export interface IDatabase {
  /**
   * Execute a SQL query and return typed results
   */
  query<T = unknown>(query: SqlQuery): Promise<QueryResult<T>>;

  /**
   * Execute a SQL query (convenience method)
   */
  execute<T = unknown>(query: SqlQuery): Promise<T[]>;

  /**
   * Execute a query returning a single row or null
   */
  queryOne<T = unknown>(query: SqlQuery): Promise<T | null>;

  /**
   * Execute a query returning exactly one row, throws if not found
   */
  queryExactlyOne<T = unknown>(query: SqlQuery): Promise<T>;

  /**
   * Begin a transaction
   */
  transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T>;

  /**
   * Close the connection pool
   */
  close(): Promise<void>;
}

/**
 * Transaction context for atomic operations
 */
export class Transaction implements ITransaction {
  constructor(private client: PoolClient) {}

  /**
   * Execute a query within the transaction
   */
  async query<T = unknown>(sqlQuery: SqlQuery): Promise<QueryResult<T>> {
    const result = await this.client.query(sqlQuery.text, sqlQuery.values);
    return {
      rows: result.rows as T[],
      rowCount: result.rowCount || 0,
      command: result.command,
    };
  }

  /**
   * Execute a query returning rows
   */
  async execute<T = unknown>(sqlQuery: SqlQuery): Promise<T[]> {
    const result = await this.query<T>(sqlQuery);
    return result.rows;
  }

  /**
   * Execute a query returning a single row or null
   */
  async queryOne<T = unknown>(sqlQuery: SqlQuery): Promise<T | null> {
    const result = await this.query<T>(sqlQuery);
    return result.rows[0] ?? null;
  }

  /**
   * Create a savepoint within the transaction
   */
  async savepoint(name: string): Promise<void> {
    await this.client.query(`SAVEPOINT ${name}`);
  }

  /**
   * Rollback to a savepoint
   */
  async rollbackTo(name: string): Promise<void> {
    await this.client.query(`ROLLBACK TO SAVEPOINT ${name}`);
  }

  /**
   * Release a savepoint
   */
  async releaseSavepoint(name: string): Promise<void> {
    await this.client.query(`RELEASE SAVEPOINT ${name}`);
  }
}

/**
 * PostgreSQL database implementation using node-postgres
 */
export class Database implements IDatabase {
  private pool: Pool;

  constructor(config: DatabaseConfig) {
    this.pool = new Pool(config);
  }

  /**
   * Execute a SQL query and return typed results
   */
  async query<T = unknown>(query: SqlQuery): Promise<QueryResult<T>> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(query.text, query.values);
      return {
        rows: result.rows as T[],
        rowCount: result.rowCount || 0,
        command: result.command,
      };
    } finally {
      client.release();
    }
  }

  /**
   * Execute a SQL query (convenience method)
   */
  async execute<T = unknown>(query: SqlQuery): Promise<T[]> {
    const result = await this.query<T>(query);
    return result.rows;
  }

  /**
   * Execute a query returning a single row or null
   */
  async queryOne<T = unknown>(query: SqlQuery): Promise<T | null> {
    const result = await this.query<T>(query);
    return result.rows[0] ?? null;
  }

  /**
   * Execute a query returning exactly one row, throws if not found
   */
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

  /**
   * Begin a transaction
   */
  async transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const tx = new Transaction(client);
    
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Close the connection pool
   */
  async close(): Promise<void> {
    await this.pool.end();
  }

  /**
   * Get a raw pool client for advanced use cases
   */
  async connect(): Promise<PoolClient> {
    return this.pool.connect();
  }
}

/**
 * Create a database connection from a connection string or config
 */
export function createDatabase(config: DatabaseConfig | string): Database {
  if (typeof config === 'string') {
    return new Database({ connectionString: config });
  }
  return new Database(config);
}
