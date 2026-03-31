import { describe, it, expect } from 'vitest';
import { sql, sqlJoin, raw } from './sql.js';

describe('sql tagged template', () => {
  it('should create a simple query', () => {
    const query = sql`SELECT * FROM users`;
    expect(query.text).toBe('SELECT * FROM users');
    expect(query.values).toEqual([]);
  });

  it('should handle parameterized values', () => {
    const id = 123;
    const name = 'John';
    const query = sql`SELECT * FROM users WHERE id = ${id} AND name = ${name}`;
    expect(query.text).toBe('SELECT * FROM users WHERE id = $1 AND name = $2');
    expect(query.values).toEqual([123, 'John']);
  });

  it('should handle nested sql queries', () => {
    const subquery = sql`SELECT id FROM accounts WHERE active = ${true}`;
    const query = sql`SELECT * FROM users WHERE account_id IN (${subquery})`;
    expect(query.text).toBe('SELECT * FROM users WHERE account_id IN (SELECT id FROM accounts WHERE active = $1)');
    expect(query.values).toEqual([true]);
  });

  it('should handle various types', () => {
    const num = 42;
    const str = 'hello';
    const bool = false;
    const nil = null;
    const arr = [1, 2, 3];
    const obj = { key: 'value' };
    
    const query = sql`INSERT INTO test (num, str, bool, nil, arr, obj) 
                      VALUES (${num}, ${str}, ${bool}, ${nil}, ${arr}, ${obj})`;
    
    expect(query.text).toContain('$1');
    expect(query.text).toContain('$2');
    expect(query.text).toContain('$3');
    expect(query.text).toContain('$4');
    expect(query.text).toContain('$5');
    expect(query.text).toContain('$6');
    expect(query.values).toEqual([42, 'hello', false, null, [1, 2, 3], { key: 'value' }]);
  });
});

describe('sqlJoin', () => {
  it('should join multiple queries', () => {
    const queries = [
      sql`name = ${'John'}`,
      sql`age = ${30}`,
      sql`active = ${true}`
    ];
    const result = sqlJoin(queries, ' AND ');
    expect(result.text).toBe('name = $1 AND age = $2 AND active = $3');
    expect(result.values).toEqual(['John', 30, true]);
  });

  it('should handle empty array', () => {
    const result = sqlJoin([]);
    expect(result.text).toBe('');
    expect(result.values).toEqual([]);
  });

  it('should handle single item', () => {
    const result = sqlJoin([sql`id = ${1}`]);
    expect(result.text).toBe('id = $1');
    expect(result.values).toEqual([1]);
  });
});

describe('raw', () => {
  it('should create raw SQL', () => {
    const query = raw('CURRENT_TIMESTAMP');
    expect(query.text).toBe('CURRENT_TIMESTAMP');
    expect(query.values).toEqual([]);
  });
});