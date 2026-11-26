import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import { MedicineTrie } from '../trie/MedicineTrie';
import { Medicine, UniversalSearchResponse } from '../types/medicine.types';

export class MedicineSearchService {
  private trie: MedicineTrie;

  constructor() {
    this.trie = new MedicineTrie();
  }

  /**
   * Directly fetches all medicines from MySQL and populates the Trie
   */
  public async loadMedicinesFromDatabase(): Promise<{
    totalMedicines: number;
    durationMs: number;
  }> {
    const startTime = Date.now();
    console.log('[MedicineSearchService] Fetching medicines from MySQL database...');

    const [rows] = await pool.query<mysql.RowDataPacket[]>(`
      SELECT 
        m.med_id,
        m.brand_name,
        m.generic_name,
        m.strength,
        m.dosage_form,
        m.category_id,
        c.category_name,
        m.manufacturer,
        m.barcode,
        m.units_per_pack,
        m.unit_type
      FROM Meds m
      JOIN Meds_Category c ON m.category_id = c.category_id
      ORDER BY m.med_id;
    `);

    const medicines: Medicine[] = rows.map((r) => ({
      med_id: Number(r.med_id),
      brand_name: r.brand_name,
      generic_name: r.generic_name,
      strength: r.strength,
      dosage_form: r.dosage_form,
      category_id: Number(r.category_id),
      category_name: r.category_name,
      manufacturer: r.manufacturer ?? null,
      barcode: r.barcode ?? null,
      units_per_pack: r.units_per_pack != null ? Number(r.units_per_pack) : null,
      unit_type: r.unit_type,
    }));

    this.trie.loadMedicines(medicines);

    const durationMs = Date.now() - startTime;
    console.log(
      `[MedicineSearchService] Trie indexed ${medicines.length} medicines directly from DB in ${durationMs}ms.`
    );

    return {
      totalMedicines: medicines.length,
      durationMs,
    };
  }

  /**
   * Universal search across all medicine fields using the Trie
   */
  public search(query: string, limit: number = 20): UniversalSearchResponse {
    return this.trie.search(query, limit);
  }

  /**
   * Reloads Trie index on demand directly from the database
   */
  public async reload(): Promise<{ totalMedicines: number; durationMs: number }> {
    return this.loadMedicinesFromDatabase();
  }

  public getStats() {
    return this.trie.getStats();
  }
}

export const medicineSearchService = new MedicineSearchService();
