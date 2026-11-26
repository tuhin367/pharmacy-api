import mysql from 'mysql2/promise';
import { ENV } from '../config/env';
import { pool, createAdminConnection } from '../config/database';
import { initializeSchema } from './initSchema';

async function setup() {
  console.log('====================================================');
  console.log('Pharmacy Database Setup Starting...');
  console.log(`Target: ${ENV.DB_USER}@${ENV.DB_HOST}:${ENV.DB_PORT}/${ENV.DB_NAME}`);
  console.log('====================================================');

  try {
    // 1. Connect without DB selected to ensure DB exists
    const adminConn = await createAdminConnection();
    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${ENV.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      console.log(`[Database Setup] Database '${ENV.DB_NAME}' created/verified.`);
    } finally {
      await adminConn.end();
    }

    // 2. Connect to the database and run schema
    const conn = await pool.getConnection();
    try {
      await initializeSchema(conn);

      const [tables] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME;`,
        [ENV.DB_NAME]
      );

      console.log('\n====================================================');
      console.log(`Successfully verified ${tables.length} tables in '${ENV.DB_NAME}':`);
      tables.forEach((t, i) => console.log(`  ${i + 1}. ${t.TABLE_NAME}`));
      console.log('====================================================\n');
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error('\n[Database Setup Error]:', (err as Error).message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

setup();
