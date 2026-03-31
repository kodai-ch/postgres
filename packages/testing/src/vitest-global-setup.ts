import { existsSync } from 'fs';
import { writeFile, unlink, mkdir } from 'fs/promises';
import { dirname, join } from 'path';
import { PGlite } from '@electric-sql/pglite';
import { PgLiteDatabase } from './database.js';
import { MigrationRunner } from '@kodai-ch/postgres-migrations';

// Path to the dumped template database
let templatePath: string | null = null;

// Directory for storing the template (in project root for guaranteed permissions)
const TEMPLATE_DIR_NAME = '.postgres-testing';

function findProjectRoot(): string | null {
  let currentDir = process.cwd();
  while (currentDir !== dirname(currentDir)) {
    if (existsSync(join(currentDir, 'package.json'))) {
      return currentDir;
    }
    currentDir = dirname(currentDir);
  }
  return null;
}

function getMigrationsPath(): string {
  const pluginPath = process.env._POSTGRES_TESTING_MIGRATIONS_PATH;
  if (pluginPath) {
    return pluginPath;
  }

  const envPath = process.env.MIGRATIONS_PATH;
  if (envPath) {
    return envPath;
  }

  const projectRoot = findProjectRoot();
  if (projectRoot) {
    const migrationsPath = join(projectRoot, 'migrations');
    if (existsSync(migrationsPath)) {
      return migrationsPath;
    }
  }

  throw new Error(
    'Migrations path not found. Set MIGRATIONS_PATH environment variable, ' +
      'create a "migrations" directory at your project root.'
  );
}

// Global setup function - runs before all tests
export default async function setup() {
  const migrationsPath = getMigrationsPath();

  // Find project root
  const projectRoot = findProjectRoot();
  if (!projectRoot) {
    throw new Error(
      'Could not find project root. Make sure you have a package.json file.'
    );
  }

  // Clean up any existing template first
  await cleanupExistingTemplate(projectRoot);

  // Create template database
  console.log('[postgres-testing] Creating database template...');
  const pglite = new PGlite();
  const db = new PgLiteDatabase(pglite);

  // Run migrations
  const runner = new MigrationRunner({
    database: db,
    migrationsPath,
  });
  await runner.run();

  // Dump the database to a tarball
  const dump = await pglite.dumpDataDir();

  // Create template directory in project root (ensures proper permissions)
  const templateDir = join(projectRoot, TEMPLATE_DIR_NAME);
  await mkdir(templateDir, { recursive: true });

  // Save template to project directory
  templatePath = join(templateDir, 'template.tar.gz');
  await writeFile(templatePath, Buffer.from(await dump.arrayBuffer()));

  // Close the template database
  await pglite.close();

  // Set env var so test workers can find the template
  process.env._POSTGRES_TESTING_TEMPLATE_PATH = templatePath;

  console.log('[postgres-testing] Database template created at', templatePath);
}

// Teardown function - runs after all tests
export async function teardown() {
  // Try to clean up using the stored path first
  if (templatePath) {
    try {
      await unlink(templatePath);
      console.log('[postgres-testing] Database template cleaned up');
    } catch {
      // Ignore cleanup errors
    }
    templatePath = null;
  }

  // Also try to clean up using env var (in case module state was lost)
  const envPath = process.env._POSTGRES_TESTING_TEMPLATE_PATH;
  if (envPath) {
    try {
      await unlink(envPath);
      console.log('[postgres-testing] Database template cleaned up');
    } catch {
      // Ignore cleanup errors
    }
    delete process.env._POSTGRES_TESTING_TEMPLATE_PATH;
  }
}

async function cleanupExistingTemplate(projectRoot: string): Promise<void> {
  const templateDir = join(projectRoot, TEMPLATE_DIR_NAME);
  const templateFile = join(templateDir, 'template.tar.gz');
  if (existsSync(templateFile)) {
    try {
      await unlink(templateFile);
      console.log('[postgres-testing] Cleaned up existing template');
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Get the path to the template database tarball.
 * Called by test workers to load the template.
 * @internal
 */
export function getTemplatePath(): string | null {
  return process.env._POSTGRES_TESTING_TEMPLATE_PATH ?? null;
}
