import { mkdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');

function connectQuery(client) {
  return {
    async rows(sql, values = []) {
      return (await client.query(sql, values)).rows;
    },
    async one(sql, values = []) {
      const result = await this.rows(sql, values);
      return result[0] ?? null;
    },
  };
}

export async function openDatabase({ databaseUrl, dataDir, migrate = true }) {
  if (databaseUrl) {
    const pool = new pg.Pool({ connectionString: databaseUrl });
    pool.on('error', () => console.error('Leerlaufverbindung zur Datenbank unterbrochen.'));
    const db = {
      ...connectQuery(pool),
      async tx(task) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await task(connectQuery(client));
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK').catch(() => {});
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
    if (!migrate) return db;
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(708018)');
        await client.query(schema);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return db;
    } catch (error) {
      await db.close();
      throw error;
    }
  }

  if (migrate && dataDir && dataDir !== 'memory://') await mkdir(dataDir, { recursive: true });
  const local = new PGlite(dataDir || 'memory://');
  try {
    if (migrate) await local.exec(schema);
    return {
      ...connectQuery(local),
      tx: (task) => local.transaction((client) => task(connectQuery(client))),
      close: () => local.close(),
    };
  } catch (error) {
    await local.close().catch(() => {});
    throw error;
  }
}
