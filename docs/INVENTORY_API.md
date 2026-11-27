# Medicine Inventory API Documentation

## Overview

The **Medicine Inventory API** manages medicine batches (`Med_Batch`), live stock counts (`Stock`), supplier restock purchases (`Purchase` and `Purchase_Item`), and audit trails (`Audit_Log`). All stock mutations execute inside **MySQL database transactions** and enforce non-negative stock constraints.

- **Base URL:** `http://localhost:4000`
- **Interactive Swagger UI:** `http://localhost:4000/api-docs`
- **OpenAPI Spec JSON:** `http://localhost:4000/api-docs.json`

---

## Endpoints

### 1. List Inventory

Retrieves medicine batches joined with `Pharmacy`, `Meds`, `Meds_Category`, `Supplier`, and `Stock`, ordered by earliest `expiry_date` ascending and `batch_id` descending.

- **URL:** `GET /api/inventory`

#### Query Parameters

| Parameter | Type | Required | Constraints / Default | Description |
|---|---|---|---|---|
| `pharmacy_id` | `integer` | No | Positive integer | Filter inventory by pharmacy ID |
| `med_id` | `integer` | No | Positive integer | Filter inventory by medicine ID |
| `batch_number` | `string` | No | Min length `1` | Filter by exact batch number |
| `limit` | `integer` | No | `1` to `200`, default `50` | Maximum number of batch records to return |

#### Example Request

```bash
curl "http://localhost:4000/api/inventory?pharmacy_id=1&med_id=1"
```

#### Success Response (`200 OK`)

```json
{
  "total": 1,
  "inventory": [
    {
      "batch_id": 1,
      "pharmacy_id": 1,
      "pharmacy_name": "Central Care Pharmacy",
      "med_id": 1,
      "brand_name": "Napa",
      "generic_name": "Paracetamol",
      "strength": "500 mg",
      "dosage_form": "Tablet",
      "category_name": "Analgesics & Antipyretics",
      "supplier_id": 1,
      "supplier_name": "Beximco Distribution Ltd.",
      "batch_number": "BEX-NAPA-2024-01",
      "manufacturing_date": "2024-01-10",
      "expiry_date": "2026-12-31",
      "purchase_price": 1,
      "selling_price": 1.5,
      "quantity_available": 500,
      "last_updated": "2026-11-27T01:13:05.000Z"
    }
  ]
}
```

---

### 2. Update / Add Medicine Inventory Stock

Adds new stock for a medicine batch (or increments an existing batch matching `(pharmacy_id, med_id, batch_number)`), records a `Purchase` + `Purchase_Item`, and logs the change to `Audit_Log` in a single transaction.

- **URL:** `POST /api/inventory/update`

#### Request Body (`application/json`)

| Field | Type | Required | Validation / Rules | Description |
|---|---|---|---|---|
| `med_id` | `integer` | Conditional | Positive integer | Medicine ID (required if `medicine_name` is omitted) |
| `medicine_name` | `string` | Conditional | Min length `1` | Matches `Meds.brand_name` (prioritized) or `generic_name` case-insensitively |
| `supplier_id` | `integer` | Conditional | Positive integer | Supplier ID (required if `supplier_name` is omitted) |
| `supplier_name` | `string` | Conditional | Min length `1` | Matches `Supplier.company_name` case-insensitively |
| `worker_id` | `integer` | Conditional | Positive integer | `Pharmacy_Worker.worker_id` (required if `pharmacy_id` is omitted; if both are provided, worker must belong to `pharmacy_id`) |
| `pharmacy_id` | `integer` | Conditional | Positive integer | `Pharmacy.pharmacy_id` (required if `worker_id` is omitted; uses the pharmacy's first active worker) |
| `batch_number` | `string` | Yes | `1..100` chars | Manufacturer batch number |
| `quantity` | `integer` | Yes | `> 0` | Quantity added to `Stock.quantity_available` |
| `expiry_date` | `string` | Yes | `YYYY-MM-DD` | Batch expiration date |
| `manufacturing_date` | `string \| null` | No | `YYYY-MM-DD` | Optional manufacturing date |
| `purchase_date` | `string` | No | Valid date/ISO string | Purchase date/time (defaults to current server time) |
| `purchase_price` | `number` | Yes | `>= 0` | Unit purchase price |
| `selling_price` | `number` | No | `>= 0` | Unit selling price (defaults to existing batch `selling_price`, or `purchase_price` for a new batch) |
| `selling_discount` | `number` | No | `>= 0` | Optional selling discount recorded in `Purchase.notes` and `Audit_Log` |
| `invoice_number` | `string \| null` | No | Max `100` chars | Optional supplier invoice number |
| `payment_status` | `string` | No | `"Paid" \| "Pending" \| "Partial"`, default `"Paid"` | Purchase payment status |
| `notes` | `string \| null` | No | String | Additional purchase notes |

#### Transactional Behavior
1. Resolves medicine (`Meds`), supplier (`Supplier`), and worker/pharmacy (`Pharmacy_Worker`, `Pharmacy`).
2. Checks `Med_Batch` for `(pharmacy_id, med_id, batch_number)` using `FOR UPDATE`:
   - If found, updates `supplier_id`, `expiry_date`, `manufacturing_date`, `purchase_price`, and `selling_price`.
   - If not found, inserts a new `Med_Batch` row.
3. Upserts `Stock` (`quantity_available = previous_quantity + quantity`).
4. Inserts `Purchase` (`total_amount = quantity * purchase_price`) and `Purchase_Item`.
5. Inserts an `Audit_Log` entry (`INSERT` for new batch, `UPDATE` for existing batch).

#### Example Request

```bash
curl -X POST "http://localhost:4000/api/inventory/update" \
  -H "Content-Type: application/json" \
  -d '{
    "worker_id": 1,
    "medicine_name": "Napa",
    "quantity": 25,
    "batch_number": "BEX-NAPA-2024-01",
    "supplier_name": "Beximco Distribution Ltd.",
    "expiry_date": "2026-12-31",
    "purchase_date": "2026-11-27",
    "purchase_price": 1.00,
    "selling_price": 1.50,
    "selling_discount": 0.10,
    "payment_status": "Paid"
  }'
```

#### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Existing medicine batch updated and inventory stock incremented.",
  "data": {
    "pharmacy_id": 1,
    "worker_id": 1,
    "med_id": 1,
    "medicine_name": "Napa",
    "generic_name": "Paracetamol",
    "strength": "500 mg",
    "supplier_id": 1,
    "supplier_name": "Beximco Distribution Ltd.",
    "batch_id": 1,
    "batch_number": "BEX-NAPA-2024-01",
    "expiry_date": "2026-12-31",
    "purchase_date": "2026-11-27 00:00:00",
    "purchase_price": 1,
    "selling_price": 1.5,
    "selling_discount": 0.1,
    "previous_quantity": 500,
    "added_quantity": 25,
    "quantity_available": 525,
    "purchase_id": 1,
    "total_amount": 25
  }
}
```

#### Error Responses
- `400 Bad Request` — Invalid payload, invalid `purchase_date`, worker/pharmacy mismatch, or no active worker found for `pharmacy_id`.
- `404 Not Found` — Medicine, supplier, pharmacy, or worker does not exist.
- `500 Internal Server Error` — Unexpected database error (transaction is rolled back).

---

### 3. Adjust Batch Stock or Pricing/Expiry

Directly adjusts stock quantity (`add`, `deduct`, or `set`) and optionally updates `purchase_price`, `selling_price`, or `expiry_date` for a specific batch.

- **URL:** `PATCH /api/inventory/:batchId`

#### Path Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `batchId` | `integer` | Yes | Positive integer `Med_Batch.batch_id` |

#### Request Body (`application/json`)

| Field | Type | Required | Validation / Default | Description |
|---|---|---|---|---|
| `operation` | `string` | No | `"add" \| "deduct" \| "set"`, default `"set"` | Stock adjustment mode |
| `quantity` | `integer` | Yes | `>= 0` | Quantity to add, deduct, or set |
| `purchase_price` | `number` | No | `>= 0` | Updated unit purchase price |
| `selling_price` | `number` | No | `>= 0` | Updated unit selling price |
| `expiry_date` | `string` | No | `YYYY-MM-DD` | Updated batch expiry date |
| `user_id` | `integer` | No | Positive integer | User ID recorded in `Audit_Log` |

#### Example Request

```bash
curl -X PATCH "http://localhost:4000/api/inventory/1" \
  -H "Content-Type: application/json" \
  -d '{
    "operation": "deduct",
    "quantity": 10,
    "user_id": 5
  }'
```

#### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Batch inventory updated successfully.",
  "data": {
    "batch_id": 1,
    "batch_number": "BEX-NAPA-2024-01",
    "med_id": 1,
    "previous_quantity": 525,
    "quantity_available": 515,
    "purchase_price": 1,
    "selling_price": 1.5,
    "expiry_date": "2026-12-31"
  }
}
```

#### Error Responses
- `400 Bad Request` — Invalid `batchId`, invalid body, or insufficient stock when `operation: "deduct"` would make `quantity_available < 0`.
- `404 Not Found` — Batch does not exist.
- `500 Internal Server Error` — Unexpected database error (transaction is rolled back).

---

## Source Files

| Layer | File |
|---|---|
| Routes | `src/routes/inventory.routes.ts`, `src/routes/index.ts` |
| Controller | `src/controllers/inventory.controller.ts` |
| Service | `src/services/inventory.service.ts` |
| Types & Validation | `src/types/inventory.types.ts` |
