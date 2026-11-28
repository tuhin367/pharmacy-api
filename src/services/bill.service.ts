import crypto from 'crypto';
import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import { BillListQuery, GenerateBillInput } from '../types/bill.types';
import { HttpError } from '../utils/HttpError';

interface AllocatedBatchSale {
  batch_id: number;
  batch_number: string;
  med_id: number;
  medicine_name: string;
  generic_name: string;
  strength: string;
  quantity: number;
  unit_selling_price: number;
  subtotal: number;
  remaining_stock: number;
}

export class BillService {
  /**
   * Lists bills strictly for a specific pharmacy
   */
  public async listBills(pharmacyId: number, query: BillListQuery) {
    const conditions: string[] = ['b.pharmacy_id = ?'];
    const params: unknown[] = [pharmacyId];

    if (query.bill_status) {
      conditions.push('b.bill_status = ?');
      params.push(query.bill_status);
    }
    if (query.payment_status) {
      conditions.push('b.payment_status = ?');
      params.push(query.payment_status);
    }
    if (query.customer_id !== undefined) {
      conditions.push('b.customer_id = ?');
      params.push(query.customer_id);
    }
    if (query.from_date) {
      conditions.push('DATE(b.bill_date) >= ?');
      params.push(query.from_date);
    }
    if (query.to_date) {
      conditions.push('DATE(b.bill_date) <= ?');
      params.push(query.to_date);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    params.push(query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.bill_id,
         b.pharmacy_id,
         b.worker_id,
         wu.full_name AS worker_name,
         b.customer_id,
         cu.full_name AS customer_name,
         b.bill_number,
         b.bill_date,
         CAST(b.subtotal AS DOUBLE) AS subtotal,
         CAST(b.discount AS DOUBLE) AS discount,
         CAST(b.total_amount AS DOUBLE) AS total_amount,
         b.payment_method,
         b.payment_status,
         b.bill_status,
         (SELECT COUNT(*) FROM \`Sale_Item\` si WHERE si.bill_id = b.bill_id) AS item_count
       FROM \`Bill\` b
       JOIN \`Pharmacy_Worker\` w ON b.worker_id = w.worker_id
       JOIN \`User\` wu ON w.user_id = wu.user_id
       LEFT JOIN \`Customer\` c ON b.customer_id = c.customer_id
       LEFT JOIN \`User\` cu ON c.user_id = cu.user_id
       ${whereClause}
       ORDER BY b.bill_date DESC, b.bill_id DESC
       LIMIT ?;`,
      params
    );

    return {
      pharmacy_id: pharmacyId,
      total: rows.length,
      bills: rows.map((r) => ({
        bill_id: Number(r.bill_id),
        pharmacy_id: Number(r.pharmacy_id),
        worker_id: Number(r.worker_id),
        worker_name: r.worker_name,
        customer_id: r.customer_id != null ? Number(r.customer_id) : null,
        customer_name: r.customer_name ?? null,
        bill_number: r.bill_number,
        bill_date: r.bill_date,
        subtotal: Number(r.subtotal),
        discount: Number(r.discount),
        total_amount: Number(r.total_amount),
        payment_method: r.payment_method ?? null,
        payment_status: r.payment_status,
        bill_status: r.bill_status,
        item_count: Number(r.item_count ?? 0),
      })),
    };
  }

  /**
   * Fetches full bill invoice and line items scoped to pharmacy_id
   */
  public async getBillById(billId: number, pharmacyId?: number) {
    const [billRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.bill_id,
         b.pharmacy_id,
         p.pharmacy_name,
         p.address AS pharmacy_address,
         p.phone AS pharmacy_phone,
         b.worker_id,
         wu.full_name AS worker_name,
         b.customer_id,
         cu.full_name AS customer_name,
         cu.phone AS customer_phone,
         b.bill_number,
         b.bill_date,
         CAST(b.subtotal AS DOUBLE) AS subtotal,
         CAST(b.discount AS DOUBLE) AS discount,
         CAST(b.total_amount AS DOUBLE) AS total_amount,
         b.payment_method,
         b.payment_status,
         b.bill_status
       FROM \`Bill\` b
       JOIN \`Pharmacy\` p ON b.pharmacy_id = p.pharmacy_id
       JOIN \`Pharmacy_Worker\` w ON b.worker_id = w.worker_id
       JOIN \`User\` wu ON w.user_id = wu.user_id
       LEFT JOIN \`Customer\` c ON b.customer_id = c.customer_id
       LEFT JOIN \`User\` cu ON c.user_id = cu.user_id
       WHERE b.bill_id = ?
       LIMIT 1;`,
      [billId]
    );

    if (billRows.length === 0) {
      throw new HttpError(404, `Bill not found for bill_id=${billId}`);
    }

    const billRow = billRows[0];
    if (pharmacyId !== undefined && Number(billRow.pharmacy_id) !== pharmacyId) {
      throw new HttpError(403, 'You do not have access to bills from another pharmacy');
    }

    const [itemRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         si.sale_item_id,
         si.batch_id,
         mb.batch_number,
         DATE_FORMAT(mb.expiry_date, '%Y-%m-%d') AS expiry_date,
         m.med_id,
         m.brand_name AS medicine_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         si.quantity,
         CAST(si.unit_selling_price AS DOUBLE) AS unit_selling_price,
         CAST(si.subtotal AS DOUBLE) AS subtotal
       FROM \`Sale_Item\` si
       JOIN \`Med_Batch\` mb ON si.batch_id = mb.batch_id
       JOIN \`Meds\` m ON mb.med_id = m.med_id
       WHERE si.bill_id = ?
       ORDER BY si.sale_item_id ASC;`,
      [billId]
    );

    return {
      success: true,
      bill: {
        bill_id: Number(billRow.bill_id),
        pharmacy_id: Number(billRow.pharmacy_id),
        pharmacy_name: billRow.pharmacy_name,
        pharmacy_address: billRow.pharmacy_address,
        pharmacy_phone: billRow.pharmacy_phone,
        worker_id: Number(billRow.worker_id),
        worker_name: billRow.worker_name,
        customer_id: billRow.customer_id != null ? Number(billRow.customer_id) : null,
        customer_name: billRow.customer_name ?? null,
        customer_phone: billRow.customer_phone ?? null,
        bill_number: billRow.bill_number,
        bill_date: billRow.bill_date,
        subtotal: Number(billRow.subtotal),
        discount: Number(billRow.discount),
        total_amount: Number(billRow.total_amount),
        payment_method: billRow.payment_method ?? null,
        payment_status: billRow.payment_status,
        bill_status: billRow.bill_status,
      },
      items: itemRows.map((it) => ({
        sale_item_id: Number(it.sale_item_id),
        batch_id: Number(it.batch_id),
        batch_number: it.batch_number,
        expiry_date: it.expiry_date,
        med_id: Number(it.med_id),
        medicine_name: it.medicine_name,
        generic_name: it.generic_name,
        strength: it.strength,
        dosage_form: it.dosage_form,
        quantity: Number(it.quantity),
        unit_selling_price: Number(it.unit_selling_price),
        subtotal: Number(it.subtotal),
      })),
    };
  }

  /**
   * Generates a Bill and records Sale_Items while atomically deducting Stock
   * (uses FEFO batch allocation when batch_id is not specified)
   */
  public async generateBill(
    pharmacyId: number,
    input: GenerateBillInput,
    authenticatedWorkerId?: number | null,
    authenticatedUserId?: number | null
  ) {
    const conn = await pool.getConnection();
    let billId: number;

    try {
      await conn.beginTransaction();

      // 1. Verify Pharmacy & resolve Worker
      const [pharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT pharmacy_id FROM `Pharmacy` WHERE pharmacy_id = ? LIMIT 1;',
        [pharmacyId]
      );
      if (pharmacyRows.length === 0) {
        throw new HttpError(404, `Pharmacy not found for pharmacy_id=${pharmacyId}`);
      }

      const requestedWorkerId = input.worker_id ?? authenticatedWorkerId ?? undefined;
      let workerId: number;
      let userId: number;

      if (requestedWorkerId !== undefined) {
        const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT worker_id, user_id, pharmacy_id
           FROM \`Pharmacy_Worker\`
           WHERE worker_id = ?
           LIMIT 1;`,
          [requestedWorkerId]
        );
        if (workerRows.length === 0) {
          throw new HttpError(404, `Pharmacy_Worker not found for worker_id=${requestedWorkerId}`);
        }
        if (Number(workerRows[0].pharmacy_id) !== pharmacyId) {
          throw new HttpError(
            403,
            `Worker ${requestedWorkerId} belongs to pharmacy_id=${workerRows[0].pharmacy_id}, not pharmacy_id=${pharmacyId}`
          );
        }
        workerId = Number(workerRows[0].worker_id);
        userId = Number(workerRows[0].user_id);
      } else {
        const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT worker_id, user_id
           FROM \`Pharmacy_Worker\`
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
        userId = authenticatedUserId ?? Number(workerRows[0].user_id);
      }

      // 2. Resolve optional Customer (NULL for walk-in customer)
      let customerId: number | null = input.customer_id ?? null;
      if (customerId !== null) {
        const [custRows] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT customer_id FROM `Customer` WHERE customer_id = ? LIMIT 1;',
          [customerId]
        );
        if (custRows.length === 0) {
          throw new HttpError(404, `Customer not found for customer_id=${customerId}`);
        }
      } else if (input.customer_phone) {
        const [custRows] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT c.customer_id
           FROM \`Customer\` c
           JOIN \`User\` u ON c.user_id = u.user_id
           WHERE u.phone = ?
           LIMIT 1;`,
          [input.customer_phone]
        );
        if (custRows.length === 0) {
          throw new HttpError(404, `Customer not found for phone='${input.customer_phone}'`);
        }
        customerId = Number(custRows[0].customer_id);
      }

      // 3. Allocate stock across batches and compute line items
      const allocatedItems: AllocatedBatchSale[] = [];
      let billSubtotal = 0;

      for (const item of input.items) {
        if (item.batch_id !== undefined) {
          const [batchRows] = await conn.query<mysql.RowDataPacket[]>(
            `SELECT b.batch_id, b.pharmacy_id, b.med_id, b.batch_number,
                    CAST(b.selling_price AS DOUBLE) AS selling_price,
                    m.brand_name, m.generic_name, m.strength,
                    s.stock_id, COALESCE(s.quantity_available, 0) AS quantity_available
             FROM \`Med_Batch\` b
             JOIN \`Meds\` m ON b.med_id = m.med_id
             LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
             WHERE b.batch_id = ?
             FOR UPDATE;`,
            [item.batch_id]
          );

          if (batchRows.length === 0) {
            throw new HttpError(404, `Batch not found for batch_id=${item.batch_id}`);
          }
          const batch = batchRows[0];
          if (Number(batch.pharmacy_id) !== pharmacyId) {
            throw new HttpError(
              403,
              `Batch ${item.batch_id} belongs to pharmacy_id=${batch.pharmacy_id}, not pharmacy_id=${pharmacyId}`
            );
          }

          const available = Number(batch.quantity_available);
          if (available < item.quantity) {
            throw new HttpError(
              400,
              `Insufficient stock for '${batch.brand_name}' (batch ${batch.batch_number}): available=${available}, requested=${item.quantity}`
            );
          }

          const remaining = available - item.quantity;
          await conn.query('UPDATE `Stock` SET quantity_available = ? WHERE stock_id = ?;', [
            remaining,
            batch.stock_id,
          ]);

          const unitPrice = item.unit_selling_price ?? Number(batch.selling_price);
          const lineSubtotal = Number((item.quantity * unitPrice).toFixed(2));
          billSubtotal = Number((billSubtotal + lineSubtotal).toFixed(2));

          allocatedItems.push({
            batch_id: Number(batch.batch_id),
            batch_number: batch.batch_number,
            med_id: Number(batch.med_id),
            medicine_name: batch.brand_name,
            generic_name: batch.generic_name,
            strength: batch.strength,
            quantity: item.quantity,
            unit_selling_price: unitPrice,
            subtotal: lineSubtotal,
            remaining_stock: remaining,
          });
        } else {
          // Resolve medicine by med_id or medicine_name
          const [medRows] = item.med_id
            ? await conn.query<mysql.RowDataPacket[]>(
                'SELECT med_id, brand_name, generic_name, strength FROM `Meds` WHERE med_id = ? LIMIT 1;',
                [item.med_id]
              )
            : await conn.query<mysql.RowDataPacket[]>(
                `SELECT med_id, brand_name, generic_name, strength
                 FROM \`Meds\`
                 WHERE LOWER(brand_name) = LOWER(?) OR LOWER(generic_name) = LOWER(?)
                 ORDER BY (LOWER(brand_name) = LOWER(?)) DESC
                 LIMIT 1;`,
                [item.medicine_name, item.medicine_name, item.medicine_name]
              );

          if (medRows.length === 0) {
            throw new HttpError(
              404,
              `Medicine not found for ${
                item.med_id ? `med_id=${item.med_id}` : `medicine_name='${item.medicine_name}'`
              }`
            );
          }
          const med = medRows[0];
          const medId = Number(med.med_id);

          // Lock all in-stock batches for this medicine at this pharmacy (FEFO order)
          const [batches] = await conn.query<mysql.RowDataPacket[]>(
            `SELECT b.batch_id, b.batch_number,
                    CAST(b.selling_price AS DOUBLE) AS selling_price,
                    s.stock_id, s.quantity_available
             FROM \`Med_Batch\` b
             JOIN \`Stock\` s ON b.batch_id = s.batch_id
             WHERE b.pharmacy_id = ? AND b.med_id = ? AND s.quantity_available > 0
             ORDER BY b.expiry_date ASC, b.batch_id ASC
             FOR UPDATE;`,
            [pharmacyId, medId]
          );

          const totalAvailable = batches.reduce((sum, b) => sum + Number(b.quantity_available), 0);
          if (totalAvailable < item.quantity) {
            throw new HttpError(
              400,
              `Insufficient stock for '${med.brand_name}' at pharmacy_id=${pharmacyId}: available=${totalAvailable}, requested=${item.quantity}`
            );
          }

          let remainingToDeduct = item.quantity;
          for (const batch of batches) {
            if (remainingToDeduct <= 0) break;
            const batchAvail = Number(batch.quantity_available);
            const take = Math.min(batchAvail, remainingToDeduct);
            const nextBatchQty = batchAvail - take;

            await conn.query('UPDATE `Stock` SET quantity_available = ? WHERE stock_id = ?;', [
              nextBatchQty,
              batch.stock_id,
            ]);

            const unitPrice = item.unit_selling_price ?? Number(batch.selling_price);
            const lineSubtotal = Number((take * unitPrice).toFixed(2));
            billSubtotal = Number((billSubtotal + lineSubtotal).toFixed(2));

            allocatedItems.push({
              batch_id: Number(batch.batch_id),
              batch_number: batch.batch_number,
              med_id: medId,
              medicine_name: med.brand_name,
              generic_name: med.generic_name,
              strength: med.strength,
              quantity: take,
              unit_selling_price: unitPrice,
              subtotal: lineSubtotal,
              remaining_stock: nextBatchQty,
            });

            remainingToDeduct -= take;
          }
        }
      }

      // 4. Validate discount & compute total_amount
      if (input.discount > billSubtotal) {
        throw new HttpError(
          400,
          `Discount (${input.discount}) cannot exceed bill subtotal (${billSubtotal})`
        );
      }

      const totalAmount = Number((billSubtotal - input.discount).toFixed(2));
      const billNumber =
        input.bill_number ??
        `BILL-${pharmacyId}-${Date.now().toString().slice(-8)}-${crypto.randomInt(100, 999)}`;

      // Check duplicate bill_number within pharmacy
      if (input.bill_number) {
        const [dupBill] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT bill_id FROM `Bill` WHERE pharmacy_id = ? AND bill_number = ? LIMIT 1;',
          [pharmacyId, billNumber]
        );
        if (dupBill.length > 0) {
          throw new HttpError(
            409,
            `Bill number '${billNumber}' already exists for pharmacy_id=${pharmacyId}`
          );
        }
      }

      // 5. Insert Bill
      const [billInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`Bill\` (
           pharmacy_id, worker_id, customer_id, bill_number, bill_date,
           subtotal, discount, total_amount, payment_method, payment_status, bill_status
         ) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?);`,
        [
          pharmacyId,
          workerId,
          customerId,
          billNumber,
          billSubtotal,
          input.discount,
          totalAmount,
          input.payment_method ?? null,
          input.payment_status,
          input.bill_status,
        ]
      );
      billId = billInsert.insertId;

      // 6. Insert Sale_Item rows
      for (const alloc of allocatedItems) {
        await conn.query(
          `INSERT INTO \`Sale_Item\` (bill_id, batch_id, quantity, unit_selling_price, subtotal)
           VALUES (?, ?, ?, ?, ?);`,
          [billId, alloc.batch_id, alloc.quantity, alloc.unit_selling_price, alloc.subtotal]
        );
      }

      // 7. Insert Audit_Log
      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'INSERT', 'Bill', ?, ?, ?);`,
        [
          userId,
          billId,
          JSON.stringify({
            bill_id: billId,
            bill_number: billNumber,
            pharmacy_id: pharmacyId,
            subtotal: billSubtotal,
            discount: input.discount,
            total_amount: totalAmount,
            items: allocatedItems.map((i) => ({
              batch_id: i.batch_id,
              medicine_name: i.medicine_name,
              quantity: i.quantity,
              unit_selling_price: i.unit_selling_price,
            })),
          }),
          `Generated bill ${billNumber} (Total: ${totalAmount})`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[BillService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const fullBill = await this.getBillById(billId, pharmacyId);
    return {
      success: true,
      message: 'Bill generated successfully.',
      bill: fullBill.bill,
      items: fullBill.items,
    };
  }

  /**
   * Cancels a bill and restores sold quantities back to Stock inside a transaction
   */
  public async cancelBill(billId: number, pharmacyId: number, userId?: number | null) {
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [billRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT bill_id, pharmacy_id, bill_number, bill_status, payment_status
         FROM \`Bill\`
         WHERE bill_id = ?
         FOR UPDATE;`,
        [billId]
      );

      if (billRows.length === 0) {
        throw new HttpError(404, `Bill not found for bill_id=${billId}`);
      }

      const bill = billRows[0];
      if (Number(bill.pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You cannot cancel a bill belonging to another pharmacy');
      }
      if (bill.bill_status === 'Cancelled') {
        throw new HttpError(400, `Bill ${bill.bill_number} is already cancelled`);
      }

      const [saleItems] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT batch_id, quantity FROM `Sale_Item` WHERE bill_id = ?;',
        [billId]
      );

      for (const item of saleItems) {
        await conn.query(
          `UPDATE \`Stock\`
           SET quantity_available = quantity_available + ?
           WHERE batch_id = ?;`,
          [Number(item.quantity), Number(item.batch_id)]
        );
      }

      const nextPaymentStatus = bill.payment_status === 'Paid' ? 'Refunded' : bill.payment_status;

      await conn.query(
        `UPDATE \`Bill\`
         SET bill_status = 'Cancelled', payment_status = ?
         WHERE bill_id = ?;`,
        [nextPaymentStatus, billId]
      );

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, old_value, new_value, description)
         VALUES (?, 'UPDATE', 'Bill', ?, ?, ?, ?);`,
        [
          userId ?? null,
          billId,
          JSON.stringify({ bill_status: bill.bill_status, payment_status: bill.payment_status }),
          JSON.stringify({ bill_status: 'Cancelled', payment_status: nextPaymentStatus }),
          `Cancelled bill ${bill.bill_number} and restored ${saleItems.length} batch stock record(s)`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[BillService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const updated = await this.getBillById(billId, pharmacyId);
    return {
      success: true,
      message: 'Bill cancelled and stock restored successfully.',
      bill: updated.bill,
      items: updated.items,
    };
  }
}

export const billService = new BillService();
