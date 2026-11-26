export interface Medicine {
  med_id: number;
  brand_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  category_id: number;
  category_name: string;
  manufacturer: string | null;
  barcode: string | null;
  units_per_pack: number | null;
  unit_type: string;
}

export interface MedicineSearchResult extends Medicine {
  matched_on: string[];
  score: number;
}

export interface UniversalSearchResponse {
  query: string;
  total: number;
  execution_time_ms: number;
  medicines: MedicineSearchResult[];
}
