/**
 * TanStack Start adapter for @kodai-ch/postgres
 * 
 * @example
 * // app.config.ts or similar
 * import { createDatabase } from '@kodai-ch/postgres-core';
 * import { createDatabaseMiddleware } from '@kodai-ch/postgres-tanstack-start';
 * 
 * const db = createDatabase(process.env.DATABASE_URL);
 * 
 * export default defineConfig({
 *   server: {
 *     middleware: [
 *       createDatabaseMiddleware(db)
 *     ]
 *   }
 * });
 * 
 * // In server functions
 * import { getDatabase } from '@kodai-ch/postgres-tanstack-start';
 * import { createServerFn } from '@tanstack/react-start';
 * 
 * export const getUsers = createServerFn({
 *   method: 'GET',
 * }).handler(async () => {
 *   const db = getDatabase();
 *   return db.execute(sql`SELECT * FROM users`);
 * });
 */

import type { Database } from '@kodai-ch/postgres-core';

// Store database in async context (can be replaced with AsyncLocalStorage in Node 14.8+)
let globalDatabase: Database | null = null;

/**
 * Create middleware that injects database into the request context
 * 
 * Note: This is a simplified implementation. In production, you'd use
 * AsyncLocalStorage or similar to properly scope the database per request.
 */
export function createDatabaseMiddleware(db: Database) {
  globalDatabase = db;
  
  return async (request: Request, next: () => Promise<Response>): Promise<Response> => {
    // In a real implementation, you might want to create a request-scoped
    // database connection here using AsyncLocalStorage
    return next();
  };
}

/**
 * Get the database instance
 * 
 * Note: In a real implementation with AsyncLocalStorage, this would retrieve
 * the request-scoped database instance.
 */
export function getDatabase(): Database {
  if (!globalDatabase) {
    throw new Error(
      'Database not initialized. ' +
      'Did you add the database middleware to your TanStack Start config?'
    );
  }
  return globalDatabase;
}

/**
 * Set the global database instance
 * Useful for testing or custom initialization
 */
export function setDatabase(db: Database): void {
  globalDatabase = db;
}