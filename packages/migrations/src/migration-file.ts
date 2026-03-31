/**
 * Migration file utilities
 */

import { readdir, readFile, writeFile, mkdir, access } from 'fs/promises';
import { join, basename } from 'path';

export interface Migration {
  id: string;
  name: string;
  timestamp: number;
  up: string;
  down: string;
  filename: string;
}

/**
 * Parse a migration file content
 */
export function parseMigration(content: string, filename: string): Migration {
  // Extract timestamp and name from filename (e.g., 20240331120000_add_users_table.sql)
  const match = basename(filename).match(/^(\d+)_(.+)\.sql$/);
  if (!match) {
    throw new Error(`Invalid migration filename: ${filename}`);
  }

  const [, timestampStr, name] = match;
  const timestamp = parseInt(timestampStr, 10);

  // Split content by -- Up and -- Down markers
  const upMatch = content.match(/--\s*[Uu]p\s*\n/);
  const downMatch = content.match(/--\s*[Dd]own\s*\n/);

  if (!upMatch) {
    throw new Error(`Migration ${filename} missing -- Up marker`);
  }

  let up = '';
  let down = '';

  const upStart = content.indexOf(upMatch[0]) + upMatch[0].length;
  
  if (downMatch) {
    const downStart = content.indexOf(downMatch[0]) + downMatch[0].length;
    up = content.slice(upStart, content.indexOf(downMatch[0])).trim();
    down = content.slice(downStart).trim();
  } else {
    up = content.slice(upStart).trim();
  }

  return {
    id: timestampStr,
    name: name.replace(/_/g, ' '),
    timestamp,
    up,
    down,
    filename,
  };
}

/**
 * Load all migrations from a directory
 */
export async function loadMigrations(migrationsPath: string): Promise<Migration[]> {
  try {
    await access(migrationsPath);
  } catch {
    return [];
  }

  const files = await readdir(migrationsPath);
  const migrationFiles = files
    .filter(f => f.endsWith('.sql'))
    .sort();

  const migrations: Migration[] = [];
  
  for (const file of migrationFiles) {
    const content = await readFile(join(migrationsPath, file), 'utf-8');
    migrations.push(parseMigration(content, file));
  }

  return migrations;
}

/**
 * Generate a new migration file
 */
export async function generateMigration(
  migrationsPath: string,
  name: string
): Promise<string> {
  await mkdir(migrationsPath, { recursive: true });

  const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const sanitizedName = name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const filename = `${timestamp}_${sanitizedName}.sql`;
  const filepath = join(migrationsPath, filename);

  const template = `-- Up
-- Write your migration here

-- Down
-- Write your rollback here
`;

  await writeFile(filepath, template);
  return filepath;
}

/**
 * Get migration filename from ID
 */
export function getMigrationFilename(id: string, name: string): string {
  const sanitizedName = name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  return `${id}_${sanitizedName}.sql`;
}