import { Medicine, MedicineSearchResult, UniversalSearchResponse } from '../types/medicine.types';

class TrieNode {
  children: Map<string, TrieNode> = new Map();
  // Map of med_id -> Set of field names that matched (e.g. 'brand_name', 'generic_name')
  matches: Map<number, Set<string>> = new Map();
}

export class MedicineTrie {
  private root: TrieNode;
  private medicineStore: Map<number, Medicine>;
  private indexedTermsCount: number = 0;
  private totalNodesCount: number = 1;
  private lastLoadedAt: Date | null = null;

  constructor() {
    this.root = new TrieNode();
    this.medicineStore = new Map();
  }

  /**
   * Normalizes text for case-insensitive, punctuation-tolerant prefix indexing
   */
  public static normalize(text: string): string {
    if (!text) return '';
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s\+\-\.\/]/g, ' ')
      .replace(/\s+/g, ' ');
  }

  /**
   * Extracts search tokens from a string (full phrase, individual words, space-collapsed)
   */
  public static extractTokens(text: string): string[] {
    if (!text) return [];
    const normalized = MedicineTrie.normalize(text);
    if (!normalized) return [];

    const tokens = new Set<string>();
    tokens.add(normalized);

    // Individual words
    const words = normalized.split(' ').filter((w) => w.length > 0);
    if (words.length > 1) {
      for (const w of words) {
        tokens.add(w);
      }
    }

    // Space-collapsed variant (e.g. "500 mg" -> "500mg")
    const collapsed = normalized.replace(/\s+/g, '');
    if (collapsed && collapsed !== normalized) {
      tokens.add(collapsed);
    }

    return Array.from(tokens);
  }

  /**
   * Inserts a key token for a medicine and records the matching attribute
   */
  private insertToken(rawKey: string, medId: number, field: string): void {
    const key = MedicineTrie.normalize(rawKey);
    if (!key) return;

    let curr = this.root;
    for (const char of key) {
      let next = curr.children.get(char);
      if (!next) {
        next = new TrieNode();
        curr.children.set(char, next);
        this.totalNodesCount++;
      }
      curr = next;
    }

    // Record the medicine match at this terminal node
    let fields = curr.matches.get(medId);
    if (!fields) {
      fields = new Set<string>();
      curr.matches.set(medId, fields);
      this.indexedTermsCount++;
    }
    fields.add(field);
  }

  /**
   * Indexes all searchable fields of a medicine into the Trie
   */
  public indexMedicine(med: Medicine): void {
    this.medicineStore.set(med.med_id, med);

    // 1. brand_name
    for (const token of MedicineTrie.extractTokens(med.brand_name)) {
      this.insertToken(token, med.med_id, 'brand_name');
    }

    // 2. generic_name
    for (const token of MedicineTrie.extractTokens(med.generic_name)) {
      this.insertToken(token, med.med_id, 'generic_name');
    }

    // 3. category_name
    for (const token of MedicineTrie.extractTokens(med.category_name)) {
      this.insertToken(token, med.med_id, 'category_name');
    }

    // 4. strength
    for (const token of MedicineTrie.extractTokens(med.strength)) {
      this.insertToken(token, med.med_id, 'strength');
    }

    // 5. dosage_form
    for (const token of MedicineTrie.extractTokens(med.dosage_form)) {
      this.insertToken(token, med.med_id, 'dosage_form');
    }

    // 6. manufacturer (if present)
    if (med.manufacturer) {
      for (const token of MedicineTrie.extractTokens(med.manufacturer)) {
        this.insertToken(token, med.med_id, 'manufacturer');
      }
    }
  }

  /**
   * Resets and rebuilds the Trie from a list of medicines
   */
  public loadMedicines(medicines: Medicine[]): void {
    this.root = new TrieNode();
    this.medicineStore.clear();
    this.indexedTermsCount = 0;
    this.totalNodesCount = 1;

    for (const med of medicines) {
      this.indexMedicine(med);
    }

    this.lastLoadedAt = new Date();
  }

  /**
   * Universal Prefix Search: finds all medicines matching the query across all fields
   */
  public search(query: string, limit: number = 20): UniversalSearchResponse {
    const start = process.hrtime.bigint();
    const normalizedQuery = MedicineTrie.normalize(query);

    if (!normalizedQuery) {
      return {
        query: '',
        total: 0,
        execution_time_ms: 0,
        medicines: [],
      };
    }

    // 1. Traverse to the node representing the prefix
    let curr = this.root;
    for (const char of normalizedQuery) {
      const next = curr.children.get(char);
      if (!next) {
        const end = process.hrtime.bigint();
        return {
          query,
          total: 0,
          execution_time_ms: Number(end - start) / 1_000_000,
          medicines: [],
        };
      }
      curr = next;
    }

    // 2. Breadth-First Search (BFS) to gather all matching medicines in the subtree
    const aggregatedMatches = new Map<number, Set<string>>();
    const queue: TrieNode[] = [curr];

    while (queue.length > 0) {
      const node = queue.shift()!;

      if (node.matches.size > 0) {
        for (const [medId, fields] of node.matches.entries()) {
          let existing = aggregatedMatches.get(medId);
          if (!existing) {
            existing = new Set<string>();
            aggregatedMatches.set(medId, existing);
          }
          for (const f of fields) {
            existing.add(f);
          }
        }
      }

      for (const childNode of node.children.values()) {
        queue.push(childNode);
      }
    }

    // 3. Score and rank results
    const results: MedicineSearchResult[] = [];

    for (const [medId, matchedFields] of aggregatedMatches.entries()) {
      const medicine = this.medicineStore.get(medId);
      if (!medicine) continue;

      let score = 0;
      const brandNorm = MedicineTrie.normalize(medicine.brand_name);
      const genericNorm = MedicineTrie.normalize(medicine.generic_name);
      const categoryNorm = MedicineTrie.normalize(medicine.category_name);
      const strengthNorm = MedicineTrie.normalize(medicine.strength);

      // Scoring weights
      if (brandNorm === normalizedQuery) {
        score += 100;
      } else if (brandNorm.startsWith(normalizedQuery)) {
        score += 60;
      } else if (matchedFields.has('brand_name')) {
        score += 40;
      }

      if (genericNorm === normalizedQuery) {
        score += 80;
      } else if (genericNorm.startsWith(normalizedQuery)) {
        score += 50;
      } else if (matchedFields.has('generic_name')) {
        score += 35;
      }

      if (categoryNorm.startsWith(normalizedQuery)) {
        score += 30;
      } else if (matchedFields.has('category_name')) {
        score += 20;
      }

      if (strengthNorm.startsWith(normalizedQuery)) {
        score += 25;
      } else if (matchedFields.has('strength')) {
        score += 15;
      }

      if (matchedFields.has('dosage_form')) {
        score += 10;
      }

      if (matchedFields.has('manufacturer')) {
        score += 10;
      }

      results.push({
        ...medicine,
        matched_on: Array.from(matchedFields),
        score,
      });
    }

    // Sort by score descending, then brand_name ascending
    results.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.brand_name.localeCompare(b.brand_name);
    });

    const end = process.hrtime.bigint();
    const execution_time_ms = Math.round((Number(end - start) / 1_000_000) * 1000) / 1000;

    return {
      query,
      total: results.length,
      execution_time_ms,
      medicines: results.slice(0, limit),
    };
  }

  public getStats() {
    return {
      total_medicines: this.medicineStore.size,
      total_indexed_terms: this.indexedTermsCount,
      total_trie_nodes: this.totalNodesCount,
      last_loaded_at: this.lastLoadedAt,
    };
  }
}
