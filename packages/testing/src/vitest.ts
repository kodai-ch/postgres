/**
 * Vitest integration for PostgreSQL testing
 *
 * Provides test fixtures for isolated database instances using PgLite.
 *
 * ⚠️ Requires the postgresTesting plugin to be configured in vitest.config.ts.
 *
 * @example
 * // vitest.config.ts
 * import { defineConfig } from 'vitest/config';
 * import { postgresTesting } from '@kodai-ch/postgres-testing/vitest-plugin';
 *
 * export default defineConfig({
 *   plugins: [postgresTesting()],
 * });
 *
 * @example
 * // users.test.ts
 * import { test } from '@kodai-ch/postgres-testing/vitest';
 * import { sql } from '@kodai-ch/postgres-core';
 *
 * test('creates a user', async ({ db }) => {
 *   await db.execute(sql`INSERT INTO users (name) VALUES ('John')`);
 *   const user = await db.queryOne(sql`SELECT * FROM users WHERE name = 'John'`);
 *   expect(user).not.toBeNull();
 * });
 */

import { test as baseTest } from 'vitest';
import { readFile } from 'fs/promises';
import { TestDatabase, PgLiteDatabase } from './database.js';
import { getTemplatePath } from './vitest-global-setup.js';
import { PGlite } from '@electric-sql/pglite';

export interface PostgresTestContext {
  db: TestDatabase;
}

export interface PostgresTestOptions {
  migrationsPath: string;
}

function throwPluginNotConfiguredError(): never {
  throw new Error(
    'PostgreSQL testing plugin not configured.\n\n' +
      'Add the plugin to your vitest.config.ts:\n\n' +
      '  import { defineConfig } from "vitest/config";\n' +
      '  import { postgresTesting } from "@kodai-ch/postgres-testing/vitest-plugin";\n\n' +
      '  export default defineConfig({\n' +
      '    plugins: [postgresTesting()],\n' +
      '  });'
  );
}

async function createTestDatabase(): Promise<TestDatabase> {
  const templatePath = getTemplatePath();

  if (!templatePath) {
    throwPluginNotConfiguredError();
  }

  // Load the template tarball and create a new PGlite instance from it
  const templateData = await readFile(templatePath);
  const tarball = new Blob([templateData]);

  const pglite = new PGlite({ loadDataDir: tarball });

  // Wait for PGlite to be ready
  await pglite.waitReady;

  // Create a Database adapter
  const db = new PgLiteDatabase(pglite);

  return new TestDatabase(pglite, db, { migrationsPath: '' });
}

/**
 * Create a custom Vitest test fixture with PostgreSQL support.
 *
 * ⚠️ Requires the postgresTesting plugin to be configured in vitest.config.ts.
 *
 * @example
 * // vitest.config.ts
 * import { defineConfig } from 'vitest/config';
 * import { postgresTesting } from '@kodai-ch/postgres-testing/vitest-plugin';
 *
 * export default defineConfig({
 *   plugins: [postgresTesting({ migrationsPath: './custom/migrations' })],
 * });
 *
 * @example
 * // my-test.test.ts
 * import { createPostgresTest } from '@kodai-ch/postgres-testing/vitest';
 *
 * const test = createPostgresTest({ migrationsPath: './custom/migrations' });
 *
 * test('creates a user', async ({ db }) => {
 *   // db is a fresh TestDatabase instance
 * });
 */
export function createPostgresTest(options: PostgresTestOptions) {
  // Validate plugin is configured by checking if template path exists
  if (!getTemplatePath()) {
    throwPluginNotConfiguredError();
  }

  return baseTest.extend<PostgresTestContext>({
    db: async ({}, use) => {
      const db = await createTestDatabase();
      await use(db);
      await db.close();
    },
  });
}

/**
 * Default test export with database fixture.
 *
 * ⚠️ Requires the postgresTesting plugin to be configured in vitest.config.ts.
 *
 * @example
 * // vitest.config.ts
 * import { defineConfig } from 'vitest/config';
 * import { postgresTesting } from '@kodai-ch/postgres-testing/vitest-plugin';
 *
 * export default defineConfig({
 *   plugins: [postgresTesting()],
 * });
 *
 * @example
 * // users.test.ts
 * import { test } from '@kodai-ch/postgres-testing/vitest';
 *
 * test('my test', async ({ db }) => {
 *   // db is a fresh TestDatabase instance
 * });
 */
export const test = baseTest.extend<PostgresTestContext>({
  db: async ({}, use) => {
    const db = await createTestDatabase();
    await use(db);
    await db.close();
  },
});

export { expect, describe, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
