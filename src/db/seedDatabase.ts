import fs from 'fs';
import path from 'path';
import { pool } from '../config/database';
import { ENV } from '../config/env';

async function seed() {
  console.log('====================================================');
  console.log(`Seeding database '${ENV.DB_NAME}' from db/seed_data.sql`);
  console.log('====================================================');

  const sqlPath = path.resolve(__dirname, '../../db/seed_data.sql');
  if (!fs.existsSync(sqlPath)) {
    console.error(`Seed SQL file not found at: ${sqlPath}`);
    process.exit(1);
  }

  const rawSql = fs.readFileSync(sqlPath, 'utf-8');

  // Strip SQL comment lines first so preceding comments don't cause statements to be skipped
  const cleanedSql = rawSql
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  const statements = cleanedSql
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const conn = await pool.getConnection();
  try {
    for (const stmt of statements) {
      if (stmt.length > 0) {
        await conn.query(stmt);
      }
    }
    console.log('\n====================================================');
    console.log('Database seeded successfully directly into MySQL!');
    console.log('====================================================\n');
  } catch (err) {
    console.error('Database seed error:', err);
    process.exit(1);
  } finally {
    conn.release();
    await pool.end();
  }
}

seed();
