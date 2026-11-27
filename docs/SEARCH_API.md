# Universal Medicine Search API Documentation

## Overview

The **Universal Medicine Search API** provides sub-millisecond prefix search across all medicine attributes using an in-memory **Trie (Prefix Tree)** data structure. On server startup, the service queries MySQL (`Meds` joined with `Meds_Category`) and builds the prefix index automatically.

- **Base URL:** `http://localhost:4000`
- **Interactive Swagger UI:** `http://localhost:4000/api-docs`
- **OpenAPI Spec JSON:** `http://localhost:4000/api-docs.json`

---

## How the Trie Indexing & Ranking Works

### 1. Indexed Medicine Fields
A single search query `q` searches universally across the following attributes:

| Field | Example |
|---|---|
| `brand_name` | `"Napa"`, `"Napa Extra"`, `"Ace Plus"` |
| `generic_name` | `"Paracetamol"`, `"Paracetamol + Caffeine"` |
| `category_name` | `"Analgesics & Antipyretics"`, `"Antibiotics"` |
| `strength` | `"500 mg"`, `"250 mg/5ml"` |
| `dosage_form` | `"Tablet"`, `"Capsule"`, `"Syrup"` |
| `manufacturer` | `"Beximco Pharmaceuticals"`, `"Square Pharmaceuticals"` |

### 2. Normalization & Tokenization
- Input text is trimmed, lowercased, and normalized while preserving `+`, `-`, `.`, and `/`.
- Each field is indexed by:
  1. **Full normalized phrase** (e.g., `"napa extra"`, `"500 mg"`).
  2. **Individual words** for multi-word fields (e.g., `"napa"`, `"extra"`).
  3. **Space-collapsed variant** (e.g., `"500mg"` from `"500 mg"`).

### 3. Relevance Scoring
Matching medicines are ranked by `score` descending (with ties broken alphabetically by `brand_name`):

| Match Condition | Score Weight |
|---|---|
| Exact match on `brand_name` | `+100` |
| Prefix match at start of `brand_name` | `+60` |
| Sub-word match on `brand_name` | `+40` |
| Exact match on `generic_name` | `+80` |
| Prefix match at start of `generic_name` | `+50` |
| Sub-word match on `generic_name` | `+35` |
| Prefix match at start of `category_name` / sub-word | `+30` / `+20` |
| Prefix match at start of `strength` / sub-word | `+25` / `+15` |
| Match on `dosage_form` | `+10` |
| Match on `manufacturer` | `+10` |

---

## Endpoints

### 1. Search Medicines

Searches universally across all indexed medicine fields by prefix.

- **URL:** `GET /api/medicines/search`
- **Alias:** `GET /api/search`

#### Query Parameters

| Parameter | Type | Required | Constraints / Default | Description |
|---|---|---|---|---|
| `q` | `string` | Yes | Trimmed, min length `1` | Search prefix or keyword (e.g. `napa`, `parac`, `500`, `antibio`) |
| `limit` | `integer` | No | `1` to `100`, default `20` | Maximum number of medicines to return |

#### Example Request

```bash
curl "http://localhost:4000/api/medicines/search?q=nap&limit=10"
```

#### Success Response (`200 OK`)

```json
{
  "query": "nap",
  "total": 2,
  "execution_time_ms": 0.045,
  "medicines": [
    {
      "med_id": 1,
      "brand_name": "Napa",
      "generic_name": "Paracetamol",
      "strength": "500 mg",
      "dosage_form": "Tablet",
      "category_id": 1,
      "category_name": "Analgesics & Antipyretics",
      "manufacturer": "Beximco Pharmaceuticals",
      "barcode": "8941001",
      "units_per_pack": 10,
      "unit_type": "Box",
      "matched_on": ["brand_name"],
      "score": 60
    },
    {
      "med_id": 2,
      "brand_name": "Napa Extra",
      "generic_name": "Paracetamol + Caffeine",
      "strength": "500 mg + 65 mg",
      "dosage_form": "Tablet",
      "category_id": 1,
      "category_name": "Analgesics & Antipyretics",
      "manufacturer": "Beximco Pharmaceuticals",
      "barcode": "8941002",
      "units_per_pack": 10,
      "unit_type": "Box",
      "matched_on": ["brand_name"],
      "score": 60
    }
  ]
}
```

#### Validation Error (`400 Bad Request`)

Returned when `q` is missing/empty or `limit` is outside `1..100`:

```json
{
  "error": "Invalid search query",
  "details": {
    "formErrors": [],
    "fieldErrors": {
      "q": ["Search query \"q\" must be at least 1 character long"]
    }
  }
}
```

---

### 2. Reload Search Index

Re-queries MySQL (`Meds` joined with `Meds_Category`) and rebuilds the in-memory Trie index on demand (useful after inserting or editing medicines directly in the database).

- **URL:** `POST /api/medicines/search/reload`

#### Example Request

```bash
curl -X POST "http://localhost:4000/api/medicines/search/reload"
```

#### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Trie index reloaded successfully directly from database.",
  "stats": {
    "totalMedicines": 10,
    "durationMs": 18
  }
}
```

#### Server Error (`500 Internal Server Error`)

```json
{
  "error": "Failed to reload search index from database",
  "details": "<error message>"
}
```

---

## Source Files

| Layer | File |
|---|---|
| Routes | `src/routes/medicine.routes.ts`, `src/routes/index.ts` |
| Controller | `src/controllers/medicine.controller.ts` |
| Service | `src/services/medicineSearch.service.ts` |
| Data Structure | `src/trie/MedicineTrie.ts` |
| Types | `src/types/medicine.types.ts` |
