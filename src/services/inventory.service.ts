import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  BatchStockAdjustInput,
  InventoryListQuery,
  InventoryUpdateInput,
} from '../types/inventory.types';
import { HttpError } from '../utils/HttpError';

export { HttpError };

function toMySqlDateTime(input?: string): string {
  const date = input ? new Date(input) : new Date();
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, `Invalid purchase_date format: '${input}'`);
  }
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export class InventoryService {
  /**
   * Lists medicine inventory across batches and stock
   */
  public async getInventory(query: InventoryListQuery) {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.pharmacy_id !== undefined) {
      conditions.push('b.pharmacy_id = ?');
      params.push(query.pharmacy_id);
    }
    if (query.med_id !== undefined) {
      conditions.push('b.med_id = ?');
      params.push(query.med_id);
    }
    if (query.batch_number !== undefined) {
      conditions.push('b.batch_number = ?');
      params.push(query.batch_number);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.batch_id,
         b.pharmacy_id,
         p.pharmacy_name,
         b.med_id,
         m.brand_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         c.category_name,
         b.supplier_id,
         sup.company_name AS supplier_name,
         b.batch_number,
         DATE_FORMAT(b.manufacturing_date, '%Y-%m-%d') AS manufacturing_date,
         DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date,
         CAST(b.purchase_price AS DOUBLE) AS purchase_price,
         CAST(b.selling_price AS DOUBLE) AS selling_price,
         COALESCE(s.quantity_available, 0) AS quantity_available,
         s.last_updated
       FROM Med_Batch b
       JOIN Pharmacy p ON b.pharmacy_id = p.pharmacy_id
       JOIN Meds m ON b.med_id = m.med_id
       JOIN Meds_Category c ON m.category_id = c.category_id
       JOIN Supplier sup ON b.supplier_id = sup.supplier_id
       LEFT JOIN Stock s ON b.batch_id = s.batch_id
       ${whereClause}
       ORDER BY b.expiry_date ASC, b.batch_id DESC
       LIMIT ?;`,
      params
    );

    return {
      total: rows.length,
      inventory: rows,
    };
  }

  /**
   * Adds or updates medicine inventory stock inside a single database transaction:
   * - Resolves Medicine, Supplier, Pharmacy, and Pharmacy_Worker
   * - Upserts Med_Batch (unique on pharmacy_id, med_id, batch_number)
   * - Increments Stock.quantity_available
   * - Records Purchase + Purchase_Item for auditability and historical pricing
   * - Inserts an Audit_Log entry
   */
  public async updateMedicineInventory(input: InventoryUpdateInput) {
    const purchaseDateTime = toMySqlDateTime(input.purchase_date);
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // 1. Resolve Medicine
      const [medRows] = input.med_id
        ? await conn.query<mysql.RowDataPacket[]>(
            'SELECT med_id, brand_name, generic_name, strength FROM Meds WHERE med_id = ? LIMIT 1;',
            [input.med_id]
          )
        : await conn.query<mysql.RowDataPacket[]>(
            `SELECT med_id, brand_name, generic_name, strength
             FROM Meds
             WHERE LOWER(brand_name) = LOWER(?) OR LOWER(generic_name) = LOWER(?)
             ORDER BY (LOWER(brand_name) = LOWER(?)) DESC
             LIMIT 1;`,
            [input.medicine_name, input.medicine_name, input.medicine_name]
          );

      if (medRows.length === 0) {
        throw new HttpError(
          404,
          `Medicine not found for ${input.med_id ? `med_id=${input.med_id}` : `medicine_name='${input.medicine_name}'`}`
        );
      }
      const medicine = medRows[0];
      const medId = Number(medicine.med_id);

      // 2. Resolve Pharmacy & Worker (enforce same-pharmacy consistency)
      let pharmacyId: number;
      let workerId: number;
      let userId: number;

      if (input.worker_id !== undefined) {
        const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT worker_id, user_id, pharmacy_id
           FROM Pharmacy_Worker
           WHERE worker_id = ?
           LIMIT 1;`,
          [input.worker_id]
        );
        if (workerRows.length === 0) {
          throw new HttpError(404, `Pharmacy_Worker not found for worker_id=${input.worker_id}`);
        }
        const worker = workerRows[0];
        if (input.pharmacy_id !== undefined && Number(worker.pharmacy_id) !== input.pharmacy_id) {
          throw new HttpError(
            400,
            `Worker ${input.worker_id} belongs to pharmacy_id=${worker.pharmacy_id}, not pharmacy_id=${input.pharmacy_id}`
          );
        }
        workerId = Number(worker.worker_id);
        userId = Number(worker.user_id);
        pharmacyId = Number(worker.pharmacy_id);
      } else {
        pharmacyId = input.pharmacy_id!;
        const [pharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT pharmacy_id FROM Pharmacy WHERE pharmacy_id = ? LIMIT 1;',
          [pharmacyId]
        );
        if (pharmacyRows.length === 0) {
          throw new HttpError(404, `Pharmacy not found for pharmacy_id=${pharmacyId}`);
        }
        const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT worker_id, user_id
           FROM Pharmacy_Worker
           WHERE pharmacy_id = ? AND employment_status = 'Active'
           ORDER BY worker_id ASC
           LIMIT 1;`,
          [pharmacyId]
        );
        if (workerRows.length === 0) {
          throw new HttpError(
            400,
            `No active Pharmacy_Worker found for pharmacy_id=${pharmacyId}. Provide a valid worker_id.`
          );
        }
        workerId = Number(workerRows[0].worker_id);
        userId = Number(workerRows[0].user_id);
      }

      // 3. Resolve Supplier scoped to this pharmacy
      const [supplierRows] = input.supplier_id
        ? await conn.query<mysql.RowDataPacket[]>(
            'SELECT supplier_id, pharmacy_id, company_name FROM Supplier WHERE supplier_id = ? LIMIT 1;',
            [input.supplier_id]
          )
        : await conn.query<mysql.RowDataPacket[]>(
            `SELECT supplier_id, pharmacy_id, company_name
             FROM Supplier
             WHERE pharmacy_id = ? AND (LOWER(company_name) = LOWER(?) OR LOWER(supplier_name) = LOWER(?))
             ORDER BY (LOWER(company_name) = LOWER(?)) DESC
             LIMIT 1;`,
            [pharmacyId, input.supplier_name, input.supplier_name, input.supplier_name]
          );

      if (supplierRows.length === 0) {
        throw new HttpError(
          404,
          `Supplier not found for pharmacy_id=${pharmacyId} (${
            input.supplier_id ? `supplier_id=${input.supplier_id}` : `supplier_name='${input.supplier_name}'`
          })`
        );
      }
      const supplier = supplierRows[0];
      if (Number(supplier.pharmacy_id) !== pharmacyId) {
        throw new HttpError(
          400,
          `Supplier ${supplier.supplier_id} belongs to pharmacy_id=${supplier.pharmacy_id}, not pharmacy_id=${pharmacyId}`
        );
      }
      const supplierId = Number(supplier.supplier_id);

      // 4. Upsert Med_Batch (unique by pharmacy_id, med_id, batch_number)
      const [existingBatches] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT batch_id, purchase_price, selling_price, DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiry_date
         FROM Med_Batch
         WHERE pharmacy_id = ? AND med_id = ? AND batch_number = ?
         FOR UPDATE;`,
        [pharmacyId, medId, input.batch_number]
      );

      let batchId: number;
      let isNewBatch = false;
      let resolvedSellingPrice: number;

      if (existingBatches.length > 0) {
        const existingBatch = existingBatches[0];
        batchId = Number(existingBatch.batch_id);
        resolvedSellingPrice = input.selling_price ?? Number(existingBatch.selling_price);

        await conn.query(
          `UPDATE Med_Batch
           SET supplier_id = ?,
               expiry_date = ?,
               manufacturing_date = COALESCE(?, manufacturing_date),
               purchase_price = ?,
               selling_price = ?
           WHERE batch_id = ?;`,
          [
            supplierId,
            input.expiry_date,
            input.manufacturing_date ?? null,
            input.purchase_price,
            resolvedSellingPrice,
            batchId,
          ]
        );
      } else {
        isNewBatch = true;
        resolvedSellingPrice = input.selling_price ?? input.purchase_price;

        const [batchInsert] = await conn.query<mysql.ResultSetHeader>(
          `INSERT INTO Med_Batch (
             pharmacy_id, med_id, supplier_id, batch_number,
             manufacturing_date, expiry_date, purchase_price, selling_price
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            pharmacyId,
            medId,
            supplierId,
            input.batch_number,
            input.manufacturing_date ?? null,
            input.expiry_date,
            input.purchase_price,
            resolvedSellingPrice,
          ]
        );
        batchId = batchInsert.insertId;
      }

      // 5. Upsert Stock (increment quantity_available)
      const [existingStocks] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT stock_id, quantity_available FROM Stock WHERE batch_id = ? FOR UPDATE;',
        [batchId]
      );

      const previousQuantity = existingStocks.length > 0 ? Number(existingStocks[0].quantity_available) : 0;
      const newQuantity = previousQuantity + input.quantity;

      if (existingStocks.length > 0) {
        await conn.query('UPDATE Stock SET quantity_available = ? WHERE stock_id = ?;', [
          newQuantity,
          existingStocks[0].stock_id,
        ]);
      } else {
        await conn.query('INSERT INTO Stock (batch_id, quantity_available) VALUES (?, ?);', [
          batchId,
          newQuantity,
        ]);
      }

      // 6. Record Purchase + Purchase_Item
      const subtotal = Number((input.quantity * input.purchase_price).toFixed(2));
      const noteParts: string[] = [];
      if (input.notes) noteParts.push(input.notes);
      if (input.selling_discount !== undefined) {
        noteParts.push(`selling_discount: ${input.selling_discount}`);
      }
      const combinedNotes = noteParts.length > 0 ? noteParts.join(' | ') : null;

      const [purchaseInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO Purchase (
           pharmacy_id, supplier_id, worker_id, invoice_number,
           purchase_date, total_amount, payment_status, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          pharmacyId,
          supplierId,
          workerId,
          input.invoice_number ?? null,
          purchaseDateTime,
          subtotal,
          input.payment_status,
          combinedNotes,
        ]
      );
      const purchaseId = purchaseInsert.insertId;

      await conn.query(
        `INSERT INTO Purchase_Item (
           purchase_id, med_id, batch_id, quantity, unit_purchase_price, subtotal
         ) VALUES (?, ?, ?, ?, ?, ?);`,
        [purchaseId, medId, batchId, input.quantity, input.purchase_price, subtotal]
      );

      // 7. Record Audit_Log
      await conn.query(
        `INSERT INTO Audit_Log (
           user_id, action_type, entity_name, entity_id, old_value, new_value, description
         ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          userId,
          isNewBatch ? 'INSERT' : 'UPDATE',
          'Stock',
          batchId,
          JSON.stringify({ quantity_available: previousQuantity }),
          JSON.stringify({
            quantity_available: newQuantity,
            added_quantity: input.quantity,
            purchase_price: input.purchase_price,
            selling_price: resolvedSellingPrice,
            selling_discount: input.selling_discount ?? null,
            expiry_date: input.expiry_date,
          }),
          `Inventory stock updated for ${medicine.brand_name} (batch ${input.batch_number})`,
        ]
      );

      await conn.commit();

      return {
        success: true,
        message: isNewBatch
          ? 'New medicine batch created and inventory stock added.'
          : 'Existing medicine batch updated and inventory stock incremented.',
        data: {
          pharmacy_id: pharmacyId,
          worker_id: workerId,
          med_id: medId,
          medicine_name: medicine.brand_name,
          generic_name: medicine.generic_name,
          strength: medicine.strength,
          supplier_id: supplierId,
          supplier_name: supplier.company_name,
          batch_id: batchId,
          batch_number: input.batch_number,
          expiry_date: input.expiry_date,
          purchase_date: purchaseDateTime,
          purchase_price: input.purchase_price,
          selling_price: resolvedSellingPrice,
          selling_discount: input.selling_discount ?? null,
          previous_quantity: previousQuantity,
          added_quantity: input.quantity,
          quantity_available: newQuantity,
          purchase_id: purchaseId,
          total_amount: subtotal,
        },
      };
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[InventoryService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Adjusts stock quantity (add, deduct, or set) and optional batch price/expiry for an existing batch
   */
  public async adjustBatchStock(batchId: number, input: BatchStockAdjustInput) {
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [batchRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT b.batch_id, b.med_id, b.batch_number, b.purchase_price, b.selling_price,
                DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date,
                s.stock_id, COALESCE(s.quantity_available, 0) AS quantity_available
         FROM Med_Batch b
         LEFT JOIN Stock s ON b.batch_id = s.batch_id
         WHERE b.batch_id = ?
         FOR UPDATE;`,
        [batchId]
      );

      if (batchRows.length === 0) {
        throw new HttpError(404, `Batch not found for batch_id=${batchId}`);
      }

      const row = batchRows[0];
      const previousQuantity = Number(row.quantity_available);
      let newQuantity: number;

      if (input.operation === 'add') {
        newQuantity = previousQuantity + input.quantity;
      } else if (input.operation === 'deduct') {
        newQuantity = previousQuantity - input.quantity;
        if (newQuantity < 0) {
          throw new HttpError(
            400,
            `Insufficient stock for batch_id=${batchId}: available=${previousQuantity}, requested_deduct=${input.quantity}`
          );
        }
      } else {
        newQuantity = input.quantity;
      }

      if (row.stock_id != null) {
        await conn.query('UPDATE Stock SET quantity_available = ? WHERE stock_id = ?;', [
          newQuantity,
          row.stock_id,
        ]);
      } else {
        await conn.query('INSERT INTO Stock (batch_id, quantity_available) VALUES (?, ?);', [
          batchId,
          newQuantity,
        ]);
      }

      const nextPurchasePrice = input.purchase_price ?? Number(row.purchase_price);
      const nextSellingPrice = input.selling_price ?? Number(row.selling_price);
      const nextExpiryDate = input.expiry_date ?? String(row.expiry_date);

      if (
        input.purchase_price !== undefined ||
        input.selling_price !== undefined ||
        input.expiry_date !== undefined
      ) {
        await conn.query(
          `UPDATE Med_Batch
           SET purchase_price = ?, selling_price = ?, expiry_date = ?
           WHERE batch_id = ?;`,
          [nextPurchasePrice, nextSellingPrice, nextExpiryDate, batchId]
        );
      }

      await conn.query(
        `INSERT INTO Audit_Log (
           user_id, action_type, entity_name, entity_id, old_value, new_value, description
         ) VALUES (?, 'UPDATE', 'Stock', ?, ?, ?, ?);`,
        [
          input.user_id ?? null,
          batchId,
          JSON.stringify({
            quantity_available: previousQuantity,
            purchase_price: Number(row.purchase_price),
            selling_price: Number(row.selling_price),
            expiry_date: String(row.expiry_date),
          }),
          JSON.stringify({
            quantity_available: newQuantity,
            purchase_price: nextPurchasePrice,
            selling_price: nextSellingPrice,
            expiry_date: nextExpiryDate,
          }),
          `Manual stock adjustment (${input.operation}) for batch ${row.batch_number}`,
        ]
      );

      await conn.commit();

      return {
        success: true,
        message: 'Batch inventory updated successfully.',
        data: {
          batch_id: batchId,
          batch_number: row.batch_number,
          med_id: Number(row.med_id),
          previous_quantity: previousQuantity,
          quantity_available: newQuantity,
          purchase_price: nextPurchasePrice,
          selling_price: nextSellingPrice,
          expiry_date: nextExpiryDate,
        },
      };
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[InventoryService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }
  }
}

export const inventoryService = new InventoryService();
