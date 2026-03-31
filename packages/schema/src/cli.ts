#!/usr/bin/env node

/**
 * Schema CLI
 * 
 * Commands:
 *   postgres-schema              Generate schema.sql from database
 *   postgres-schema --check      Validate schema.sql against database (CI)
 */

import { Command, OptionValues } from 'commander';
import { createDatabase } from '@kodai-ch/postgres-core';
import { extractSchema } from './extract.js';
import { validateSchema } from './validate.js';
import { writeFile } from 'fs/promises';
import { resolve } from 'path';

const program = new Command();

program
  .name('postgres-schema')
  .description('PostgreSQL schema management')
  .version('0.1.0')
  .option('-c, --check', 'Check if schema.sql is up to date (CI mode)')
  .option('-o, --output <path>', 'Output path for schema.sql', './schema.sql')
  .option('--no-tables', 'Exclude tables from schema')
  .option('--no-indexes', 'Exclude indexes from schema')
  .option('--no-constraints', 'Exclude constraints from schema')
  .option('--no-functions', 'Exclude functions from schema')
  .option('--no-views', 'Exclude views from schema')
  .option('--triggers', 'Include triggers in schema');

program.action(async (options: OptionValues) => {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error('Error: DATABASE_URL environment variable is required');
    process.exit(1);
  }

  const db = createDatabase(connectionString);
  const outputPath = resolve(options.output);

  try {
    if (options.check) {
      // Validation mode
      console.log('Checking schema...');
      const result = await validateSchema(db, outputPath, {
        includeTables: options.tables,
        includeIndexes: options.indexes,
        includeConstraints: options.constraints,
        includeFunctions: options.functions,
        includeViews: options.views,
        includeTriggers: options.triggers,
      });

      if (result.valid) {
        console.log('✓ Schema is up to date');
        process.exit(0);
      } else {
        console.error('✗ Schema is out of date:');
        for (const diff of result.differences) {
          console.error(`  - ${diff}`);
        }
        console.error(`\nRun 'postgres-schema' to regenerate ${outputPath}`);
        process.exit(1);
      }
    } else {
      // Generation mode
      console.log('Extracting schema from database...');
      const schema = await extractSchema(db, {
        includeTables: options.tables,
        includeIndexes: options.indexes,
        includeConstraints: options.constraints,
        includeFunctions: options.functions,
        includeViews: options.views,
        includeTriggers: options.triggers,
      });

      await writeFile(outputPath, schema);
      console.log(`✓ Schema written to ${outputPath}`);
    }
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  } finally {
    await db.close();
  }
});

program.parse();