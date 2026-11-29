import { Request, Response } from 'express';
import mysql from 'mysql2/promise';
import { pool, testDatabaseConnection } from '../config/database';
import { ENV } from '../config/env';
import { medicineSearchService } from '../services/medicineSearch.service';

export class SystemController {
  /**
   * GET /api/health
   */
  public async getHealth(req: Request, res: Response): Promise<void> {
    const dbStatus = await testDatabaseConnection();
    res.json({
      status: dbStatus.connected ? 'healthy' : 'degraded',
      database: dbStatus.connected ? 'connected' : 'disconnected',
      databaseError: dbStatus.error,
      medicineTrie: medicineSearchService.getStats(),
      timestamp: Date.now(),
    });
  }

  /**
   * GET /api/tables
   * Lists all tables and row counts in MySQL database
   */
  public async getTables(req: Request, res: Response): Promise<void> {
    try {
      const [rows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT TABLE_NAME, TABLE_ROWS 
         FROM information_schema.TABLES 
         WHERE TABLE_SCHEMA = ? 
         ORDER BY TABLE_NAME;`,
        [ENV.DB_NAME]
      );
      res.json({ database: ENV.DB_NAME, tables: rows });
    } catch (err) {
      res.status(500).json({
        error: 'Failed to retrieve tables',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /
   * Root welcome & API sitemap
   */
  public async getRootStatus(req: Request, res: Response): Promise<void> {
    const dbStatus = await testDatabaseConnection();
    res.json({
      app: 'Pharmacy Management System API',
      status: 'online',
      database: {
        type: 'MySQL / MariaDB',
        connected: dbStatus.connected,
        host: `${ENV.DB_HOST}:${ENV.DB_PORT}`,
        database: ENV.DB_NAME,
        error: dbStatus.error,
      },
      searchEngine: {
        type: 'In-Memory Prefix Tree (Trie)',
        stats: medicineSearchService.getStats(),
      },
      endpoints: {
        swaggerUi: 'GET /api-docs',
        swaggerSpec: 'GET /api-docs.json',
        registerAccount: 'POST /api/auth/register (account_type: pharmacy_owner | user)',
        registerOwner: 'POST /api/auth/register/owner',
        registerUser: 'POST /api/auth/register/user',
        login: 'POST /api/auth/login',
        profile: 'GET /api/auth/me',
        universalMedicineSearch: 'GET /api/medicines/search?q={query}&limit={number}',
        universalSearchAlias: 'GET /api/search?q={query}&limit={number}',
        reloadMedicineSearch: 'POST /api/medicines/search/reload',
        listInventory: 'GET /api/inventory?pharmacy_id={id}&med_id={id}',
        updateInventory: 'POST /api/inventory/update',
        adjustBatchStock: 'PATCH /api/inventory/{batchId}',
        listSuppliers: 'GET /api/suppliers?pharmacy_id={id}&search={term}&is_verified={true|false}',
        supplierDetails: 'GET /api/suppliers/{supplierId}',
        addSupplier: 'POST /api/suppliers',
        updateSupplier: 'PATCH /api/suppliers/{supplierId}',
        listBills: 'GET /api/bills?pharmacy_id={id}',
        billDetails: 'GET /api/bills/{billId}?pharmacy_id={id}',
        generateBill: 'POST /api/bills (or POST /api/bills/generate)',
        cancelBill: 'PATCH /api/bills/{billId}/cancel',
        listMedicinesByShelf: 'GET /api/shelves/medicines?pharmacy_id={id}&view={grouped|flat}',
        saveShelfLocation: 'POST /api/shelves/update',
        assignMedicineToShelf: 'PUT /api/shelves/{shelfId}/assign',
        listStaff: 'GET /api/staff?pharmacy_id={id}&date={YYYY-MM-DD}',
        staffDetails: 'GET /api/staff/{workerId}?pharmacy_id={id}',
        markStaffAttendance: 'POST /api/staff/attendance',
        markStaffAttend: 'POST /api/staff/{workerId}/attend',
        markStaffAbsent: 'POST /api/staff/{workerId}/absent',
        salesReport: 'GET /api/reports/sales?pharmacy_id={id}&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD',
        expireReport: 'GET /api/reports/expiring?pharmacy_id={id}&preset=next_90_days',
        stockReport: 'GET /api/reports/stock?pharmacy_id={id}&low_stock_threshold=5',
        demandingReport: 'GET /api/reports/demanding-medicines?pharmacy_id={id}&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD',
        searchPharmacies: 'GET /api/pharmacies/search?q={shop_name}',
        nearbyPharmacies: 'GET /api/pharmacies/nearby?latitude={lat}&longitude={lng}&radius_km=10 (or ?location={address})',
        listPharmacies: 'GET /api/pharmacies',
        pharmacyDetails: 'GET /api/pharmacies/{pharmacyId}',
        healthCheck: 'GET /api/health',
        tablesList: 'GET /api/tables',
        syncPush: 'POST /api/sync/push',
        syncPull: 'GET /api/sync/pull?since={timestamp}&limit={number}',
      },
      message: dbStatus.connected
        ? 'Backend is online and communicating directly with MySQL!'
        : 'Backend is running, but MySQL is unreachable. Please verify MySQL service.',
    });
  }
}

export const systemController = new SystemController();
