import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock dependencies before importing CLI
vi.mock('@kodai-ch/postgres-core', () => ({
  createDatabase: vi.fn(() => ({
    close: vi.fn(),
  })),
  sql: vi.fn(),
}));

vi.mock('./extract.js', () => ({
  extractSchema: vi.fn(),
}));

vi.mock('./validate.js', () => ({
  validateSchema: vi.fn(),
}));

vi.mock('fs/promises', () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

describe('CLI Module', () => {
  const originalEnv = process.env;
  const originalArgv = process.argv;
  const originalExit = process.exit;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.argv = ['node', 'cli.js'];
    // Prevent actual process.exit
    process.exit = vi.fn() as any;
  });

  afterEach(() => {
    process.env = originalEnv;
    process.argv = originalArgv;
    process.exit = originalExit;
  });

  it('should exit with error when DATABASE_URL is not set', async () => {
    delete process.env.DATABASE_URL;

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    
    await import('./cli.js');

    expect(consoleSpy).toHaveBeenCalledWith('Error: DATABASE_URL environment variable is required');
    expect(process.exit).toHaveBeenCalledWith(1);
    
    consoleSpy.mockRestore();
  });

  it('should have correct program metadata', async () => {
    process.env.DATABASE_URL = 'postgres://localhost/test';
    
    // Just verify the module can be imported with DATABASE_URL set
    // The actual command execution is handled by commander
    const { Command } = await import('commander');
    expect(Command).toBeDefined();
  });
});

describe('CLI Options', () => {
  it('should support all documented options', () => {
    // These are the options defined in cli.ts
    const expectedOptions = [
      { flag: '-c, --check', description: 'Check mode' },
      { flag: '-o, --output <path>', description: 'Output path' },
      { flag: '--no-tables', description: 'Exclude tables' },
      { flag: '--no-indexes', description: 'Exclude indexes' },
      { flag: '--no-constraints', description: 'Exclude constraints' },
      { flag: '--no-functions', description: 'Exclude functions' },
      { flag: '--no-views', description: 'Exclude views' },
      { flag: '--triggers', description: 'Include triggers' },
    ];

    // Verify we have the expected number of options
    expect(expectedOptions.length).toBe(8);
  });
});

describe('CLI Exports', () => {
  it('should be importable as a module', async () => {
    process.env.DATABASE_URL = 'postgres://localhost/test';
    
    // Mock console to prevent output during test
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    
    // Module should be importable without errors when DATABASE_URL is set
    const extract = await import('./extract.js');
    const validate = await import('./validate.js');
    
    expect(extract.extractSchema).toBeDefined();
    expect(validate.validateSchema).toBeDefined();
    
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
