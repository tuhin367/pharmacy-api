import mysql from 'mysql2/promise';
import { ENV } from './env';

// Connection pool for application queries
export const pool = mysql.createPool({
  host: ENV.DB_HOST,
  port: ENV.DB_PORT,
  user: ENV.DB_USER,
  password: ENV.DB_PASSWORD,
  database: ENV.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// Creates a direct admin connection without database selected (for DB creation)
export async function createAdminConnection(): Promise<mysql.Connection> {
  return mysql.createConnection({
    host: ENV.DB_HOST,
    port: ENV.DB_PORT,
    user: ENV.DB_USER,
    password: ENV.DB_PASSWORD,
  });
}

// Health check connectivity verification
export async function testDatabaseConnection(): Promise<{ connected: boolean; error: string | null }> {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.ping();
      return { connected: true, error: null };
    } finally {
      conn.release();
    }
  } catch (err) {
    return { connected: false, error: (err as Error).message };
  }
}
