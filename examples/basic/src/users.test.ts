import { describe, it, expect } from 'vitest';
import { test } from '@kodai-ch/postgres-testing/vitest';
import { sql } from '@kodai-ch/postgres-core';

describe('Users', () => {
  test('creates a user', async ({ db }) => {
    const result = await db.execute(sql`
      INSERT INTO users (email, name) 
      VALUES (${'test@example.com'}, ${'Test User'})
      RETURNING *
    `);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      email: 'test@example.com',
      name: 'Test User',
    });
  });

  test('finds user by email', async ({ db }) => {
    // Create user
    await db.execute(sql`
      INSERT INTO users (email, name) 
      VALUES (${'find@example.com'}, ${'Find Me'})
    `);

    // Find user
    const user = await db.queryOne(sql`
      SELECT * FROM users WHERE email = ${'find@example.com'}
    `);

    expect(user).not.toBeNull();
    expect(user?.name).toBe('Find Me');
  });

  test('each test gets isolated database', async ({ db }) => {
    // This should return empty since we have fresh database
    const users = await db.execute(sql`SELECT * FROM users`);
    expect(users).toHaveLength(0);
  });
});