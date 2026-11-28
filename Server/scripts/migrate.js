import { readFile } from 'node:fs/promises'
import { createPool, transaction } from '../src/db.js'

export async function migrate(pool) {
  const sql = await readFile(new URL('../db/001_initial.sql', import.meta.url), 'utf8')
  await transaction(pool, async db => {
    await db.query('CREATE TABLE IF NOT EXISTS schema_migration (version text PRIMARY KEY, aplicado_en timestamptz NOT NULL DEFAULT now())')
    await db.query('LOCK TABLE schema_migration IN EXCLUSIVE MODE')
    if (!(await db.query("SELECT version FROM schema_migration WHERE version='001'")).rowCount) {
      await db.query(sql)
      await db.query("INSERT INTO schema_migration(version) VALUES ('001')")
    }
  })
}
if (process.argv[1]?.endsWith('migrate.js')) {
  const pool = createPool()
  try { await migrate(pool); console.log('Migración completada.') } finally { await pool.end() }
}
