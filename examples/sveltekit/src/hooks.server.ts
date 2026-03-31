import { createDatabaseHandle } from '@kodai-ch/postgres-sveltekit';
import { createDatabase } from '@kodai-ch/postgres-core';

const db = createDatabase(process.env.DATABASE_URL || 'postgres://localhost:5432/myapp');

export const handle = createDatabaseHandle(db);