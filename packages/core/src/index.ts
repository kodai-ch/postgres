/**
 * @kodai-ch/postgres-core
 * 
 * Type-safe PostgreSQL query builder using tagged template literals
 */

export { 
  sql, 
  sqlJoin, 
  raw, 
  identifier,
  literal,
  SqlQuery, 
  QueryResult 
} from './sql.js';
export { 
  Database, 
  Transaction, 
  DatabaseConfig, 
  createDatabase,
  IDatabase,
  ITransaction
} from './database.js';