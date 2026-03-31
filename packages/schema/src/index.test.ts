import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { extractSchema, SchemaExtractionOptions } from './extract.js';
import { validateSchema, ValidationResult } from './validate.js';

// Mock dependencies
vi.mock('./extract.js', () => ({
  extractSchema: vi.fn(),
  SchemaExtractionOptions: {},
}));

vi.mock('./validate.js', () => ({
  validateSchema: vi.fn(),
  ValidationResult: {},
}));

vi.mock('@kodai-ch/postgres-core', () => ({
  createDatabase: vi.fn(() => ({
    close: vi.fn(),
  })),
  sql: vi.fn(),
}));

describe('exports', () => {
  it('should export extractSchema', async () => {
    const index = await import('./index.js');
    expect(typeof index.extractSchema).toBe('function');
  });

  it('should export validateSchema', async () => {
    const index = await import('./index.js');
    expect(typeof index.validateSchema).toBe('function');
  });

  it('should export SchemaExtractionOptions type', async () => {
    const index = await import('./index.js');
    // Types are compile-time only, so we just check the import doesn't fail
    expect(index).toBeDefined();
  });

  it('should export ValidationResult type', async () => {
    const index = await import('./index.js');
    // Types are compile-time only, so we just check the import doesn't fail
    expect(index).toBeDefined();
  });
});

describe('extractSchema function signature', () => {
  it('should accept Database and options', async () => {
    const index = await import('./index.js');
    const mockDb = { execute: vi.fn(), close: vi.fn() } as any;
    
    vi.mocked(extractSchema).mockResolvedValue('schema content');
    
    const result = await index.extractSchema(mockDb, { includeTables: true });
    
    expect(typeof result).toBe('string');
  });

  it('should work with empty options', async () => {
    const index = await import('./index.js');
    const mockDb = { execute: vi.fn(), close: vi.fn() } as any;
    
    vi.mocked(extractSchema).mockResolvedValue('schema content');
    
    const result = await index.extractSchema(mockDb);
    
    expect(typeof result).toBe('string');
  });
});

describe('validateSchema function signature', () => {
  it('should accept Database, path, and options', async () => {
    const index = await import('./index.js');
    const mockDb = { execute: vi.fn(), close: vi.fn() } as any;
    
    vi.mocked(validateSchema).mockResolvedValue({ valid: true, differences: [] });
    
    const result = await index.validateSchema(mockDb, './schema.sql', { includeTables: true });
    
    expect(result).toHaveProperty('valid');
    expect(result).toHaveProperty('differences');
  });

  it('should work without options', async () => {
    const index = await import('./index.js');
    const mockDb = { execute: vi.fn(), close: vi.fn() } as any;
    
    vi.mocked(validateSchema).mockResolvedValue({ valid: true, differences: [] });
    
    const result = await index.validateSchema(mockDb, './schema.sql');
    
    expect(result).toHaveProperty('valid');
    expect(result).toHaveProperty('differences');
  });
});
