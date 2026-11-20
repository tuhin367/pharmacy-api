import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { z } from 'zod';
import { initializeSchema } from './db/initSchema';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT ?? 3306);
const DB_USER = process.env.DB_USER ?? 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME ?? 'offline_sync_db';

let isDbConnected = false;
let dbErrorMessage: string | null = null;
let initializedTables: string[] = [];

// Database connection pool for XAMPP MySQL / MariaDB
export const pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// Auto-initialize MySQL schema on startup
async function initDb() {
  try {
    // 1. Connect without database selected to ensure DB exists in XAMPP MySQL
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
      console.log(`[Database] Database '${DB_NAME}' verified/created in XAMPP MySQL.`);
    } finally {
      await adminConn.end();
    }

    // 2. Connect via pool and ensure all 16 tables exist
    const conn = await pool.getConnection();
    try {
      initializedTables = await initializeSchema(conn);
      isDbConnected = true;
      dbErrorMessage = null;
      console.log(`[Database] All 16 pharmacy tables + items table verified and ready.`);
    } finally {
      conn.release();
    }
  } catch (err) {
    isDbConnected = false;
    dbErrorMessage = (err as Error).message;
    console.warn(`[Database Warning] Could not connect to XAMPP MySQL at ${DB_HOST}:${DB_PORT}:`, dbErrorMessage);
    console.warn('-> Ensure MySQL is started in your XAMPP Control Panel.');
  }
}

const SyncItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  notes: z.string().nullable().optional(),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable().optional(),
});

const PullQuerySchema = z.object({
  since: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().positive().max(1000).default(500),
});

// Root welcome / status page
app.get('/', (req, res) => {
  res.json({
    app: 'Pharmacy Management System API',
    status: 'online',
    database: {
      type: 'MySQL / MariaDB (XAMPP)',
      connected: isDbConnected,
      host: `${DB_HOST}:${DB_PORT}`,
      database: DB_NAME,
      tableCount: initializedTables.length,
      tables: initializedTables,
      error: dbErrorMessage,
    },
    endpoints: {
      health: 'GET /api/health',
      tables: 'GET /api/tables',
      syncPush: 'POST /api/sync/push',
      syncPull: 'GET /api/sync/pull?since={timestamp}&limit={number}',
    },
    message: isDbConnected
      ? 'Backend is online and successfully connected to XAMPP MySQL!'
      : 'Backend is running, but MySQL is not reachable. Please check XAMPP Control Panel.',
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: isDbConnected ? 'healthy' : 'degraded',
    database: isDbConnected ? 'connected' : 'disconnected',
    databaseError: dbErrorMessage,
    timestamp: Date.now(),
  });
});

// List configured tables
app.get('/api/tables', async (req, res) => {
  if (!isDbConnected) {
    return res.status(503).json({ error: 'Database disconnected', details: dbErrorMessage });
  }

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT TABLE_NAME, TABLE_ROWS 
       FROM information_schema.TABLES 
       WHERE TABLE_SCHEMA = ? 
       ORDER BY TABLE_NAME;`,
      [DB_NAME]
    );
    res.json({ tables: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve tables', details: (err as Error).message });
  }
});

// PUSH: Receive offline changes from mobile SQLite and upsert into XAMPP MySQL / MariaDB
app.post('/api/sync/push', async (req, res) => {
  const parsed = z.object({ changes: z.array(SyncItemSchema) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  if (parsed.data.changes.length === 0) {
    return res.json({ success: true, syncedCount: 0 });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    for (const item of parsed.data.changes) {
      await conn.query(
        `INSERT INTO items (id, title, notes, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title      = IF(VALUES(updated_at) > updated_at, VALUES(title), title),
           notes      = IF(VALUES(updated_at) > updated_at, VALUES(notes), notes),
           deleted_at = IF(VALUES(updated_at) > updated_at, VALUES(deleted_at), deleted_at),
           updated_at = GREATEST(updated_at, VALUES(updated_at))`,
        [item.id, item.title, item.notes ?? null, item.updatedAt, item.deletedAt ?? null]
      );
    }

    await conn.commit();
    console.log(`[Sync] Pushed ${parsed.data.changes.length} item(s) to XAMPP MySQL successfully.`);
    res.json({ success: true, syncedCount: parsed.data.changes.length });
  } catch (err) {
    try {
      await conn.rollback();
    } catch (rbErr) {
      console.error('Rollback failed:', rbErr);
    }
    console.error('Sync push failed:', err);
    res.status(500).json({ error: 'Database sync push failed', details: (err as Error).message });
  } finally {
    conn.release();
  }
});

// PULL: Send all MySQL records changed since client cursor with pagination support
app.get('/api/sync/pull', async (req, res) => {
  const queryParse = PullQuerySchema.safeParse(req.query);
  if (!queryParse.success) {
    return res.status(400).json({ error: queryParse.error.flatten() });
  }

  const { since, limit } = queryParse.data;
  const serverTimestamp = Date.now();

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT id, title, notes, updated_at AS updatedAt, deleted_at AS deletedAt
       FROM items
       WHERE updated_at > ?
       ORDER BY updated_at ASC
       LIMIT ?`,
      [since, limit]
    );

    const changes = rows as Array<{
      id: string;
      title: string;
      notes: string | null;
      updatedAt: number;
      deletedAt: number | null;
    }>;

    const hasMore = changes.length === limit;
    const maxUpdatedAt = changes.length > 0 ? Math.max(...changes.map((r) => Number(r.updatedAt))) : since;
    const nextCursor = hasMore ? maxUpdatedAt : Math.max(maxUpdatedAt, serverTimestamp);

    res.json({
      changes,
      serverTimestamp,
      hasMore,
      nextCursor,
    });
  } catch (err) {
    console.error('Sync pull failed:', err);
    res.status(500).json({ error: 'Failed to fetch delta changes', details: (err as Error).message });
  }
});

initDb();

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`Pharmacy Management System Backend Running!`);
  console.log(`Browser URL:   http://localhost:${PORT}`);
  console.log(`Localhost IP:  http://127.0.0.1:${PORT}`);
  console.log(`Health check:  http://localhost:${PORT}/api/health`);
  console.log(`Tables info:   http://localhost:${PORT}/api/tables`);
  console.log(`MySQL XAMPP:   ${DB_HOST}:${DB_PORT} (DB: ${DB_NAME})`);
  console.log(`======================================================\n`);
});
