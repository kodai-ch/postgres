/**
 * Migration runner - executes migrations on PostgreSQL database
 */

import { IDatabase, ITransaction, sql } from "@kodai-ch/postgres-core";
import { Migration, loadMigrations } from "./migration-file.js";

const MIGRATIONS_TABLE = "kodai_migrations";

export interface MigrationRecord {
  id: string;
  name: string;
  executed_at: Date;
}

export interface MigrationRunnerConfig {
  database: IDatabase;
  migrationsPath: string;
}

export class MigrationRunner {
  private db: IDatabase;
  private migrationsPath: string;

  constructor(config: MigrationRunnerConfig) {
    this.db = config.database;
    this.migrationsPath = config.migrationsPath;
  }

  /**
   * Initialize the migrations table
   */
  async init(): Promise<void> {
    await this.db.execute(sql`
      CREATE TABLE IF NOT EXISTS ${sql.identifier(MIGRATIONS_TABLE)} (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        executed_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
  }

  /**
   * Get list of applied migrations
   */
  async getAppliedMigrations(): Promise<MigrationRecord[]> {
    try {
      return await this.db.execute<MigrationRecord>(
        sql`SELECT id, name, executed_at FROM ${sql.identifier(MIGRATIONS_TABLE)} ORDER BY id`,
      );
    } catch {
      return [];
    }
  }

  /**
   * Get pending migrations
   */
  async getPendingMigrations(): Promise<Migration[]> {
    const allMigrations = await loadMigrations(this.migrationsPath);
    const applied = await this.getAppliedMigrations();
    const appliedIds = new Set(applied.map((m) => m.id));

    return allMigrations.filter((m) => !appliedIds.has(m.id));
  }

  /**
   * Split SQL into individual statements
   */
  private splitStatements(sql: string): string[] {
    return sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);
  }

  /**
   * Execute SQL statements within a transaction
   */
  private async executeStatements(tx: ITransaction, sqlText: string): Promise<void> {
    const statements = this.splitStatements(sqlText);
    for (const statement of statements) {
      await tx.execute(sql.raw(statement));
    }
  }

  /**
   * Run pending migrations
   */
  async run(): Promise<Migration[]> {
    await this.init();
    const pending = await this.getPendingMigrations();
    const applied: Migration[] = [];

    for (const migration of pending) {
      await this.db.transaction(async (tx: ITransaction) => {
        // Execute migration
        await this.executeStatements(tx, migration.up);

        // Record migration
        await tx.execute(sql`
          INSERT INTO ${sql.identifier(MIGRATIONS_TABLE)} (id, name)
          VALUES (${migration.id}, ${migration.name})
        `);
      });

      applied.push(migration);
      console.log(`✓ Applied migration: ${migration.id}_${migration.name}`);
    }

    return applied;
  }

  /**
   * Rollback the last N migrations
   */
  async rollback(steps: number = 1): Promise<Migration[]> {
    await this.init();
    const applied = await this.getAppliedMigrations();
    const toRollback = applied.slice(-steps);
    const allMigrations = await loadMigrations(this.migrationsPath);
    const rolledBack: Migration[] = [];

    for (const record of toRollback.reverse()) {
      const migration = allMigrations.find((m) => m.id === record.id);
      if (!migration) {
        throw new Error(
          `Migration ${record.id} not found in migrations directory`,
        );
      }

      if (!migration.down) {
        throw new Error(`Migration ${migration.id} has no down migration`);
      }

      await this.db.transaction(async (tx: ITransaction) => {
        // Execute rollback
        await this.executeStatements(tx, migration.down);

        // Remove migration record
        await tx.execute(sql`
          DELETE FROM ${sql.identifier(MIGRATIONS_TABLE)}
          WHERE id = ${migration.id}
        `);
      });

      rolledBack.push(migration);
      console.log(`✓ Rolled back migration: ${migration.id}_${migration.name}`);
    }

    return rolledBack;
  }

  /**
   * Get migration status
   */
  async status(): Promise<{
    applied: MigrationRecord[];
    pending: Migration[];
  }> {
    await this.init();
    const applied = await this.getAppliedMigrations();
    const pending = await this.getPendingMigrations();

    return { applied, pending };
  }
}
