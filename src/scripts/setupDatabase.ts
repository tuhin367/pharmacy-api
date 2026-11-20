import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { initializeSchema } from '../db/initSchema';

dotenv.config();

const DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT ?? 3306);
const DB_USER = process.env.DB_USER ?? 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME ?? 'offline_sync_db';

async function main() {
  console.log('====================================================');
  console.log('Pharmacy Management System - Database Setup');
  console.log(`Target: ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`);
  console.log('====================================================');

  try {
    // 1. Connect without selecting DB to ensure DB exists
    const adminConn = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
    });

    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      console.log(`[Database Setup] Database '${DB_NAME}' created/verified successfully.`);
    } finally {
      await adminConn.end();
    }

    // 2. Connect to the database and initialize all tables
    const conn = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
    });

    try {
      console.log('[Database Setup] Creating tables and verifying schema...');
      const createdTables = await initializeSchema(conn);

      const [tables] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME;`,
        [DB_NAME]
      );

      console.log('\n====================================================');
      console.log(`Successfully configured ${tables.length} tables in '${DB_NAME}':`);
      tables.forEach((t, i) => console.log(`  ${i + 1}. ${t.TABLE_NAME}`));
      console.log('====================================================\n');
      console.log('Database setup complete!');
    } finally {
      await conn.end();
    }
  } catch (err) {
    console.error('\n[Database Setup Error]:', (err as Error).message);
    console.error('Make sure your MySQL / MariaDB server (e.g. in XAMPP) is running on port 3306.\n');
    process.exit(1);
  }
}

main();
