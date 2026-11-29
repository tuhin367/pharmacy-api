import app from './app';
import { ENV } from './config/env';
import { pool, createAdminConnection } from './config/database';
import { initializeSchema } from './db/initSchema';
import { medicineSearchService } from './services/medicineSearch.service';

/**
 * Initializes database schema and in-memory Trie index before server starts
 */
async function initializeApp() {
  try {
    // 1. Ensure MySQL database exists
    const adminConn = await createAdminConnection();
    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${ENV.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      console.log(`[Database] Database '${ENV.DB_NAME}' verified.`);
    } finally {
      await adminConn.end();
    }

    // 2. Ensure all tables exist in schema
    const conn = await pool.getConnection();
    try {
      await initializeSchema(conn);
      console.log('[Database] Schema verified and ready.');
    } finally {
      conn.release();
    }

    // 3. Load medicines directly from database into the Trie prefix search index
    try {
      await medicineSearchService.loadMedicinesFromDatabase();
    } catch (trieErr) {
      console.warn('[MedicineSearch] Could not build initial Trie index:', (trieErr as Error).message);
    }
  } catch (err) {
    console.warn(`[Database Warning] Could not connect to MySQL at ${ENV.DB_HOST}:${ENV.DB_PORT}:`, (err as Error).message);
    console.warn('-> Ensure MySQL is running in your XAMPP Control Panel or MySQL service.');
  }
}

// Start HTTP Server
initializeApp().then(() => {
  app.listen(ENV.PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`Pharmacy Management System Backend Running!`);
    console.log(`Server URL:        http://localhost:${ENV.PORT}`);
    console.log(`Swagger UI:        http://localhost:${ENV.PORT}/api-docs`);
    console.log(`Auth API:          POST http://localhost:${ENV.PORT}/api/auth/register | /login`);
    console.log(`Health Check:      http://localhost:${ENV.PORT}/api/health`);
    console.log(`Medicine Search:   http://localhost:${ENV.PORT}/api/medicines/search?q=napa`);
    console.log(`Inventory Update:  POST http://localhost:${ENV.PORT}/api/inventory/update`);
    console.log(`Suppliers API:     GET/POST http://localhost:${ENV.PORT}/api/suppliers`);
    console.log(`Billing API:       POST http://localhost:${ENV.PORT}/api/bills/generate`);
    console.log(`Shelf Location:    GET/POST http://localhost:${ENV.PORT}/api/shelves/medicines`);
    console.log(`Staff Attendance:  GET/POST http://localhost:${ENV.PORT}/api/staff`);
    console.log(`Reports API:       GET http://localhost:${ENV.PORT}/api/reports/sales|expiring|stock|demanding-medicines`);
    console.log(`Pharmacies API:    GET http://localhost:${ENV.PORT}/api/pharmacies/search?q=... | /nearby`);
    console.log(`Universal Search:  http://localhost:${ENV.PORT}/api/search?q=napa`);
    console.log(`MySQL Database:    ${ENV.DB_HOST}:${ENV.DB_PORT} (DB: ${ENV.DB_NAME})`);
    console.log(`======================================================\n`);
  });
});
