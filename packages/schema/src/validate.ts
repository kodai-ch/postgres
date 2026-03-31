/**
 * Schema validation - compare database with schema.sql
 */

import { Database } from '@kodai-ch/postgres-core';
import { extractSchema, SchemaExtractionOptions } from './extract.js';
import { readFile } from 'fs/promises';

export interface ValidationResult {
  valid: boolean;
  differences: string[];
}

/**
 * Validate that schema.sql matches the current database schema
 */
export async function validateSchema(
  db: Database,
  schemaPath: string,
  options?: SchemaExtractionOptions
): Promise<ValidationResult> {
  let expectedSchema: string;
  
  try {
    expectedSchema = await readFile(schemaPath, 'utf-8');
  } catch (error) {
    return {
      valid: false,
      differences: [`Schema file not found: ${schemaPath}`],
    };
  }

  const actualSchema = await extractSchema(db, options);

  // Normalize both schemas for comparison
  const normalizedExpected = normalizeSchema(expectedSchema);
  const normalizedActual = normalizeSchema(actualSchema);

  if (normalizedExpected === normalizedActual) {
    return { valid: true, differences: [] };
  }

  // Find differences
  const differences = findDifferences(normalizedExpected, normalizedActual);

  return {
    valid: false,
    differences,
  };
}

/**
 * Normalize schema for comparison
 */
function normalizeSchema(schema: string): string {
  return schema
    .split('\n')
    .map(line => line.trim())
    .filter(line => {
      // Remove comments and empty lines
      if (line.startsWith('--')) return false;
      if (line === '') return false;
      return true;
    })
    .join('\n')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Find differences between two schemas
 */
function findDifferences(expected: string, actual: string): string[] {
  const differences: string[] = [];

  if (expected === actual) {
    return differences;
  }

  differences.push('Schema does not match database');

  // Simple line-by-line comparison for better error messages
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');

  if (expectedLines.length !== actualLines.length) {
    differences.push(`Expected ${expectedLines.length} lines, got ${actualLines.length}`);
  }

  // Check for missing CREATE statements
  const expectedCreates = extractCreateStatements(expected);
  const actualCreates = extractCreateStatements(actual);

  for (const stmt of expectedCreates) {
    if (!actualCreates.includes(stmt)) {
      differences.push(`Missing in database: ${stmt}`);
    }
  }

  for (const stmt of actualCreates) {
    if (!expectedCreates.includes(stmt)) {
      differences.push(`Missing in schema.sql: ${stmt}`);
    }
  }

  return differences;
}

function extractCreateStatements(schema: string): string[] {
  const statements: string[] = [];
  const lines = schema.split('\n');
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('create table ') || 
        trimmed.startsWith('create index ') ||
        trimmed.startsWith('create unique index ') ||
        trimmed.startsWith('create view ') ||
        trimmed.startsWith('create function ') ||
        trimmed.startsWith('create or replace function ')) {
      statements.push(trimmed);
    }
  }

  return statements;
}