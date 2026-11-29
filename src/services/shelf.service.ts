import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  AssignMedicinesToShelfInput,
  MedicineAssignEntry,
  SaveShelfLocationInput,
  ShelfMedicinesQuery,
  UpdateShelfByIdInput,
} from '../types/shelf.types';
import { HttpError } from '../utils/HttpError';

interface ResolvedMedicine {
  med_id: number;
  brand_name: string;
}

function collectMedicineEntries(input: {
  medicines?: MedicineAssignEntry[];
  medicine_assign?: MedicineAssignEntry;
  med_id?: number;
  medicine_name?: string;
}): MedicineAssignEntry[] {
  const entries: MedicineAssignEntry[] = [];
  if (input.medicines && input.medicines.length > 0) {
    entries.push(...input.medicines);
  }
  if (input.medicine_assign !== undefined) {
    entries.push(input.medicine_assign);
  }
  if (input.med_id !== undefined) {
    entries.push({ med_id: input.med_id });
  } else if (input.medicine_name !== undefined) {
    entries.push({ medicine_name: input.medicine_name });
  }
  return entries;
}

async function resolveMedicines(
  conn: mysql.PoolConnection,
  entries: MedicineAssignEntry[]
): Promise<ResolvedMedicine[]> {
  const resolvedMap = new Map<number, ResolvedMedicine>();

  for (const entry of entries) {
    let medIdFilter: number | undefined;
    let medNameFilter: string | undefined;

    if (typeof entry === 'number') {
      medIdFilter = entry;
    } else if (typeof entry === 'string') {
      medNameFilter = entry;
    } else {
      medIdFilter = entry.med_id;
      medNameFilter = entry.medicine_name;
    }

    const [rows] = medIdFilter
      ? await conn.query<mysql.RowDataPacket[]>(
          'SELECT med_id, brand_name FROM `Meds` WHERE med_id = ? LIMIT 1;',
          [medIdFilter]
        )
      : await conn.query<mysql.RowDataPacket[]>(
          `SELECT med_id, brand_name
           FROM \`Meds\`
           WHERE LOWER(brand_name) = LOWER(?) OR LOWER(generic_name) = LOWER(?)
           ORDER BY (LOWER(brand_name) = LOWER(?)) DESC
           LIMIT 1;`,
          [medNameFilter, medNameFilter, medNameFilter]
        );

    if (rows.length === 0) {
      throw new HttpError(
        404,
        `Medicine not found for ${medIdFilter ? `med_id=${medIdFilter}` : `medicine_name='${medNameFilter}'`}`
      );
    }

    const medId = Number(rows[0].med_id);
    resolvedMap.set(medId, { med_id: medId, brand_name: rows[0].brand_name });
  }

  return Array.from(resolvedMap.values());
}

async function resolveCategory(
  conn: mysql.PoolConnection,
  categoryId?: number | null,
  categoryLabel?: string | null
): Promise<{ category_id: number | null; category_name: string | null }> {
  if (categoryId !== undefined && categoryId !== null) {
    const [rows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT category_id, category_name FROM `Meds_Category` WHERE category_id = ? LIMIT 1;',
      [categoryId]
    );
    if (rows.length === 0) {
      throw new HttpError(404, `Medicine category not found for category_id=${categoryId}`);
    }
    return {
      category_id: Number(rows[0].category_id),
      category_name: categoryLabel ?? rows[0].category_name,
    };
  }

  if (categoryLabel) {
    const [rows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT category_id, category_name FROM `Meds_Category` WHERE LOWER(category_name) = LOWER(?) LIMIT 1;',
      [categoryLabel]
    );
    if (rows.length > 0) {
      return {
        category_id: Number(rows[0].category_id),
        category_name: rows[0].category_name,
      };
    }
    return { category_id: null, category_name: categoryLabel };
  }

  return { category_id: null, category_name: null };
}

async function applyShelfMedicineAssignments(
  conn: mysql.PoolConnection,
  pharmacyId: number,
  shelfId: number,
  capacity: number | null,
  resolvedMeds: ResolvedMedicine[],
  replaceMedicines: boolean
): Promise<void> {
  if (replaceMedicines) {
    if (capacity !== null && resolvedMeds.length > capacity) {
      throw new HttpError(
        400,
        `Shelf capacity exceeded: capacity=${capacity}, attempting to assign ${resolvedMeds.length} medicine(s)`
      );
    }
    await conn.query(
      'DELETE FROM `Shelf_Medicine` WHERE pharmacy_id = ? AND shelf_id = ?;',
      [pharmacyId, shelfId]
    );
  } else if (capacity !== null && resolvedMeds.length > 0) {
    const [existingRows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT med_id FROM `Shelf_Medicine` WHERE pharmacy_id = ? AND shelf_id = ?;',
      [pharmacyId, shelfId]
    );
    const combinedIds = new Set(existingRows.map((r) => Number(r.med_id)));
    for (const m of resolvedMeds) {
      combinedIds.add(m.med_id);
    }
    if (combinedIds.size > capacity) {
      throw new HttpError(
        400,
        `Shelf capacity exceeded: capacity=${capacity}, resulting medicines=${combinedIds.size}`
      );
    }
  }

  for (const med of resolvedMeds) {
    await conn.query(
      `INSERT INTO \`Shelf_Medicine\` (pharmacy_id, shelf_id, med_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         shelf_id = VALUES(shelf_id),
         assigned_at = CURRENT_TIMESTAMP;`,
      [pharmacyId, shelfId, med.med_id]
    );
  }
}

export class ShelfService {
  /**
   * Creates or updates a Shelf_Location (upserts by shelf_id or pharmacy coordinates)
   * and assigns any specified medicines to that shelf.
   */
  public async saveOrUpdateShelfLocation(
    pharmacyId: number,
    input: SaveShelfLocationInput,
    userId?: number | null
  ) {
    const shelfName = (input.name ?? input.shelf_name)!;
    const categoryLabel = input.category ?? input.catagory ?? input.category_name ?? null;
    const medicineEntries = collectMedicineEntries(input);

    const conn = await pool.getConnection();
    let shelfId: number;
    let isNew = false;

    try {
      await conn.beginTransaction();

      const [pharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT pharmacy_id FROM `Pharmacy` WHERE pharmacy_id = ? LIMIT 1;',
        [pharmacyId]
      );
      if (pharmacyRows.length === 0) {
        throw new HttpError(404, `Pharmacy not found for pharmacy_id=${pharmacyId}`);
      }

      const category = await resolveCategory(conn, input.category_id, categoryLabel);
      const resolvedMeds = await resolveMedicines(conn, medicineEntries);

      if (input.shelf_id !== undefined) {
        const [existingById] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT shelf_id, pharmacy_id FROM `Shelf_Location` WHERE shelf_id = ? FOR UPDATE;',
          [input.shelf_id]
        );
        if (existingById.length === 0) {
          throw new HttpError(404, `Shelf not found for shelf_id=${input.shelf_id}`);
        }
        if (Number(existingById[0].pharmacy_id) !== pharmacyId) {
          throw new HttpError(403, 'You cannot modify a shelf belonging to another pharmacy');
        }
        shelfId = Number(existingById[0].shelf_id);

        await conn.query(
          `UPDATE \`Shelf_Location\`
           SET shelf_name = ?, row_number = ?, column_number = ?, shelf_number = ?,
               category_id = ?, category_name = ?, capacity = ?
           WHERE shelf_id = ? AND pharmacy_id = ?;`,
          [
            shelfName,
            input.row_number,
            input.column_number,
            input.shelf_number,
            category.category_id,
            category.category_name,
            input.capacity ?? null,
            shelfId,
            pharmacyId,
          ]
        );
      } else {
        const [existingByPos] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT shelf_id
           FROM \`Shelf_Location\`
           WHERE pharmacy_id = ? AND row_number = ? AND column_number = ? AND shelf_number = ?
           FOR UPDATE;`,
          [pharmacyId, input.row_number, input.column_number, input.shelf_number]
        );

        if (existingByPos.length > 0) {
          shelfId = Number(existingByPos[0].shelf_id);
          await conn.query(
            `UPDATE \`Shelf_Location\`
             SET shelf_name = ?, category_id = ?, category_name = ?, capacity = ?
             WHERE shelf_id = ?;`,
            [shelfName, category.category_id, category.category_name, input.capacity ?? null, shelfId]
          );
        } else {
          isNew = true;
          const [insertRes] = await conn.query<mysql.ResultSetHeader>(
            `INSERT INTO \`Shelf_Location\` (
               pharmacy_id, shelf_name, row_number, column_number, shelf_number,
               category_id, category_name, capacity
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              pharmacyId,
              shelfName,
              input.row_number,
              input.column_number,
              input.shelf_number,
              category.category_id,
              category.category_name,
              input.capacity ?? null,
            ]
          );
          shelfId = insertRes.insertId;
        }
      }

      await applyShelfMedicineAssignments(
        conn,
        pharmacyId,
        shelfId,
        input.capacity ?? null,
        resolvedMeds,
        input.replace_medicines
      );

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, ?, 'Shelf_Location', ?, ?, ?);`,
        [
          userId ?? null,
          isNew ? 'INSERT' : 'UPDATE',
          shelfId,
          JSON.stringify({
            shelf_id: shelfId,
            pharmacy_id: pharmacyId,
            shelf_name: shelfName,
            row_number: input.row_number,
            column_number: input.column_number,
            shelf_number: input.shelf_number,
            assigned_medicines: resolvedMeds.map((m) => m.brand_name),
          }),
          `${isNew ? 'Created' : 'Updated'} shelf '${shelfName}' (Col ${input.column_number}, Row ${input.row_number}, ${input.shelf_number})`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[ShelfService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const shelfDetails = await this.getShelfById(shelfId, pharmacyId);
    return {
      success: true,
      message: isNew
        ? 'Shelf location created and medicines assigned successfully.'
        : 'Shelf location updated and medicines assigned successfully.',
      shelf: shelfDetails.shelf,
    };
  }

  /**
   * Partially updates an existing shelf by shelfId and/or assigns medicines
   */
  public async updateShelfById(
    shelfId: number,
    pharmacyId: number,
    input: UpdateShelfByIdInput,
    userId?: number | null
  ) {
    const medicineEntries = collectMedicineEntries(input);
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT shelf_id, pharmacy_id, shelf_name, row_number, column_number, shelf_number,
                category_id, category_name, capacity
         FROM \`Shelf_Location\`
         WHERE shelf_id = ?
         FOR UPDATE;`,
        [shelfId]
      );

      if (rows.length === 0) {
        throw new HttpError(404, `Shelf not found for shelf_id=${shelfId}`);
      }

      const current = rows[0];
      if (Number(current.pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You cannot modify a shelf belonging to another pharmacy');
      }

      const nextName = input.name ?? input.shelf_name ?? current.shelf_name;
      const nextRow = input.row_number ?? current.row_number;
      const nextCol = input.column_number ?? current.column_number;
      const nextShelfNum = input.shelf_number ?? current.shelf_number;
      const nextCapacity =
        input.capacity !== undefined
          ? input.capacity
          : current.capacity != null
            ? Number(current.capacity)
            : null;

      let nextCategoryId = current.category_id != null ? Number(current.category_id) : null;
      let nextCategoryName = current.category_name ?? null;
      const categoryLabel = input.category ?? input.catagory ?? input.category_name;

      if (input.category_id !== undefined || categoryLabel !== undefined) {
        const resolvedCat = await resolveCategory(conn, input.category_id, categoryLabel);
        nextCategoryId = resolvedCat.category_id;
        nextCategoryName = resolvedCat.category_name;
      }

      if (
        nextRow !== current.row_number ||
        nextCol !== current.column_number ||
        nextShelfNum !== current.shelf_number
      ) {
        const [dup] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT shelf_id FROM \`Shelf_Location\`
           WHERE pharmacy_id = ? AND row_number = ? AND column_number = ? AND shelf_number = ? AND shelf_id <> ?
           LIMIT 1;`,
          [pharmacyId, nextRow, nextCol, nextShelfNum, shelfId]
        );
        if (dup.length > 0) {
          throw new HttpError(
            409,
            `Another shelf already exists at Row ${nextRow}, Column ${nextCol}, Shelf ${nextShelfNum}`
          );
        }
      }

      await conn.query(
        `UPDATE \`Shelf_Location\`
         SET shelf_name = ?, row_number = ?, column_number = ?, shelf_number = ?,
             category_id = ?, category_name = ?, capacity = ?
         WHERE shelf_id = ? AND pharmacy_id = ?;`,
        [
          nextName,
          nextRow,
          nextCol,
          nextShelfNum,
          nextCategoryId,
          nextCategoryName,
          nextCapacity,
          shelfId,
          pharmacyId,
        ]
      );

      const resolvedMeds = await resolveMedicines(conn, medicineEntries);
      if (resolvedMeds.length > 0 || input.replace_medicines) {
        await applyShelfMedicineAssignments(
          conn,
          pharmacyId,
          shelfId,
          nextCapacity,
          resolvedMeds,
          input.replace_medicines
        );
      }

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'UPDATE', 'Shelf_Location', ?, ?, ?);`,
        [
          userId ?? null,
          shelfId,
          JSON.stringify({
            shelf_name: nextName,
            row_number: nextRow,
            column_number: nextCol,
            shelf_number: nextShelfNum,
            capacity: nextCapacity,
          }),
          `Updated shelf ${shelfId} ('${nextName}')`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[ShelfService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const shelfDetails = await this.getShelfById(shelfId, pharmacyId);
    return {
      success: true,
      message: 'Shelf updated successfully.',
      shelf: shelfDetails.shelf,
    };
  }

  /**
   * Assigns one or more medicines to a specific shelfId
   */
  public async assignMedicinesToShelf(
    shelfId: number,
    pharmacyId: number,
    input: AssignMedicinesToShelfInput,
    userId?: number | null
  ) {
    const entries = collectMedicineEntries(input);
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT shelf_id, pharmacy_id, shelf_name, capacity FROM `Shelf_Location` WHERE shelf_id = ? FOR UPDATE;',
        [shelfId]
      );
      if (rows.length === 0) {
        throw new HttpError(404, `Shelf not found for shelf_id=${shelfId}`);
      }
      if (Number(rows[0].pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You cannot assign medicines to a shelf belonging to another pharmacy');
      }

      const capacity = rows[0].capacity != null ? Number(rows[0].capacity) : null;
      const resolvedMeds = await resolveMedicines(conn, entries);

      await applyShelfMedicineAssignments(
        conn,
        pharmacyId,
        shelfId,
        capacity,
        resolvedMeds,
        input.replace_medicines
      );

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'UPDATE', 'Shelf_Location', ?, ?, ?);`,
        [
          userId ?? null,
          shelfId,
          JSON.stringify({ assigned_medicines: resolvedMeds.map((m) => m.brand_name) }),
          `Assigned ${resolvedMeds.length} medicine(s) to shelf '${rows[0].shelf_name}'`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[ShelfService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const shelfDetails = await this.getShelfById(shelfId, pharmacyId);
    return {
      success: true,
      message: 'Medicines assigned to shelf successfully.',
      shelf: shelfDetails.shelf,
    };
  }

  /**
   * Unassigns a medicine from a shelf
   */
  public async removeMedicineFromShelf(
    shelfId: number,
    medId: number,
    pharmacyId: number,
    userId?: number | null
  ) {
    const [shelfRows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT shelf_id, pharmacy_id, shelf_name FROM `Shelf_Location` WHERE shelf_id = ? LIMIT 1;',
      [shelfId]
    );
    if (shelfRows.length === 0) {
      throw new HttpError(404, `Shelf not found for shelf_id=${shelfId}`);
    }
    if (Number(shelfRows[0].pharmacy_id) !== pharmacyId) {
      throw new HttpError(403, 'You cannot modify a shelf belonging to another pharmacy');
    }

    const [delRes] = await pool.query<mysql.ResultSetHeader>(
      'DELETE FROM `Shelf_Medicine` WHERE pharmacy_id = ? AND shelf_id = ? AND med_id = ?;',
      [pharmacyId, shelfId, medId]
    );
    if (delRes.affectedRows === 0) {
      throw new HttpError(404, `Medicine ${medId} is not assigned to shelf ${shelfId}`);
    }

    await pool.query(
      `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, description)
       VALUES (?, 'DELETE', 'Shelf_Medicine', ?, ?);`,
      [userId ?? null, shelfId, `Removed med_id=${medId} from shelf '${shelfRows[0].shelf_name}'`]
    );

    return {
      success: true,
      message: `Medicine ${medId} removed from shelf ${shelfId}.`,
    };
  }

  /**
   * Fetches a single shelf with its assigned medicines list
   */
  public async getShelfById(shelfId: number, pharmacyId: number) {
    const result = await this.listMedicinesByShelf(pharmacyId, {
      shelf_id: shelfId,
      view: 'grouped',
      include_unassigned: false,
    });

    const shelves = 'shelves' in result ? result.shelves : [];
    if (shelves.length === 0) {
      const [existsAny] = await pool.query<mysql.RowDataPacket[]>(
        'SELECT pharmacy_id FROM `Shelf_Location` WHERE shelf_id = ? LIMIT 1;',
        [shelfId]
      );
      if (existsAny.length > 0 && Number(existsAny[0].pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You do not have access to shelves from another pharmacy');
      }
      throw new HttpError(404, `Shelf not found for shelf_id=${shelfId}`);
    }

    return {
      success: true,
      shelf: shelves[0],
    };
  }

  /**
   * Lists all medicines organized according to Shelf_Location for a specific pharmacy
   */
  public async listMedicinesByShelf(pharmacyId: number, query: ShelfMedicinesQuery) {
    const shelfConditions: string[] = ['sl.pharmacy_id = ?'];
    const shelfParams: unknown[] = [pharmacyId];

    if (query.shelf_id !== undefined) {
      shelfConditions.push('sl.shelf_id = ?');
      shelfParams.push(query.shelf_id);
    }

    const [shelfRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         sl.shelf_id,
         sl.pharmacy_id,
         sl.shelf_name,
         sl.row_number,
         sl.column_number,
         sl.shelf_number,
         sl.category_id,
         COALESCE(sl.category_name, mc.category_name) AS category_name,
         sl.capacity,
         sl.created_at,
         sl.updated_at
       FROM \`Shelf_Location\` sl
       LEFT JOIN \`Meds_Category\` mc ON sl.category_id = mc.category_id
       WHERE ${shelfConditions.join(' AND ')}
       ORDER BY sl.shelf_number ASC, sl.row_number ASC, sl.column_number ASC, sl.shelf_id ASC;`,
      shelfParams
    );

    const medConditions: string[] = ['sm.pharmacy_id = ?'];
    const medParams: unknown[] = [pharmacyId, pharmacyId];

    if (query.shelf_id !== undefined) {
      medConditions.push('sm.shelf_id = ?');
      medParams.push(query.shelf_id);
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      medConditions.push(
        '(m.brand_name LIKE ? OR m.generic_name LIKE ? OR sl.shelf_name LIKE ? OR sl.shelf_number LIKE ?)'
      );
      medParams.push(pattern, pattern, pattern, pattern);
    }

    const [assignedRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         sm.shelf_id,
         sl.shelf_name,
         sl.row_number,
         sl.column_number,
         sl.shelf_number,
         m.med_id,
         m.brand_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         m.manufacturer,
         m.barcode,
         m.unit_type,
         mc.category_id,
         mc.category_name,
         sm.assigned_at,
         COALESCE(inv.total_stock, 0) AS total_stock,
         inv.selling_price
       FROM \`Shelf_Medicine\` sm
       JOIN \`Shelf_Location\` sl ON sm.shelf_id = sl.shelf_id
       JOIN \`Meds\` m ON sm.med_id = m.med_id
       JOIN \`Meds_Category\` mc ON m.category_id = mc.category_id
       LEFT JOIN (
         SELECT
           b.med_id,
           SUM(COALESCE(s.quantity_available, 0)) AS total_stock,
           MIN(CAST(b.selling_price AS DOUBLE)) AS selling_price
         FROM \`Med_Batch\` b
         LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
         WHERE b.pharmacy_id = ?
         GROUP BY b.med_id
       ) inv ON inv.med_id = m.med_id
       WHERE ${medConditions.join(' AND ')}
       ORDER BY sl.shelf_number ASC, sl.row_number ASC, sl.column_number ASC, m.brand_name ASC;`,
      medParams
    );

    if (query.view === 'flat') {
      const flatMedicines = assignedRows.map((r) => ({
        med_id: Number(r.med_id),
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        dosage_form: r.dosage_form,
        manufacturer: r.manufacturer ?? null,
        barcode: r.barcode ?? null,
        unit_type: r.unit_type,
        category_id: Number(r.category_id),
        category_name: r.category_name,
        total_stock: Number(r.total_stock ?? 0),
        selling_price: r.selling_price != null ? Number(r.selling_price) : null,
        shelf_id: Number(r.shelf_id),
        shelf_name: r.shelf_name,
        row_number: r.row_number,
        column_number: r.column_number,
        shelf_number: r.shelf_number,
        location_label: `Col ${r.column_number}, Row ${r.row_number}, ${r.shelf_number}`,
        assigned_at: r.assigned_at,
      }));

      return {
        pharmacy_id: pharmacyId,
        view: 'flat',
        total: flatMedicines.length,
        medicines: flatMedicines,
      };
    }

    // Grouped view: build each shelf with its assigned medicines
    const medsByShelf = new Map<number, Array<Record<string, unknown>>>();
    for (const r of assignedRows) {
      const sId = Number(r.shelf_id);
      if (!medsByShelf.has(sId)) medsByShelf.set(sId, []);
      medsByShelf.get(sId)!.push({
        med_id: Number(r.med_id),
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        dosage_form: r.dosage_form,
        manufacturer: r.manufacturer ?? null,
        barcode: r.barcode ?? null,
        unit_type: r.unit_type,
        category_id: Number(r.category_id),
        category_name: r.category_name,
        total_stock: Number(r.total_stock ?? 0),
        selling_price: r.selling_price != null ? Number(r.selling_price) : null,
        assigned_at: r.assigned_at,
      });
    }

    let filteredShelves = shelfRows.map((s) => {
      const sId = Number(s.shelf_id);
      const shelfMeds = medsByShelf.get(sId) ?? [];
      return {
        shelf_id: sId,
        pharmacy_id: Number(s.pharmacy_id),
        shelf_name: s.shelf_name,
        row_number: s.row_number,
        column_number: s.column_number,
        shelf_number: s.shelf_number,
        location_label: `Col ${s.column_number}, Row ${s.row_number}, ${s.shelf_number}`,
        category_id: s.category_id != null ? Number(s.category_id) : null,
        category_name: s.category_name ?? null,
        capacity: s.capacity != null ? Number(s.capacity) : null,
        assigned_count: shelfMeds.length,
        medicines: shelfMeds,
      };
    });

    if (query.search) {
      const q = query.search.toLowerCase();
      filteredShelves = filteredShelves.filter(
        (s) =>
          s.medicines.length > 0 ||
          s.shelf_name.toLowerCase().includes(q) ||
          s.shelf_number.toLowerCase().includes(q)
      );
    }

    let unassignedMedicines: Array<Record<string, unknown>> | undefined;
    if (query.include_unassigned) {
      const [unassignedRows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT
           m.med_id, m.brand_name, m.generic_name, m.strength, m.dosage_form,
           mc.category_name,
           COALESCE(inv.total_stock, 0) AS total_stock,
           inv.selling_price
         FROM \`Meds\` m
         JOIN \`Meds_Category\` mc ON m.category_id = mc.category_id
         LEFT JOIN \`Shelf_Medicine\` sm ON sm.med_id = m.med_id AND sm.pharmacy_id = ?
         LEFT JOIN (
           SELECT b.med_id, SUM(COALESCE(s.quantity_available, 0)) AS total_stock,
                  MIN(CAST(b.selling_price AS DOUBLE)) AS selling_price
           FROM \`Med_Batch\` b
           LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
           WHERE b.pharmacy_id = ?
           GROUP BY b.med_id
         ) inv ON inv.med_id = m.med_id
         WHERE sm.shelf_medicine_id IS NULL
         ORDER BY m.brand_name ASC;`,
        [pharmacyId, pharmacyId]
      );
      unassignedMedicines = unassignedRows.map((r) => ({
        med_id: Number(r.med_id),
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        dosage_form: r.dosage_form,
        category_name: r.category_name,
        total_stock: Number(r.total_stock ?? 0),
        selling_price: r.selling_price != null ? Number(r.selling_price) : null,
      }));
    }

    return {
      pharmacy_id: pharmacyId,
      view: 'grouped',
      total_shelves: filteredShelves.length,
      shelves: filteredShelves,
      ...(unassignedMedicines !== undefined ? { unassigned_medicines: unassignedMedicines } : {}),
    };
  }
}

export const shelfService = new ShelfService();
