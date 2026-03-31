#!/usr/bin/env node

/**
 * Migration CLI
 * 
 * Commands:
 *   postgres-migrate generate --name <name>    Create a new migration
 *   postgres-migrate run                      Run pending migrations
 *   postgres-migrate rollback --steps <n>     Rollback migrations
 *   postgres-migrate status                   Show migration status
 */

import { Command } from 'commander';
import { createDatabase, Database } from '@kodai-ch/postgres-core';
import { generateMigration } from './migration-file.js';
import { MigrationRunner } from './runner.js';
import { existsSync } from 'fs';
import { resolve } from 'path';

const program = new Command();

program
  .name('postgres-migrate')
  .description('PostgreSQL migration CLI')
  .version('0.1.0');

// Helper to load database connection
async function loadDatabase(): Promise<Database> {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error('Error: DATABASE_URL environment variable is required');
    process.exit(1);
  }

  return createDatabase(connectionString);
}

// Helper to get migrations path
function getMigrationsPath(): string {
  const path = process.env.MIGRATIONS_PATH || './migrations';
  return resolve(path);
}

program
  .command('generate')
  .description('Create a new migration file')
  .requiredOption('-n, --name <name>', 'Migration name')
  .action(async (options) => {
    const migrationsPath = getMigrationsPath();
    const filepath = await generateMigration(migrationsPath, options.name);
    console.log(`✓ Created migration: ${filepath}`);
  });

program
  .command('run')
  .description('Run pending migrations')
  .action(async () => {
    const db = await loadDatabase();
    const migrationsPath = getMigrationsPath();
    
    try {
      if (!existsSync(migrationsPath)) {
        console.error(`Error: Migrations directory not found: ${migrationsPath}`);
        process.exit(1);
      }

      const runner = new MigrationRunner({ database: db, migrationsPath });
      const applied = await runner.run();
      
      if (applied.length === 0) {
        console.log('No pending migrations');
      } else {
        console.log(`\nApplied ${applied.length} migration(s)`);
      }
    } finally {
      await db.close();
    }
  });

program
  .command('rollback')
  .description('Rollback migrations')
  .option('-s, --steps <number>', 'Number of migrations to rollback', '1')
  .action(async (options) => {
    const db = await loadDatabase();
    const migrationsPath = getMigrationsPath();
    const steps = parseInt(options.steps, 10);

    try {
      const runner = new MigrationRunner({ database: db, migrationsPath });
      const rolledBack = await runner.rollback(steps);
      
      if (rolledBack.length === 0) {
        console.log('No migrations to rollback');
      } else {
        console.log(`\nRolled back ${rolledBack.length} migration(s)`);
      }
    } finally {
      await db.close();
    }
  });

program
  .command('status')
  .description('Show migration status')
  .action(async () => {
    const db = await loadDatabase();
    const migrationsPath = getMigrationsPath();

    try {
      const runner = new MigrationRunner({ database: db, migrationsPath });
      const { applied, pending } = await runner.status();

      console.log('\nApplied migrations:');
      if (applied.length === 0) {
        console.log('  (none)');
      } else {
        for (const m of applied) {
          console.log(`  ✓ ${m.id} - ${m.name} (${m.executed_at.toISOString()})`);
        }
      }

      console.log('\nPending migrations:');
      if (pending.length === 0) {
        console.log('  (none)');
      } else {
        for (const m of pending) {
          console.log(`  ○ ${m.id} - ${m.name}`);
        }
      }

      console.log(`\nTotal: ${applied.length} applied, ${pending.length} pending`);
    } finally {
      await db.close();
    }
  });

program.parse();