import pg from 'pg'

export function createPool() {
  if (!process.env.DATABASE_URL) throw new Error('Configura DATABASE_URL en Server/.env con tu conexión Neon.')
  return new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 10000 })
}

export async function transaction(pool, work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
}
