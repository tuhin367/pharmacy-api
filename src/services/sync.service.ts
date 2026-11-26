import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import { SyncItem } from '../types/sync.types';

export class SyncService {
  /**
   * Receives offline sync changes from mobile SQLite and upserts into MySQL
   */
  public async processPush(changes: SyncItem[]): Promise<number> {
    if (changes.length === 0) {
      return 0;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      for (const item of changes) {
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
      return changes.length;
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Fetches delta changes since client cursor timestamp
   */
  public async processPull(since: number, limit: number) {
    const serverTimestamp = Date.now();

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

    return {
      changes,
      serverTimestamp,
      hasMore,
      nextCursor,
    };
  }
}

export const syncService = new SyncService();
