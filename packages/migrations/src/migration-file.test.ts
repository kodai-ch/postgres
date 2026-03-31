import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile, readFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  parseMigration,
  loadMigrations,
  generateMigration,
  getMigrationFilename,
} from './migration-file.js';

describe('parseMigration', () => {
  it('should parse a valid migration with both -- Up and -- Down sections', () => {
    const content = `-- Up
CREATE TABLE users (id INT PRIMARY KEY);

-- Down
DROP TABLE users;
`;
    const result = parseMigration(content, '20240331120000_create_users.sql');

    expect(result).toEqual({
      id: '20240331120000',
      name: 'create users',
      timestamp: 20240331120000,
      up: 'CREATE TABLE users (id INT PRIMARY KEY);',
      down: 'DROP TABLE users;',
      filename: '20240331120000_create_users.sql',
    });
  });

  it('should parse a migration without -- Down section', () => {
    const content = `-- Up
CREATE INDEX idx_users_name ON users(name);
`;
    const result = parseMigration(content, '20240331130000_add_users_index.sql');

    expect(result).toEqual({
      id: '20240331130000',
      name: 'add users index',
      timestamp: 20240331130000,
      up: 'CREATE INDEX idx_users_name ON users(name);',
      down: '',
      filename: '20240331130000_add_users_index.sql',
    });
  });

  it('should parse migration with lowercase markers', () => {
    const content = `-- up
CREATE TABLE test (id INT);

-- down
DROP TABLE test;
`;
    const result = parseMigration(content, '20240331140000_test.sql');

    expect(result.up).toBe('CREATE TABLE test (id INT);');
    expect(result.down).toBe('DROP TABLE test;');
  });

  it('should throw error for invalid filename format', () => {
    const content = '-- Up\nSELECT 1;';
    expect(() => parseMigration(content, 'invalid.sql')).toThrow(
      'Invalid migration filename: invalid.sql'
    );
  });

  it('should throw error for missing -- Up marker', () => {
    const content = 'CREATE TABLE users (id INT);';
    expect(() => parseMigration(content, '20240331120000_create_users.sql')).toThrow(
      'Migration 20240331120000_create_users.sql missing -- Up marker'
    );
  });

  it('should handle migration with multiple SQL statements in -- Up', () => {
    const content = `-- Up
CREATE TABLE users (id INT);
CREATE TABLE posts (id INT, user_id INT);

-- Down
DROP TABLE posts;
DROP TABLE users;
`;
    const result = parseMigration(content, '20240331150000_create_tables.sql');

    expect(result.up).toContain('CREATE TABLE users');
    expect(result.up).toContain('CREATE TABLE posts');
    expect(result.down).toContain('DROP TABLE posts');
    expect(result.down).toContain('DROP TABLE users');
  });

  it('should handle underscores in migration name', () => {
    const content = `-- Up
SELECT 1;
`;
    const result = parseMigration(content, '20240331120000_add_user_profile_table.sql');

    expect(result.name).toBe('add user profile table');
  });
});

describe('loadMigrations', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'migrations-test-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('should load migrations from directory', async () => {
    await writeFile(
      join(tempDir, '20240331120000_first.sql'),
      '-- Up\nSELECT 1;\n'
    );
    await writeFile(
      join(tempDir, '20240331130000_second.sql'),
      '-- Up\nSELECT 2;\n-- Down\nSELECT 3;\n'
    );

    const migrations = await loadMigrations(tempDir);

    expect(migrations).toHaveLength(2);
    expect(migrations[0].name).toBe('first');
    expect(migrations[1].name).toBe('second');
    expect(migrations[0].timestamp).toBeLessThan(migrations[1].timestamp);
  });

  it('should return empty array for non-existing directory', async () => {
    const migrations = await loadMigrations('/non/existing/path');
    expect(migrations).toEqual([]);
  });

  it('should ignore non-sql files', async () => {
    await writeFile(join(tempDir, '20240331120000_valid.sql'), '-- Up\nSELECT 1;\n');
    await writeFile(join(tempDir, 'readme.txt'), 'This is a readme');
    await writeFile(join(tempDir, 'config.json'), '{}');

    const migrations = await loadMigrations(tempDir);

    expect(migrations).toHaveLength(1);
    expect(migrations[0].name).toBe('valid');
  });

  it('should sort migrations by timestamp', async () => {
    await writeFile(join(tempDir, '20240331130000_second.sql'), '-- Up\nSELECT 2;\n');
    await writeFile(join(tempDir, '20240331110000_first.sql'), '-- Up\nSELECT 1;\n');
    await writeFile(join(tempDir, '20240331120000_third.sql'), '-- Up\nSELECT 3;\n');

    const migrations = await loadMigrations(tempDir);

    expect(migrations.map((m) => m.name)).toEqual(['first', 'third', 'second']);
  });

  it('should parse migration content correctly', async () => {
    const content = `-- Up
CREATE TABLE users (id INT);
INSERT INTO users VALUES (1);

-- Down
DROP TABLE users;
`;
    await writeFile(join(tempDir, '20240331120000_test.sql'), content);

    const migrations = await loadMigrations(tempDir);

    expect(migrations[0].up).toBe('CREATE TABLE users (id INT);\nINSERT INTO users VALUES (1);');
    expect(migrations[0].down).toBe('DROP TABLE users;');
  });
});

describe('generateMigration', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'migrations-test-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('should generate a migration file with correct format', async () => {
    const filepath = await generateMigration(tempDir, 'create users table');

    expect(filepath).toMatch(/\d{14}_create_users_table\.sql$/);

    const content = await readFile(filepath, 'utf-8');
    expect(content).toContain('-- Up');
    expect(content).toContain('-- Down');
    expect(content).toContain('-- Write your migration here');
    expect(content).toContain('-- Write your rollback here');
  });

  it('should create migrations directory if it does not exist', async () => {
    const nestedDir = join(tempDir, 'nested', 'migrations');

    await generateMigration(nestedDir, 'test migration');

    const migrations = await loadMigrations(nestedDir);
    expect(migrations).toHaveLength(1);
  });

  it('should sanitize special characters in migration name', async () => {
    const filepath = await generateMigration(tempDir, 'create users & posts!');

    expect(filepath).toMatch(/create_users__posts\.sql$/);
    expect(filepath).not.toContain('&');
    expect(filepath).not.toContain('!');
  });

  it('should use current timestamp', async () => {
    const before = new Date();
    const filepath = await generateMigration(tempDir, 'test');
    const after = new Date();

    const filename = filepath.split('/').pop()!;
    const timestamp = parseInt(filename.split('_')[0], 10);

    const beforeTimestamp = parseInt(
      before.toISOString().replace(/\D/g, '').slice(0, 14),
      10
    );
    const afterTimestamp = parseInt(
      after.toISOString().replace(/\D/g, '').slice(0, 14),
      10
    );

    expect(timestamp).toBeGreaterThanOrEqual(beforeTimestamp);
    expect(timestamp).toBeLessThanOrEqual(afterTimestamp);
  });
});

describe('getMigrationFilename', () => {
  it('should generate correct filename from id and name', () => {
    const result = getMigrationFilename('20240331120000', 'create users table');
    expect(result).toBe('20240331120000_create_users_table.sql');
  });

  it('should replace spaces with underscores', () => {
    const result = getMigrationFilename('20240331120000', 'add user profile');
    expect(result).toBe('20240331120000_add_user_profile.sql');
  });

  it('should remove special characters', () => {
    const result = getMigrationFilename('20240331120000', 'create users & posts!');
    expect(result).toBe('20240331120000_create_users__posts.sql');
  });

  it('should collapse multiple spaces into single underscore', () => {
    const result = getMigrationFilename('20240331120000', 'add   spaces');
    expect(result).toBe('20240331120000_add_spaces.sql');
  });

  it('should handle alphanumeric names only', () => {
    const result = getMigrationFilename('20240331120000', 'Migration123');
    expect(result).toBe('20240331120000_Migration123.sql');
  });
});
