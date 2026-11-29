import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  DemandingReportQuery,
  ExpireReportQuery,
  SalesReportQuery,
  StockReportQuery,
} from '../types/report.types';
import { HttpError } from '../utils/HttpError';

interface ResolvedDateRange {
  start_date: string | null;
  end_date: string | null;
}

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return formatYmd(dt);
}

function resolvePastDateRange(
  startDate?: string,
  endDate?: string,
  preset?: 'this_month' | 'last_month' | 'last_90_days' | 'all_time',
  defaultPreset: 'this_month' | 'all_time' = 'this_month'
): ResolvedDateRange {
  if (startDate || endDate) {
    if (startDate && endDate && startDate > endDate) {
      throw new HttpError(400, 'start_date cannot be after end_date');
    }
    return { start_date: startDate ?? null, end_date: endDate ?? null };
  }

  const now = new Date();
  const effectivePreset = preset ?? defaultPreset;

  if (effectivePreset === 'all_time') {
    return { start_date: null, end_date: null };
  }
  if (effectivePreset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start_date: formatYmd(start), end_date: formatYmd(now) };
  }
  if (effectivePreset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start_date: formatYmd(start), end_date: formatYmd(end) };
  }
  // last_90_days
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 89);
  return { start_date: formatYmd(start), end_date: formatYmd(now) };
}

function resolveExpireDateRange(
  startDate?: string,
  endDate?: string,
  preset?: 'next_90_days' | 'this_month' | 'last_month' | 'all_batches'
): ResolvedDateRange {
  if (startDate || endDate) {
    if (startDate && endDate && startDate > endDate) {
      throw new HttpError(400, 'start_date cannot be after end_date');
    }
    return { start_date: startDate ?? null, end_date: endDate ?? null };
  }

  const now = new Date();
  const effectivePreset = preset ?? 'next_90_days';

  if (effectivePreset === 'all_batches') {
    return { start_date: null, end_date: null };
  }
  if (effectivePreset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start_date: formatYmd(start), end_date: formatYmd(end) };
  }
  if (effectivePreset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start_date: formatYmd(start), end_date: formatYmd(end) };
  }
  // next_90_days: match UI default window starting 30 days back through +90 days ahead
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 90);
  return { start_date: formatYmd(start), end_date: formatYmd(end) };
}

function computePreviousPeriod(range: ResolvedDateRange): ResolvedDateRange {
  if (!range.start_date || !range.end_date) {
    return { start_date: null, end_date: null };
  }

  const [sy, sm, sd] = range.start_date.split('-').map(Number);
  const [ey, em] = range.end_date.split('-').map(Number);

  // If current range starts on the 1st of a month and ends in the same month, compare with full previous calendar month
  if (sd === 1 && sy === ey && sm === em) {
    const prevStart = new Date(sy, sm - 2, 1);
    const prevEnd = new Date(sy, sm - 1, 0);
    return { start_date: formatYmd(prevStart), end_date: formatYmd(prevEnd) };
  }

  const startMs = new Date(sy, sm - 1, sd).getTime();
  const [ey2, em2, ed2] = range.end_date.split('-').map(Number);
  const endMs = new Date(ey2, em2 - 1, ed2).getTime();
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);

  return {
    start_date: addDays(range.start_date, -spanDays),
    end_date: addDays(range.start_date, -1),
  };
}

export class ReportService {
  /**
   * 1. Monthly Sales Report
   */
  public async getSalesReport(pharmacyId: number, query: SalesReportQuery) {
    const range = resolvePastDateRange(query.start_date, query.end_date, query.preset, 'this_month');

    const conditions: string[] = ["b.pharmacy_id = ? AND b.bill_status <> 'Cancelled'"];
    const params: unknown[] = [pharmacyId];

    if (range.start_date) {
      conditions.push('DATE(b.bill_date) >= ?');
      params.push(range.start_date);
    }
    if (range.end_date) {
      conditions.push('DATE(b.bill_date) <= ?');
      params.push(range.end_date);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [summaryRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CAST(b.total_amount AS DOUBLE)), 0) AS total_sales,
         COUNT(*) AS total_invoices,
         COALESCE(SUM(CAST(b.discount AS DOUBLE)), 0) AS total_discount
       FROM \`Bill\` b
       ${whereClause};`,
      params
    );

    const [breakdownRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         COALESCE(b.payment_method, 'Unspecified') AS payment_method,
         COUNT(*) AS bill_count,
         COALESCE(SUM(CAST(b.total_amount AS DOUBLE)), 0) AS total_amount
       FROM \`Bill\` b
       ${whereClause}
       GROUP BY COALESCE(b.payment_method, 'Unspecified')
       ORDER BY total_amount DESC;`,
      params
    );

    const [invoiceRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.bill_id,
         b.bill_number,
         DATE_FORMAT(b.bill_date, '%Y-%m-%d') AS bill_date,
         COALESCE(b.payment_method, 'Unspecified') AS payment_method,
         b.payment_status,
         b.bill_status,
         CAST(b.subtotal AS DOUBLE) AS subtotal,
         CAST(b.discount AS DOUBLE) AS discount,
         CAST(b.total_amount AS DOUBLE) AS total_amount,
         (SELECT COUNT(*) FROM \`Sale_Item\` si WHERE si.bill_id = b.bill_id) AS item_count
       FROM \`Bill\` b
       ${whereClause}
       ORDER BY b.bill_date DESC, b.bill_id DESC;`,
      params
    );

    const s = summaryRows[0];
    const totalSales = Math.round(Number(s?.total_sales ?? 0) * 100) / 100;
    const totalInvoices = Number(s?.total_invoices ?? 0);
    const avgBillValue = totalInvoices > 0 ? Math.round((totalSales / totalInvoices) * 100) / 100 : 0;
    const totalDiscount = Math.round(Number(s?.total_discount ?? 0) * 100) / 100;

    return {
      pharmacy_id: pharmacyId,
      start_date: range.start_date,
      end_date: range.end_date,
      summary: {
        total_sales: totalSales,
        total_invoices: totalInvoices,
        avg_bill_value: avgBillValue,
        total_discount: totalDiscount,
      },
      payment_method_breakdown: breakdownRows.map((r) => ({
        payment_method: r.payment_method,
        bill_count: Number(r.bill_count),
        total_amount: Math.round(Number(r.total_amount) * 100) / 100,
      })),
      invoices: invoiceRows.map((inv) => ({
        bill_id: Number(inv.bill_id),
        bill_number: inv.bill_number,
        bill_date: inv.bill_date,
        payment_method: inv.payment_method,
        payment_status: inv.payment_status,
        bill_status: inv.bill_status,
        item_count: Number(inv.item_count ?? 0),
        subtotal: Number(inv.subtotal),
        discount: Number(inv.discount),
        total_amount: Number(inv.total_amount),
      })),
    };
  }

  /**
   * 2. Expire Products Report
   */
  public async getExpireReport(pharmacyId: number, query: ExpireReportQuery) {
    const range = resolveExpireDateRange(query.start_date, query.end_date, query.preset);

    const conditions: string[] = ['b.pharmacy_id = ?'];
    const params: unknown[] = [pharmacyId];

    if (!query.include_zero_stock) {
      conditions.push('COALESCE(s.quantity_available, 0) > 0');
    }
    if (range.start_date) {
      conditions.push('b.expiry_date >= ?');
      params.push(range.start_date);
    }
    if (range.end_date) {
      conditions.push('b.expiry_date <= ?');
      params.push(range.end_date);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.batch_id,
         b.med_id,
         m.brand_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         b.batch_number,
         DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date,
         DATEDIFF(b.expiry_date, CURDATE()) AS days_left,
         COALESCE(s.quantity_available, 0) AS quantity_available,
         CAST(b.purchase_price AS DOUBLE) AS purchase_price,
         CAST(b.selling_price AS DOUBLE) AS selling_price
       FROM \`Med_Batch\` b
       JOIN \`Meds\` m ON b.med_id = m.med_id
       LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
       ${whereClause}
       ORDER BY b.expiry_date ASC, b.batch_id ASC;`,
      params
    );

    let alreadyExpiredCount = 0;
    let expiringWithin30DaysCount = 0;
    let atRiskStockCost = 0;

    const batches = rows.map((r) => {
      const daysLeft = Number(r.days_left);
      const qty = Number(r.quantity_available);
      const purchasePrice = Number(r.purchase_price);
      const atRiskCost = Math.round(qty * purchasePrice * 100) / 100;
      atRiskStockCost += atRiskCost;

      let statusLabel: 'Expired' | 'Expiring Soon' | 'Upcoming';
      if (daysLeft < 0) {
        statusLabel = 'Expired';
        alreadyExpiredCount++;
      } else if (daysLeft <= 30) {
        statusLabel = 'Expiring Soon';
        expiringWithin30DaysCount++;
      } else {
        statusLabel = 'Upcoming';
      }

      return {
        batch_id: Number(r.batch_id),
        med_id: Number(r.med_id),
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        dosage_form: r.dosage_form,
        batch_number: r.batch_number,
        expiry_date: r.expiry_date,
        days_left: daysLeft,
        status_label: statusLabel,
        quantity_available: qty,
        purchase_price: purchasePrice,
        selling_price: Number(r.selling_price),
        at_risk_cost: atRiskCost,
      };
    });

    return {
      pharmacy_id: pharmacyId,
      start_date: range.start_date,
      end_date: range.end_date,
      summary: {
        already_expired_count: alreadyExpiredCount,
        expiring_within_30d_count: expiringWithin30DaysCount,
        at_risk_batch_count: batches.length,
        at_risk_stock_cost: Math.round(atRiskStockCost * 100) / 100,
      },
      batches,
    };
  }

  /**
   * 3. Stock Report
   */
  public async getStockReport(pharmacyId: number, query: StockReportQuery) {
    const range = resolvePastDateRange(query.start_date, query.end_date, query.preset, 'all_time');
    const threshold = query.low_stock_threshold;

    const conditions: string[] = ['b.pharmacy_id = ?'];
    const params: unknown[] = [pharmacyId];

    if (range.start_date) {
      conditions.push('DATE(COALESCE(s.last_updated, b.created_at)) >= ?');
      params.push(range.start_date);
    }
    if (range.end_date) {
      conditions.push('DATE(COALESCE(s.last_updated, b.created_at)) <= ?');
      params.push(range.end_date);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         b.batch_id,
         b.med_id,
         m.brand_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         b.batch_number,
         DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date,
         DATE_FORMAT(COALESCE(s.last_updated, b.created_at), '%Y-%m-%d') AS updated_date,
         COALESCE(s.quantity_available, 0) AS quantity_available,
         CAST(b.purchase_price AS DOUBLE) AS purchase_price,
         CAST(b.selling_price AS DOUBLE) AS selling_price
       FROM \`Med_Batch\` b
       JOIN \`Meds\` m ON b.med_id = m.med_id
       LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
       ${whereClause}
       ORDER BY quantity_available ASC, b.expiry_date ASC;`,
      params
    );

    let totalRetailValue = 0;
    let totalCostValue = 0;
    let totalUnits = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const batches = rows.map((r) => {
      const qty = Number(r.quantity_available);
      const unitSellingPrice = Number(r.selling_price);
      const unitPurchasePrice = Number(r.purchase_price);
      const retailValue = Math.round(qty * unitSellingPrice * 100) / 100;
      const costValue = Math.round(qty * unitPurchasePrice * 100) / 100;

      totalRetailValue += retailValue;
      totalCostValue += costValue;
      totalUnits += qty;

      let stockStatus: 'Out of Stock' | 'Low Stock' | 'In Stock';
      if (qty === 0) {
        stockStatus = 'Out of Stock';
        outOfStockCount++;
      } else if (qty <= threshold) {
        stockStatus = 'Low Stock';
        lowStockCount++;
      } else {
        stockStatus = 'In Stock';
      }

      return {
        batch_id: Number(r.batch_id),
        med_id: Number(r.med_id),
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        dosage_form: r.dosage_form,
        batch_number: r.batch_number,
        expiry_date: r.expiry_date,
        updated_date: r.updated_date,
        quantity_available: qty,
        unit_purchase_price: unitPurchasePrice,
        unit_selling_price: unitSellingPrice,
        retail_value: retailValue,
        cost_value: costValue,
        stock_status: stockStatus,
      };
    });

    return {
      pharmacy_id: pharmacyId,
      start_date: range.start_date,
      end_date: range.end_date,
      low_stock_threshold: threshold,
      summary: {
        total_retail_value: Math.round(totalRetailValue * 100) / 100,
        total_cost_value: Math.round(totalCostValue * 100) / 100,
        total_units: totalUnits,
        total_skus: batches.length,
        low_stock_count: lowStockCount,
        out_of_stock_count: outOfStockCount,
      },
      batches,
    };
  }

  /**
   * 4. Demanding Medicine Report (Current period vs Previous period)
   */
  public async getDemandingMedicineReport(pharmacyId: number, query: DemandingReportQuery) {
    const currentRange = resolvePastDateRange(
      query.start_date,
      query.end_date,
      query.preset,
      'this_month'
    );
    const previousRange = computePreviousPeriod(currentRange);

    const buildPeriodCondition = (range: ResolvedDateRange, params: unknown[]) => {
      const conds = ["bl.pharmacy_id = ? AND bl.bill_status <> 'Cancelled'"];
      params.push(pharmacyId);
      if (range.start_date) {
        conds.push('DATE(bl.bill_date) >= ?');
        params.push(range.start_date);
      }
      if (range.end_date) {
        conds.push('DATE(bl.bill_date) <= ?');
        params.push(range.end_date);
      }
      return conds.join(' AND ');
    };

    const currentParams: unknown[] = [];
    const currentWhere = buildPeriodCondition(currentRange, currentParams);

    const [currentRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         m.med_id,
         m.brand_name,
         m.generic_name,
         m.strength,
         SUM(si.quantity) AS sold_units,
         SUM(CAST(si.subtotal AS DOUBLE)) AS revenue
       FROM \`Sale_Item\` si
       JOIN \`Bill\` bl ON si.bill_id = bl.bill_id
       JOIN \`Med_Batch\` mb ON si.batch_id = mb.batch_id
       JOIN \`Meds\` m ON mb.med_id = m.med_id
       WHERE ${currentWhere}
       GROUP BY m.med_id, m.brand_name, m.generic_name, m.strength
       ORDER BY sold_units DESC, revenue DESC
       LIMIT ?;`,
      [...currentParams, query.limit]
    );

    const [currentTotalRow] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT COALESCE(SUM(si.quantity), 0) AS total_sold_units
       FROM \`Sale_Item\` si
       JOIN \`Bill\` bl ON si.bill_id = bl.bill_id
       WHERE ${currentWhere};`,
      currentParams
    );

    const prevMap = new Map<number, { sold_units: number; revenue: number }>();
    let previousTotalSoldUnits = 0;

    if (previousRange.start_date && previousRange.end_date) {
      const prevParams: unknown[] = [];
      const prevWhere = buildPeriodCondition(previousRange, prevParams);

      const [prevRows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT
           mb.med_id,
           SUM(si.quantity) AS sold_units,
           SUM(CAST(si.subtotal AS DOUBLE)) AS revenue
         FROM \`Sale_Item\` si
         JOIN \`Bill\` bl ON si.bill_id = bl.bill_id
         JOIN \`Med_Batch\` mb ON si.batch_id = mb.batch_id
         WHERE ${prevWhere}
         GROUP BY mb.med_id;`,
        prevParams
      );

      for (const r of prevRows) {
        const units = Number(r.sold_units ?? 0);
        previousTotalSoldUnits += units;
        prevMap.set(Number(r.med_id), {
          sold_units: units,
          revenue: Math.round(Number(r.revenue ?? 0) * 100) / 100,
        });
      }
    }

    // Fetch current stock left per med_id for this pharmacy
    const stockMap = new Map<number, number>();
    if (currentRows.length > 0) {
      const medIds = currentRows.map((r) => Number(r.med_id));
      const [stockRows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT b.med_id, COALESCE(SUM(s.quantity_available), 0) AS stock_left
         FROM \`Med_Batch\` b
         LEFT JOIN \`Stock\` s ON b.batch_id = s.batch_id
         WHERE b.pharmacy_id = ? AND b.med_id IN (?)
         GROUP BY b.med_id;`,
        [pharmacyId, medIds]
      );
      for (const sr of stockRows) {
        stockMap.set(Number(sr.med_id), Number(sr.stock_left ?? 0));
      }
    }

    const medicines = currentRows.map((r, idx) => {
      const medId = Number(r.med_id);
      const currUnits = Number(r.sold_units ?? 0);
      const currRevenue = Math.round(Number(r.revenue ?? 0) * 100) / 100;
      const prev = prevMap.get(medId) ?? { sold_units: 0, revenue: 0 };
      const changeUnits = currUnits - prev.sold_units;
      const changePercentage =
        prev.sold_units > 0
          ? Math.round((changeUnits / prev.sold_units) * 10000) / 100
          : null;

      let trendBadge: 'New Demand' | 'Rising' | 'Declining' | 'Steady';
      if (prev.sold_units === 0 && currUnits > 0) {
        trendBadge = 'New Demand';
      } else if (changeUnits > 0) {
        trendBadge = 'Rising';
      } else if (changeUnits < 0) {
        trendBadge = 'Declining';
      } else {
        trendBadge = 'Steady';
      }

      return {
        rank: idx + 1,
        med_id: medId,
        brand_name: r.brand_name,
        generic_name: r.generic_name,
        strength: r.strength,
        stock_left: stockMap.get(medId) ?? 0,
        current_sold_units: currUnits,
        current_revenue: currRevenue,
        previous_sold_units: prev.sold_units,
        previous_revenue: prev.revenue,
        change_units: changeUnits,
        change_percentage: changePercentage,
        trend_badge: trendBadge,
      };
    });

    return {
      pharmacy_id: pharmacyId,
      current_period: currentRange,
      previous_period:
        previousRange.start_date && previousRange.end_date ? previousRange : null,
      summary: {
        current_sold_units: Number(currentTotalRow[0]?.total_sold_units ?? 0),
        previous_sold_units: previousTotalSoldUnits,
      },
      total_medicines: medicines.length,
      medicines,
    };
  }
}

export const reportService = new ReportService();
