/**
 * SQL Query Builder with Type Safety
 * 
 * Provides tagged template literals for building type-safe PostgreSQL queries
 */

export interface SqlQuery {
  text: string;
  values: unknown[];
}

export interface QueryResult<T = unknown> {
  rows: T[];
  rowCount: number;
  command: string;
}

/**
 * Creates a SQL query from a tagged template literal
 * 
 * @example
 * const id = 123;
 * const query = sql`SELECT * FROM users WHERE id = ${id}`;
 * // query.text: "SELECT * FROM users WHERE id = $1"
 * // query.values: [123]
 */
export function sql(strings: TemplateStringsArray, ...values: unknown[]): SqlQuery {
  let text = '';
  const params: unknown[] = [];
  let paramIndex = 1;

  for (let i = 0; i < strings.length; i++) {
    text += strings[i];
    
    if (i < values.length) {
      const value = values[i];
      
      // Handle nested SqlQuery (subqueries)
      if (isSqlQuery(value)) {
        // Renumber parameters from the nested query
        const renumberedText = value.text.replace(/\$(\d+)/g, (_, num) => {
          return `$${paramIndex + parseInt(num, 10) - 1}`;
        });
        text += renumberedText;
        params.push(...value.values);
        paramIndex += value.values.length;
      } else {
        text += `$${paramIndex}`;
        params.push(value);
        paramIndex++;
      }
    }
  }

  return {
    text,
    values: params,
  };
}

/**
 * Type guard to check if a value is a SqlQuery
 */
function isSqlQuery(value: unknown): value is SqlQuery {
  return (
    typeof value === 'object' &&
    value !== null &&
    'text' in value &&
    'values' in value &&
    typeof (value as SqlQuery).text === 'string' &&
    Array.isArray((value as SqlQuery).values)
  );
}

/**
 * Join multiple SQL fragments with a separator
 */
export function sqlJoin(items: SqlQuery[], separator: string = ', '): SqlQuery {
  if (items.length === 0) {
    return { text: '', values: [] };
  }

  let text = '';
  const values: unknown[] = [];
  let paramIndex = 1;

  for (let i = 0; i < items.length; i++) {
    if (i > 0) {
      text += separator;
    }
    
    // Replace parameter placeholders in the item text
    const itemText = items[i].text.replace(/\$(\d+)/g, (_, num) => {
      return `$${paramIndex + parseInt(num, 10) - 1}`;
    });
    
    text += itemText;
    values.push(...items[i].values);
    paramIndex += items[i].values.length;
  }

  return { text, values };
}

/**
 * Raw SQL literal - use with caution, does not escape values
 */
export function raw(text: string): SqlQuery {
  return { text, values: [] };
}

/**
 * Escape a PostgreSQL identifier (table/column name)
 * Handles reserved words and special characters
 */
export function identifier(name: string): SqlQuery {
  // Double up any double quotes in the identifier
  const escaped = name.replace(/"/g, '""');
  return { text: `"${escaped}"`, values: [] };
}

/**
 * Escape a PostgreSQL literal (string value)
 */
export function literal(value: string): SqlQuery {
  // Double up any single quotes and wrap in single quotes
  const escaped = value.replace(/'/g, "''");
  return { text: `'${escaped}'`, values: [] };
}

// Attach helper functions to sql for convenient access
sql.raw = raw;
sql.identifier = identifier;
sql.literal = literal;