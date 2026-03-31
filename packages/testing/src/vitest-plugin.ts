import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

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

export interface PostgresTestingPluginOptions {
  /** Path to migrations directory (defaults to auto-discovery) */
  migrationsPath?: string;
}

/**
 * Vitest plugin for PostgreSQL testing with PgLite.
 *
 * Automatically initializes the database template before tests run,
 * so migration time is not attributed to the first test.
 *
 * @example
 * // vitest.config.ts
 * import { defineConfig } from 'vitest/config';
 * import { postgresTesting } from '@kodai-ch/postgres-testing/vitest';
 *
 * export default defineConfig({
 *   plugins: [postgresTesting()],
 *   test: {
 *     environment: 'node',
 *   },
 * });
 *
 * @example
 * // With custom migrations path:
 * plugins: [postgresTesting({ migrationsPath: './custom/migrations' })]
 */
export function postgresTesting(options: PostgresTestingPluginOptions = {}) {
  const migrationsPath = options.migrationsPath ?? getMigrationsPath();

  // Set environment variables so the global setup and test fixtures know the plugin is configured
  process.env._POSTGRES_TESTING_MIGRATIONS_PATH = migrationsPath;
  process.env._POSTGRES_TESTING_PLUGIN_CONFIGURED = 'true';

  return {
    name: '@kodai-ch/postgres-testing',
    config() {
      return {
        test: {
          globalSetup: [
            join(__dirname, 'vitest-global-setup.js'),
          ],
        },
      };
    },
  };
}
