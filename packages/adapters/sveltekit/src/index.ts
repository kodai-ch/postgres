/**
 * SvelteKit adapter for @kodai-ch/postgres
 * 
 * @example
 * // hooks.server.ts
 * import { createDatabaseHandle } from '@kodai-ch/postgres-sveltekit';
 * import { createDatabase } from '@kodai-ch/postgres-core';
 * 
 * const db = createDatabase(process.env.DATABASE_URL);
 * export const handle = createDatabaseHandle(db);
 * 
 * // +page.server.ts
 * import type { PageServerLoad } from './$types';
 * 
 * export const load: PageServerLoad = async ({ locals }) => {
 *   const users = await locals.db.execute(sql`SELECT * FROM users`);
 *   return { users };
 * };
 */

import type { Handle } from '@sveltejs/kit';
import type { Database } from '@kodai-ch/postgres-core';

declare global {
  namespace App {
    interface Locals {
      db: Database;
    }
  }
}

/**
 * Create a SvelteKit handle function that injects database into locals
 */
export function createDatabaseHandle(db: Database): Handle {
  return async ({ event, resolve }) => {
    event.locals.db = db;
    return resolve(event);
  };
}

/**
 * Get database from SvelteKit locals
 */
export function getDatabase(locals: App.Locals): Database {
  if (!locals.db) {
    throw new Error('Database not initialized. Did you add the database handle to hooks.server.ts?');
  }
  return locals.db;
}