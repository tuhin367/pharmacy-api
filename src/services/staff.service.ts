import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  normalizeDateString,
  StaffListQuery,
} from '../types/staff.types';
import { HttpError } from '../utils/HttpError';

export type AttendanceStatus = 'Attend' | 'Absent';

async function computeMonthlyAttendanceSummary(
  connOrPool: mysql.PoolConnection | mysql.Pool,
  pharmacyId: number,
  month: string
): Promise<{
  month: string;
  total_attend: number;
  total_absent: number;
  total_records: number;
  monthly_attendance_percentage: number;
}> {
  const [rows] = await connOrPool.query<mysql.RowDataPacket[]>(
    `SELECT
       COALESCE(SUM(CASE WHEN sa.status = 'Attend' THEN 1 ELSE 0 END), 0) AS total_attend,
       COALESCE(SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END), 0) AS total_absent,
       COUNT(*) AS total_records
     FROM \`Staff_Attendance\` sa
     JOIN \`Pharmacy_Worker\` w ON sa.worker_id = w.worker_id
     WHERE sa.pharmacy_id = ?
       AND DATE_FORMAT(sa.attendance_date, '%Y-%m') = ?
       AND LOWER(w.designation) <> 'owner';`,
    [pharmacyId, month]
  );

  const row = rows[0];
  const totalAttend = Number(row?.total_attend ?? 0);
  const totalAbsent = Number(row?.total_absent ?? 0);
  const totalRecords = Number(row?.total_records ?? 0);
  const pct = totalRecords > 0 ? Math.round((totalAttend / totalRecords) * 10000) / 100 : 0;

  return {
    month,
    total_attend: totalAttend,
    total_absent: totalAbsent,
    total_records: totalRecords,
    monthly_attendance_percentage: pct,
  };
}

export class StaffService {
  /**
   * Lists all staff belonging to a particular pharmacy along with their
   * attendance status on the requested date and monthly attendance summary.
   */
  public async listStaff(pharmacyId: number, query: StaffListQuery) {
    const targetDate = normalizeDateString(query.date);
    const targetMonth = query.month ?? targetDate.slice(0, 7);

    const conditions: string[] = ['w.pharmacy_id = ?'];
    const params: unknown[] = [targetDate, targetMonth, pharmacyId];

    if (!query.include_owner) {
      conditions.push("LOWER(w.designation) <> 'owner'");
    }
    if (query.employment_status) {
      conditions.push('w.employment_status = ?');
      params.push(query.employment_status);
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push('(u.full_name LIKE ? OR u.phone LIKE ? OR u.email LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    params.push(query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         w.worker_id,
         w.user_id,
         w.pharmacy_id,
         u.full_name AS staff_name,
         u.phone,
         u.email,
         w.designation,
         DATE_FORMAT(w.joining_date, '%Y-%m-%d') AS joining_date,
         w.employment_status,
         u.account_status,
         day_att.attendance_id,
         day_att.status AS attendance_status,
         day_att.notes AS attendance_notes,
         day_att.marked_at,
         COALESCE(m_att.attend_days, 0) AS attend_days,
         COALESCE(m_att.absent_days, 0) AS absent_days,
         COALESCE(m_att.total_marked, 0) AS total_marked
       FROM \`Pharmacy_Worker\` w
       JOIN \`User\` u ON w.user_id = u.user_id
       LEFT JOIN \`Staff_Attendance\` day_att
         ON day_att.worker_id = w.worker_id AND day_att.attendance_date = ?
       LEFT JOIN (
         SELECT
           worker_id,
           SUM(CASE WHEN status = 'Attend' THEN 1 ELSE 0 END) AS attend_days,
           SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
           COUNT(*) AS total_marked
         FROM \`Staff_Attendance\`
         WHERE DATE_FORMAT(attendance_date, '%Y-%m') = ?
         GROUP BY worker_id
       ) m_att ON m_att.worker_id = w.worker_id
       ${whereClause}
       ORDER BY u.full_name ASC, w.worker_id ASC
       LIMIT ?;`,
      params
    );

    const monthlySummary = await computeMonthlyAttendanceSummary(pool, pharmacyId, targetMonth);

    return {
      pharmacy_id: pharmacyId,
      date: targetDate,
      ...monthlySummary,
      total_staff: rows.length,
      staff: rows.map((r) => {
        const attendDays = Number(r.attend_days ?? 0);
        const absentDays = Number(r.absent_days ?? 0);
        const totalMarked = Number(r.total_marked ?? 0);
        const staffPct = totalMarked > 0 ? Math.round((attendDays / totalMarked) * 10000) / 100 : 0;

        return {
          worker_id: Number(r.worker_id),
          user_id: Number(r.user_id),
          pharmacy_id: Number(r.pharmacy_id),
          staff_name: r.staff_name,
          phone: r.phone,
          email: r.email ?? null,
          designation: r.designation,
          joining_date: r.joining_date,
          employment_status: r.employment_status,
          account_status: r.account_status,
          attendance_id: r.attendance_id != null ? Number(r.attendance_id) : null,
          attendance_status: (r.attendance_status as AttendanceStatus | null) ?? null,
          attendance_notes: r.attendance_notes ?? null,
          marked_at: r.marked_at ?? null,
          monthly_stats: {
            attend_days: attendDays,
            absent_days: absentDays,
            total_marked: totalMarked,
            attendance_percentage: staffPct,
          },
        };
      }),
    };
  }

  /**
   * Fetches full details and attendance history for a single staff member
   */
  public async getStaffDetails(workerId: number, pharmacyId: number, month?: string) {
    const targetMonth = month ?? new Date().toISOString().slice(0, 7);

    const [workerRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         w.worker_id,
         w.user_id,
         w.pharmacy_id,
         p.pharmacy_name,
         u.full_name AS staff_name,
         u.phone,
         u.email,
         w.designation,
         DATE_FORMAT(w.joining_date, '%Y-%m-%d') AS joining_date,
         w.employment_status,
         u.account_status
       FROM \`Pharmacy_Worker\` w
       JOIN \`User\` u ON w.user_id = u.user_id
       JOIN \`Pharmacy\` p ON w.pharmacy_id = p.pharmacy_id
       WHERE w.worker_id = ?
       LIMIT 1;`,
      [workerId]
    );

    if (workerRows.length === 0) {
      throw new HttpError(404, `Staff member not found for worker_id=${workerId}`);
    }

    const w = workerRows[0];
    if (Number(w.pharmacy_id) !== pharmacyId) {
      throw new HttpError(403, 'You do not have access to staff from another pharmacy');
    }

    const [historyRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         attendance_id,
         DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
         status,
         notes,
         marked_by_user_id,
         marked_at
       FROM \`Staff_Attendance\`
       WHERE worker_id = ? AND DATE_FORMAT(attendance_date, '%Y-%m') = ?
       ORDER BY attendance_date DESC;`,
      [workerId, targetMonth]
    );

    const attendDays = historyRows.filter((r) => r.status === 'Attend').length;
    const absentDays = historyRows.filter((r) => r.status === 'Absent').length;
    const totalMarked = historyRows.length;

    return {
      success: true,
      staff: {
        worker_id: Number(w.worker_id),
        user_id: Number(w.user_id),
        pharmacy_id: Number(w.pharmacy_id),
        pharmacy_name: w.pharmacy_name,
        staff_name: w.staff_name,
        phone: w.phone,
        email: w.email ?? null,
        designation: w.designation,
        joining_date: w.joining_date,
        employment_status: w.employment_status,
        account_status: w.account_status,
      },
      monthly_summary: {
        month: targetMonth,
        attend_days: attendDays,
        absent_days: absentDays,
        total_marked: totalMarked,
        attendance_percentage:
          totalMarked > 0 ? Math.round((attendDays / totalMarked) * 10000) / 100 : 0,
      },
      attendance_history: historyRows.map((r) => ({
        attendance_id: Number(r.attendance_id),
        attendance_date: r.attendance_date,
        status: r.status as AttendanceStatus,
        notes: r.notes ?? null,
        marked_by_user_id: r.marked_by_user_id != null ? Number(r.marked_by_user_id) : null,
        marked_at: r.marked_at,
      })),
    };
  }

  /**
   * Marks a staff member as 'Attend' or 'Absent' for a specific date
   */
  public async markAttendance(
    pharmacyId: number,
    workerId: number,
    status: AttendanceStatus,
    rawDate?: string,
    notes?: string | null,
    markedByUserId?: number | null
  ) {
    const attendanceDate = normalizeDateString(rawDate);
    const conn = await pool.getConnection();
    let attendanceId: number;
    let isUpdate = false;
    let staffName: string;

    try {
      await conn.beginTransaction();

      const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT w.worker_id, w.pharmacy_id, u.full_name
         FROM \`Pharmacy_Worker\` w
         JOIN \`User\` u ON w.user_id = u.user_id
         WHERE w.worker_id = ?
         LIMIT 1;`,
        [workerId]
      );

      if (workerRows.length === 0) {
        throw new HttpError(404, `Staff member not found for worker_id=${workerId}`);
      }

      if (Number(workerRows[0].pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You cannot mark attendance for staff from another pharmacy');
      }
      staffName = workerRows[0].full_name;

      const [existingRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT attendance_id, status
         FROM \`Staff_Attendance\`
         WHERE worker_id = ? AND attendance_date = ?
         FOR UPDATE;`,
        [workerId, attendanceDate]
      );

      const previousStatus = existingRows.length > 0 ? existingRows[0].status : null;

      if (existingRows.length > 0) {
        isUpdate = true;
        attendanceId = Number(existingRows[0].attendance_id);
        await conn.query(
          `UPDATE \`Staff_Attendance\`
           SET status = ?, marked_by_user_id = ?, notes = ?
           WHERE attendance_id = ?;`,
          [status, markedByUserId ?? null, notes ?? null, attendanceId]
        );
      } else {
        const [insertRes] = await conn.query<mysql.ResultSetHeader>(
          `INSERT INTO \`Staff_Attendance\` (
             pharmacy_id, worker_id, attendance_date, status, marked_by_user_id, notes
           ) VALUES (?, ?, ?, ?, ?, ?);`,
          [pharmacyId, workerId, attendanceDate, status, markedByUserId ?? null, notes ?? null]
        );
        attendanceId = insertRes.insertId;
      }

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, old_value, new_value, description)
         VALUES (?, ?, 'Staff_Attendance', ?, ?, ?, ?);`,
        [
          markedByUserId ?? null,
          isUpdate ? 'UPDATE' : 'INSERT',
          attendanceId,
          previousStatus ? JSON.stringify({ status: previousStatus }) : null,
          JSON.stringify({
            worker_id: workerId,
            staff_name: staffName,
            attendance_date: attendanceDate,
            status,
          }),
          `Marked ${staffName} as ${status} on ${attendanceDate}`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[StaffService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const monthlySummary = await computeMonthlyAttendanceSummary(
      pool,
      pharmacyId,
      attendanceDate.slice(0, 7)
    );

    return {
      success: true,
      message: `${staffName} marked as ${status} for ${attendanceDate}.`,
      attendance: {
        attendance_id: attendanceId,
        pharmacy_id: pharmacyId,
        worker_id: workerId,
        staff_name: staffName,
        attendance_date: attendanceDate,
        status,
        notes: notes ?? null,
      },
      monthly_summary: monthlySummary,
    };
  }
}

export const staffService = new StaffService();
