import { ENV } from './env';

export const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Pharmacy Management System API',
    version: '1.0.0',
    description:
      'Backend API for the Pharmacy Management System featuring an in-memory Trie (Prefix Tree) universal medicine search engine and offline SQLite-to-MySQL synchronization.',
  },
  servers: [
    {
      url: `http://localhost:${ENV.PORT}`,
      description: 'Local development server',
    },
  ],
  tags: [
    {
      name: 'Auth',
      description: 'Account registration (Pharmacy Owner & User: Staff/Customer) and Sign In',
    },
    {
      name: 'Medicines',
      description: 'Universal medicine search powered by an in-memory Trie (Prefix Tree)',
    },
    {
      name: 'Inventory',
      description: 'Medicine batch stock updates, adjustments, and inventory queries',
    },
    {
      name: 'Suppliers',
      description: 'Supplier directory, creation, verification, and details',
    },
    {
      name: 'Billing',
      description: 'POS bill generation, FEFO stock deduction, invoices, and bill cancellation',
    },
    {
      name: 'Shelves',
      description: 'Shelf location management, medicine shelf assignment, and medicines grouped by shelf',
    },
    {
      name: 'Staff',
      description: 'Pharmacy staff directory and daily Attend / Absent attendance tracking',
    },
    {
      name: 'Reports',
      description: 'Monthly Sales, Expire Products, Stock, and Demanding Medicine analytics reports',
    },
    {
      name: 'Pharmacies',
      description: 'Search pharmacy shop names and find nearby pharmacies by GPS coordinates or location match',
    },
    {
      name: 'Sync',
      description: 'Offline mobile SQLite to MySQL delta synchronization',
    },
    {
      name: 'System',
      description: 'Health check, database inspection, and API status',
    },
  ],
  paths: {
    '/': {
      get: {
        tags: ['System'],
        summary: 'API status and sitemap',
        description: 'Returns application status, MySQL connectivity details, Trie index statistics, and available endpoints.',
        responses: {
          '200': {
            description: 'API status overview',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                },
              },
            },
          },
        },
      },
    },
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        description: 'Checks MySQL database connectivity and reports in-memory Trie statistics.',
        responses: {
          '200': {
            description: 'Health check status',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'healthy' },
                    database: { type: 'string', example: 'connected' },
                    databaseError: { type: 'string', nullable: true, example: null },
                    medicineTrie: { $ref: '#/components/schemas/TrieStats' },
                    timestamp: { type: 'integer', example: 1732640000000 },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/tables': {
      get: {
        tags: ['System'],
        summary: 'List database tables',
        description: 'Queries information_schema.TABLES to return all configured tables and approximate row counts.',
        responses: {
          '200': {
            description: 'List of database tables',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    database: { type: 'string', example: 'offline_sync_db' },
                    tables: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          TABLE_NAME: { type: 'string', example: 'Meds' },
                          TABLE_ROWS: { type: 'integer', example: 10 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          '500': {
            description: 'Database query failed',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/medicines/search': {
      get: {
        tags: ['Medicines'],
        summary: 'Universal medicine search (Trie)',
        description:
          'Searches medicines universally across brand_name, generic_name, category_name, strength, dosage_form, and manufacturer using an in-memory Prefix Tree (Trie).',
        parameters: [
          {
            in: 'query',
            name: 'q',
            required: true,
            schema: { type: 'string', minLength: 1 },
            description: 'Search prefix or term (e.g. napa, paracetamol, 500, antibiotic)',
            example: 'napa',
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            description: 'Maximum number of matching medicines to return',
            example: 20,
          },
        ],
        responses: {
          '200': {
            description: 'Matching medicines ranked by relevance score',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UniversalSearchResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid query parameters',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/search': {
      get: {
        tags: ['Medicines'],
        summary: 'Universal medicine search alias',
        description: 'Alias for GET /api/medicines/search.',
        parameters: [
          {
            in: 'query',
            name: 'q',
            required: true,
            schema: { type: 'string', minLength: 1 },
            description: 'Search prefix or term',
            example: 'parac',
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            description: 'Maximum number of matching medicines to return',
            example: 20,
          },
        ],
        responses: {
          '200': {
            description: 'Matching medicines ranked by relevance score',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UniversalSearchResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid query parameters',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/medicines/search/reload': {
      post: {
        tags: ['Medicines'],
        summary: 'Reload Trie index from database',
        description: 'Re-fetches all medicines from MySQL (Meds JOIN Meds_Category) and rebuilds the in-memory Trie index.',
        responses: {
          '200': {
            description: 'Trie index reloaded successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: {
                      type: 'string',
                      example: 'Trie index reloaded successfully directly from database.',
                    },
                    stats: {
                      type: 'object',
                      properties: {
                        totalMedicines: { type: 'integer', example: 10 },
                        durationMs: { type: 'integer', example: 18 },
                      },
                    },
                  },
                },
              },
            },
          },
          '500': {
            description: 'Failed to reload search index from database',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/sync/push': {
      post: {
        tags: ['Sync'],
        summary: 'Push offline sync changes',
        description: 'Receives offline changes from mobile SQLite clients and upserts them transactionally into MySQL.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['changes'],
                properties: {
                  changes: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/SyncItem' },
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Changes synced successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    syncedCount: { type: 'integer', example: 1 },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Validation error in request body',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '500': {
            description: 'Database sync push failed',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/sync/pull': {
      get: {
        tags: ['Sync'],
        summary: 'Pull delta sync changes',
        description: 'Fetches records modified after the provided cursor timestamp with pagination support.',
        parameters: [
          {
            in: 'query',
            name: 'since',
            required: false,
            schema: { type: 'integer', minimum: 0, default: 0 },
            description: 'Epoch timestamp cursor in milliseconds',
            example: 0,
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 1000, default: 500 },
            description: 'Maximum number of delta items to return',
            example: 500,
          },
        ],
        responses: {
          '200': {
            description: 'Delta sync changes',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    changes: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/SyncItem' },
                    },
                    serverTimestamp: { type: 'integer', example: 1732640000000 },
                    hasMore: { type: 'boolean', example: false },
                    nextCursor: { type: 'integer', example: 1732640000000 },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Invalid query parameters',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '500': {
            description: 'Failed to fetch delta changes',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/inventory': {
      get: {
        tags: ['Inventory'],
        summary: 'List medicine inventory & batch stock',
        description:
          'Returns batches joined with medicine, category, supplier, pharmacy, and stock quantity.',
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Filter by pharmacy ID',
          },
          {
            in: 'query',
            name: 'med_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Filter by medicine ID',
          },
          {
            in: 'query',
            name: 'batch_number',
            required: false,
            schema: { type: 'string' },
            description: 'Filter by exact batch number',
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
          },
        ],
        responses: {
          '200': {
            description: 'Inventory list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer', example: 11 },
                    inventory: {
                      type: 'array',
                      items: { type: 'object' },
                    },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Invalid query parameters',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/inventory/update': {
      post: {
        tags: ['Inventory'],
        summary: 'Update medicine inventory stock (Add / Restock batch)',
        description:
          'Transactionally upserts Med_Batch, increments Stock.quantity_available, records Purchase + Purchase_Item, and logs to Audit_Log.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/InventoryUpdateRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Inventory stock updated successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { type: 'object' },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Validation error or worker/pharmacy mismatch',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '404': {
            description: 'Medicine, supplier, pharmacy, or worker not found',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/inventory/{batchId}': {
      patch: {
        tags: ['Inventory'],
        summary: 'Adjust stock quantity or batch pricing/expiry',
        description:
          'Adjusts Stock.quantity_available (add, deduct, or set) and optionally updates Med_Batch prices or expiry_date inside a transaction.',
        parameters: [
          {
            in: 'path',
            name: 'batchId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            description: 'Med_Batch.batch_id',
            example: 1,
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/BatchStockAdjustRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Batch inventory adjusted successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string' },
                    data: { type: 'object' },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Validation error or insufficient stock',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '404': {
            description: 'Batch not found',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a Pharmacy Owner or User (Staff / Customer) account',
        description:
          'Unified registration endpoint. Set account_type="pharmacy_owner" to register a Pharmacy + Owner account, or account_type="user" with designation="Staff" (requires store_id) or "Customer".',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                oneOf: [
                  { $ref: '#/components/schemas/RegisterOwnerRequest' },
                  { $ref: '#/components/schemas/RegisterUserRequest' },
                ],
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Account registered successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '400': {
            description: 'Validation error',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '404': {
            description: 'Store / Pharmacy not found for Staff registration',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '409': {
            description: 'Phone, email, or license number already registered',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/register/owner': {
      post: {
        tags: ['Auth'],
        summary: 'Register Pharmacy & Owner account',
        description: 'Creates User, Pharmacy (linked via user_id), and Pharmacy_Worker (designation = Owner).',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RegisterOwnerRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Pharmacy & Owner registered successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '400': { description: 'Validation error' },
          '409': { description: 'Duplicate phone, email, or license number' },
        },
      },
    },
    '/api/auth/register/user': {
      post: {
        tags: ['Auth'],
        summary: 'Register User account (Staff or Customer)',
        description:
          'Creates User plus either Pharmacy_Worker (for Staff, requiring store_id) or Customer profile.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RegisterUserRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'User registered successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '400': { description: 'Validation error' },
          '404': { description: 'Store ID not found' },
          '409': { description: 'Duplicate phone or email' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with mobile phone or email and password',
        description: 'Authenticates user credentials and returns a JWT Bearer token with full role and store details.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Signed in successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '401': {
            description: 'Invalid credentials',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
              },
            },
          },
          '403': { description: 'Account inactive or suspended' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Current user profile' },
          '401': { description: 'Missing or invalid JWT token' },
        },
      },
    },
    '/api/suppliers': {
      get: {
        tags: ['Suppliers'],
        summary: 'Get supplier list for a pharmacy',
        description:
          'Returns suppliers belonging strictly to the requesting pharmacy (resolved from Bearer JWT token or pharmacy_id query param).',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
            example: 1,
          },
          {
            in: 'query',
            name: 'search',
            required: false,
            schema: { type: 'string' },
            description: 'Search by supplier name, company name, or drug licence',
          },
          {
            in: 'query',
            name: 'is_verified',
            required: false,
            schema: { type: 'string', enum: ['true', 'false'] },
            description: 'Filter by verification status',
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
          },
        ],
        responses: {
          '200': {
            description: 'Supplier list retrieved successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    pharmacy_id: { type: 'integer', example: 1 },
                    total: { type: 'integer', example: 2 },
                    suppliers: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/SupplierRecord' },
                    },
                  },
                },
              },
            },
          },
          '400': { description: 'Missing pharmacy_id or invalid query parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
      post: {
        tags: ['Suppliers'],
        summary: 'Add new supplier for a pharmacy',
        description:
          'Inserts directly into the standalone Supplier table scoped to pharmacy_id (resolved from Bearer JWT token or request body). Does not touch User or store a password.',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateSupplierRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Supplier added successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Supplier added successfully.' },
                    supplier: { $ref: '#/components/schemas/SupplierRecord' },
                  },
                },
              },
            },
          },
          '400': { description: 'Validation error or missing pharmacy_id' },
          '403': { description: 'Forbidden cross-pharmacy creation' },
          '404': { description: 'Pharmacy not found' },
          '409': { description: 'Duplicate drug licence within this pharmacy' },
        },
      },
    },
    '/api/suppliers/{supplierId}': {
      get: {
        tags: ['Suppliers'],
        summary: 'Get supplier details',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'supplierId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
          },
        ],
        responses: {
          '200': {
            description: 'Supplier details retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    supplier: { $ref: '#/components/schemas/SupplierRecord' },
                  },
                },
              },
            },
          },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Supplier not found' },
        },
      },
      patch: {
        tags: ['Suppliers'],
        summary: 'Update supplier details or verification status',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'supplierId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateSupplierRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Supplier updated successfully' },
          '400': { description: 'Validation error' },
          '403': { description: 'Forbidden cross-pharmacy update' },
          '404': { description: 'Supplier not found' },
          '409': { description: 'Duplicate drug licence within this pharmacy' },
        },
      },
    },
    '/api/bills': {
      get: {
        tags: ['Billing'],
        summary: 'List bills for a pharmacy',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
            example: 1,
          },
          {
            in: 'query',
            name: 'bill_status',
            required: false,
            schema: { type: 'string', enum: ['Completed', 'Cancelled'] },
          },
          {
            in: 'query',
            name: 'payment_status',
            required: false,
            schema: { type: 'string', enum: ['Paid', 'Pending', 'Refunded'] },
          },
          {
            in: 'query',
            name: 'from_date',
            required: false,
            schema: { type: 'string', format: 'date' },
          },
          {
            in: 'query',
            name: 'to_date',
            required: false,
            schema: { type: 'string', format: 'date' },
          },
          {
            in: 'query',
            name: 'limit',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
          },
        ],
        responses: {
          '200': { description: 'Bills retrieved successfully' },
          '400': { description: 'Missing pharmacy_id or invalid query parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
      post: {
        tags: ['Billing'],
        summary: 'Generate a new bill and deduct stock (FEFO)',
        description:
          'Creates Bill and Sale_Item rows inside a single transaction and deducts Stock (automatically allocating batches by earliest expiry date when batch_id is omitted).',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/GenerateBillRequest' },
            },
          },
        },
        responses: {
          '201': { description: 'Bill generated successfully' },
          '400': { description: 'Validation error, insufficient stock, or discount exceeds subtotal' },
          '403': { description: 'Forbidden cross-pharmacy operation' },
          '404': { description: 'Medicine, batch, pharmacy, worker, or customer not found' },
          '409': { description: 'Duplicate bill_number within pharmacy' },
        },
      },
    },
    '/api/bills/generate': {
      post: {
        tags: ['Billing'],
        summary: 'Generate a new bill (alias for POST /api/bills)',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/GenerateBillRequest' },
            },
          },
        },
        responses: {
          '201': { description: 'Bill generated successfully' },
          '400': { description: 'Validation error or insufficient stock' },
          '404': { description: 'Resource not found' },
        },
      },
    },
    '/api/bills/{billId}': {
      get: {
        tags: ['Billing'],
        summary: 'Get full bill / invoice details',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'billId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
          },
        ],
        responses: {
          '200': { description: 'Bill invoice and line items' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Bill not found' },
        },
      },
    },
    '/api/bills/{billId}/cancel': {
      patch: {
        tags: ['Billing'],
        summary: 'Cancel a bill and restore sold quantities to Stock',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'billId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
          },
        ],
        responses: {
          '200': { description: 'Bill cancelled and stock restored' },
          '400': { description: 'Bill already cancelled' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Bill not found' },
        },
      },
    },
    '/api/shelves/medicines': {
      get: {
        tags: ['Shelves'],
        summary: 'List all medicines according to shelf location',
        description:
          'Displays all medicines organized by shelf (view="grouped" returns shelves with assigned medicines; view="flat" returns medicines sorted by shelf coordinates).',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
            example: 1,
          },
          {
            in: 'query',
            name: 'shelf_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Filter by a specific shelf ID',
          },
          {
            in: 'query',
            name: 'search',
            required: false,
            schema: { type: 'string' },
            description: 'Search by shelf name/number or medicine brand/generic name',
          },
          {
            in: 'query',
            name: 'view',
            required: false,
            schema: { type: 'string', enum: ['grouped', 'flat'], default: 'grouped' },
          },
          {
            in: 'query',
            name: 'include_unassigned',
            required: false,
            schema: { type: 'string', enum: ['true', 'false'], default: 'false' },
            description: 'Include unassigned_medicines list in grouped view',
          },
        ],
        responses: {
          '200': { description: 'Medicines organized by shelf retrieved successfully' },
          '400': { description: 'Missing pharmacy_id or invalid query parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/shelves': {
      get: {
        tags: ['Shelves'],
        summary: 'List shelves and their medicines (alias for GET /api/shelves/medicines)',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'view',
            required: false,
            schema: { type: 'string', enum: ['grouped', 'flat'], default: 'grouped' },
          },
        ],
        responses: {
          '200': { description: 'Shelves retrieved successfully' },
        },
      },
      post: {
        tags: ['Shelves'],
        summary: 'Create or update shelf location and assign medicines',
        description:
          'Upserts Shelf_Location (by shelf_id or row_number + column_number + shelf_number) and assigns particular medicine(s) to that shelf.',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SaveShelfLocationRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Shelf location saved and medicines assigned' },
          '400': { description: 'Validation error or shelf capacity exceeded' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Pharmacy, shelf, category, or medicine not found' },
        },
      },
    },
    '/api/shelves/update': {
      post: {
        tags: ['Shelves'],
        summary: 'Update shelf location and assign medicines (alias for POST /api/shelves)',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SaveShelfLocationRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Shelf location updated and medicines assigned' },
          '400': { description: 'Validation error or shelf capacity exceeded' },
          '404': { description: 'Resource not found' },
        },
      },
    },
    '/api/shelves/{shelfId}': {
      get: {
        tags: ['Shelves'],
        summary: 'Get a shelf and its assigned medicines',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'shelfId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
          },
        ],
        responses: {
          '200': { description: 'Shelf details retrieved' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Shelf not found' },
        },
      },
      patch: {
        tags: ['Shelves'],
        summary: 'Partially update a shelf location by ID',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'shelfId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SaveShelfLocationRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Shelf updated successfully' },
          '400': { description: 'Validation error or capacity exceeded' },
          '404': { description: 'Shelf not found' },
          '409': { description: 'Shelf position conflict' },
        },
      },
    },
    '/api/shelves/{shelfId}/assign': {
      put: {
        tags: ['Shelves'],
        summary: 'Assign particular medicine(s) to a specific shelf',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'shelfId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AssignMedicinesRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Medicines assigned to shelf' },
          '400': { description: 'Validation error or capacity exceeded' },
          '404': { description: 'Shelf or medicine not found' },
        },
      },
    },
    '/api/shelves/{shelfId}/medicines/{medId}': {
      delete: {
        tags: ['Shelves'],
        summary: 'Remove a medicine assignment from a shelf',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'shelfId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'path',
            name: 'medId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 1,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
          },
        ],
        responses: {
          '200': { description: 'Medicine unassigned from shelf' },
          '404': { description: 'Shelf or assignment not found' },
        },
      },
    },
    '/api/staff': {
      get: {
        tags: ['Staff'],
        summary: 'List all staff of a particular pharmacy with attendance status',
        description:
          'Returns all staff members of the requested pharmacy along with attendance_status for the chosen date and monthly_attendance_percentage.',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
            description: 'Pharmacy ID (required if Bearer JWT token is not sent)',
            example: 1,
          },
          {
            in: 'query',
            name: 'date',
            required: false,
            schema: { type: 'string' },
            description: 'Date in YYYY-MM-DD or MM/DD/YYYY (defaults to today)',
            example: '2026-11-29',
          },
          {
            in: 'query',
            name: 'month',
            required: false,
            schema: { type: 'string' },
            description: 'Month in YYYY-MM (defaults to month of date)',
            example: '2026-11',
          },
          {
            in: 'query',
            name: 'include_owner',
            required: false,
            schema: { type: 'string', enum: ['true', 'false'], default: 'false' },
          },
          {
            in: 'query',
            name: 'search',
            required: false,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': { description: 'Staff list and attendance summary retrieved' },
          '400': { description: 'Missing pharmacy_id or invalid query parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/staff/{workerId}': {
      get: {
        tags: ['Staff'],
        summary: 'Get staff member details and monthly attendance history',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'workerId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 2,
          },
          {
            in: 'query',
            name: 'pharmacy_id',
            required: false,
            schema: { type: 'integer', minimum: 1 },
          },
          {
            in: 'query',
            name: 'month',
            required: false,
            schema: { type: 'string' },
            example: '2026-11',
          },
        ],
        responses: {
          '200': { description: 'Staff details retrieved' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Staff member not found' },
        },
      },
    },
    '/api/staff/attendance': {
      post: {
        tags: ['Staff'],
        summary: 'Mark staff attendance (Attend or Absent)',
        security: [{ bearerAuth: [] }, {}],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/MarkAttendanceRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Attendance recorded successfully' },
          '400': { description: 'Validation error' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Staff member not found' },
        },
      },
    },
    '/api/staff/{workerId}/attend': {
      post: {
        tags: ['Staff'],
        summary: 'Mark staff member as Attend (one-click Attend button)',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'workerId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 2,
          },
        ],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ButtonAttendanceRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Staff marked as Attend' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Staff member not found' },
        },
      },
    },
    '/api/staff/{workerId}/absent': {
      post: {
        tags: ['Staff'],
        summary: 'Mark staff member as Absent (one-click Absent button)',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          {
            in: 'path',
            name: 'workerId',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            example: 4,
          },
        ],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ButtonAttendanceRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Staff marked as Absent' },
          '403': { description: 'Forbidden cross-pharmacy access' },
          '404': { description: 'Staff member not found' },
        },
      },
    },
    '/api/reports/sales': {
      get: {
        tags: ['Reports'],
        summary: 'Monthly Sales Report',
        description:
          'Returns total sales, total invoices, avg bill value, total discount, payment method breakdown, and invoice list for a date range or preset.',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          { in: 'query', name: 'pharmacy_id', required: false, schema: { type: 'integer', minimum: 1 }, example: 1 },
          { in: 'query', name: 'start_date', required: false, schema: { type: 'string', format: 'date' }, example: '2026-11-01' },
          { in: 'query', name: 'end_date', required: false, schema: { type: 'string', format: 'date' }, example: '2026-11-29' },
          { in: 'query', name: 'preset', required: false, schema: { type: 'string', enum: ['this_month', 'last_month', 'last_90_days', 'all_time'] } },
        ],
        responses: {
          '200': { description: 'Sales report generated successfully' },
          '400': { description: 'Invalid parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/reports/expiring': {
      get: {
        tags: ['Reports'],
        summary: 'Expire Products Report',
        description:
          'Returns already expired count, expiring within 30 days count, at-risk stock cost, and expiring batches with days_left and status_label.',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          { in: 'query', name: 'pharmacy_id', required: false, schema: { type: 'integer', minimum: 1 }, example: 1 },
          { in: 'query', name: 'start_date', required: false, schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'end_date', required: false, schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'preset', required: false, schema: { type: 'string', enum: ['next_90_days', 'this_month', 'last_month', 'all_batches'] } },
          { in: 'query', name: 'include_zero_stock', required: false, schema: { type: 'string', enum: ['true', 'false'], default: 'false' } },
        ],
        responses: {
          '200': { description: 'Expire products report generated successfully' },
          '400': { description: 'Invalid parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/reports/stock': {
      get: {
        tags: ['Reports'],
        summary: 'Stock Report',
        description:
          'Returns total retail value, total units, total SKUs, low stock count, out of stock count, and batch-level stock breakdown.',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          { in: 'query', name: 'pharmacy_id', required: false, schema: { type: 'integer', minimum: 1 }, example: 1 },
          { in: 'query', name: 'start_date', required: false, schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'end_date', required: false, schema: { type: 'string', format: 'date' } },
          { in: 'query', name: 'preset', required: false, schema: { type: 'string', enum: ['this_month', 'last_month', 'last_90_days', 'all_time'] } },
          { in: 'query', name: 'low_stock_threshold', required: false, schema: { type: 'integer', minimum: 0, default: 5 } },
        ],
        responses: {
          '200': { description: 'Stock report generated successfully' },
          '400': { description: 'Invalid parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/reports/demanding-medicines': {
      get: {
        tags: ['Reports'],
        summary: 'Demanding Medicine Report',
        description:
          'Compares current period vs previous period medicine unit sales, revenue, stock left, and trend_badge (New Demand, Rising, Declining, Steady).',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          { in: 'query', name: 'pharmacy_id', required: false, schema: { type: 'integer', minimum: 1 }, example: 1 },
          { in: 'query', name: 'start_date', required: false, schema: { type: 'string', format: 'date' }, example: '2026-11-01' },
          { in: 'query', name: 'end_date', required: false, schema: { type: 'string', format: 'date' }, example: '2026-11-29' },
          { in: 'query', name: 'preset', required: false, schema: { type: 'string', enum: ['this_month', 'last_month', 'last_90_days', 'all_time'] } },
          { in: 'query', name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'Demanding medicine report generated successfully' },
          '400': { description: 'Invalid parameters' },
          '403': { description: 'Forbidden cross-pharmacy access' },
        },
      },
    },
    '/api/pharmacies/search': {
      get: {
        tags: ['Pharmacies'],
        summary: 'Search pharmacies by shop name',
        description:
          'Searches registered pharmacy shops by name (exact and prefix matches ranked first), with optional distance calculation when user coordinates are provided.',
        parameters: [
          { in: 'query', name: 'q', required: true, schema: { type: 'string' }, example: 'Central', description: 'Shop/pharmacy name query (aliases: name, shop_name, pharmacy_name)' },
          { in: 'query', name: 'latitude', required: false, schema: { type: 'number', minimum: -90, maximum: 90 }, example: 23.7465 },
          { in: 'query', name: 'longitude', required: false, schema: { type: 'number', minimum: -180, maximum: 180 }, example: 90.376 },
          { in: 'query', name: 'status', required: false, schema: { type: 'string', enum: ['Active', 'Inactive', 'All'], default: 'Active' } },
          { in: 'query', name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'Matching pharmacies returned' },
          '400': { description: 'Missing or invalid search parameters' },
        },
      },
    },
    '/api/pharmacies/nearby': {
      get: {
        tags: ['Pharmacies'],
        summary: 'Get nearby pharmacies by GPS coordinates or location match',
        description:
          'Matches user GPS coordinates (latitude/longitude or lat/lng) against pharmacy coordinates using the Haversine distance formula within radius_km, or matches user address/location text (or signed-in Customer default_address) against pharmacy addresses.',
        security: [{ bearerAuth: [] }, {}],
        parameters: [
          { in: 'query', name: 'latitude', required: false, schema: { type: 'number', minimum: -90, maximum: 90 }, example: 23.7465, description: 'User latitude (alias: lat)' },
          { in: 'query', name: 'longitude', required: false, schema: { type: 'number', minimum: -180, maximum: 180 }, example: 90.376, description: 'User longitude (alias: lng, lon)' },
          { in: 'query', name: 'radius_km', required: false, schema: { type: 'number', minimum: 0.1, maximum: 500, default: 10 }, example: 5 },
          { in: 'query', name: 'location', required: false, schema: { type: 'string' }, example: 'Dhanmondi, Dhaka', description: 'User address/area text when GPS coordinates are omitted (aliases: address, user_location, area, city)' },
          { in: 'query', name: 'status', required: false, schema: { type: 'string', enum: ['Active', 'Inactive', 'All'], default: 'Active' } },
          { in: 'query', name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          '200': { description: 'Nearby pharmacies ordered by distance_km or location match score' },
          '400': { description: 'Missing or invalid user location parameters' },
        },
      },
    },
    '/api/pharmacies': {
      get: {
        tags: ['Pharmacies'],
        summary: 'List pharmacies',
        parameters: [
          { in: 'query', name: 'q', required: false, schema: { type: 'string' }, description: 'Optional shop name filter' },
          { in: 'query', name: 'status', required: false, schema: { type: 'string', enum: ['Active', 'Inactive', 'All'], default: 'Active' } },
          { in: 'query', name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
        ],
        responses: {
          '200': { description: 'Pharmacy directory retrieved successfully' },
        },
      },
    },
    '/api/pharmacies/{pharmacyId}': {
      get: {
        tags: ['Pharmacies'],
        summary: 'Get pharmacy shop details',
        parameters: [
          { in: 'path', name: 'pharmacyId', required: true, schema: { type: 'integer', minimum: 1 }, example: 1 },
        ],
        responses: {
          '200': { description: 'Pharmacy details returned' },
          '400': { description: 'Invalid pharmacyId' },
          '404': { description: 'Pharmacy not found' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      MarkAttendanceRequest: {
        type: 'object',
        required: ['worker_id', 'status'],
        properties: {
          pharmacy_id: { type: 'integer', example: 1, description: 'Optional when using Bearer JWT token' },
          worker_id: { type: 'integer', example: 2 },
          status: { type: 'string', enum: ['Attend', 'Absent'], example: 'Attend' },
          date: { type: 'string', example: '2026-11-29', description: 'YYYY-MM-DD or MM/DD/YYYY' },
          notes: { type: 'string', nullable: true, example: 'On time' },
        },
      },
      ButtonAttendanceRequest: {
        type: 'object',
        properties: {
          pharmacy_id: { type: 'integer', example: 1, description: 'Optional when using Bearer JWT token' },
          date: { type: 'string', example: '2026-11-29', description: 'YYYY-MM-DD or MM/DD/YYYY' },
          notes: { type: 'string', nullable: true },
        },
      },
      SaveShelfLocationRequest: {
        type: 'object',
        required: ['name', 'row_number', 'column_number', 'shelf_number'],
        properties: {
          pharmacy_id: { type: 'integer', example: 1, description: 'Optional when using Bearer JWT token' },
          shelf_id: { type: 'integer', example: 1, description: 'Optional ID to update a specific shelf' },
          name: { type: 'string', example: 'Pain & Fever Rack', description: 'Shelf name (or shelf_name)' },
          row_number: { type: 'string', example: '4' },
          column_number: { type: 'string', example: '3' },
          shelf_number: { type: 'string', example: 'S2' },
          category: { type: 'string', nullable: true, example: 'Analgesics & Antipyretics' },
          capacity: { type: 'integer', nullable: true, example: 50 },
          medicines: {
            type: 'array',
            items: { oneOf: [{ type: 'string' }, { type: 'integer' }, { type: 'object' }] },
            example: ['Napa', 'Napa Extra'],
            description: 'Array of medicine names or med_ids to assign',
          },
          replace_medicines: {
            type: 'boolean',
            default: false,
            description: 'If true, replaces existing medicines on this shelf with the provided list',
          },
        },
      },
      AssignMedicinesRequest: {
        type: 'object',
        properties: {
          pharmacy_id: { type: 'integer', example: 1 },
          medicines: {
            type: 'array',
            items: { oneOf: [{ type: 'string' }, { type: 'integer' }, { type: 'object' }] },
            example: ['Napa', 'Ace'],
          },
          replace_medicines: { type: 'boolean', default: false },
        },
      },
      BillLineItemRequest: {
        type: 'object',
        required: ['quantity'],
        properties: {
          batch_id: { type: 'integer', example: 1, description: 'Optional specific batch ID' },
          med_id: { type: 'integer', example: 1, description: 'Optional medicine ID (uses FEFO stock)' },
          medicine_name: {
            type: 'string',
            example: 'Napa',
            description: 'Medicine brand or generic name (uses FEFO stock)',
          },
          quantity: { type: 'integer', minimum: 1, example: 4 },
          unit_selling_price: {
            type: 'number',
            minimum: 0,
            description: 'Optional unit price override (defaults to Med_Batch.selling_price)',
          },
        },
      },
      GenerateBillRequest: {
        type: 'object',
        required: ['items'],
        properties: {
          pharmacy_id: {
            type: 'integer',
            example: 1,
            description: 'Optional when using Bearer JWT token',
          },
          worker_id: { type: 'integer', example: 1 },
          customer_id: { type: 'integer', nullable: true, example: null },
          customer_phone: { type: 'string', example: '01700000000' },
          bill_number: { type: 'string', example: 'BILL-2026-0001' },
          discount: { type: 'number', minimum: 0, default: 0, example: 0 },
          payment_method: { type: 'string', default: 'Cash', example: 'Cash' },
          payment_status: { type: 'string', enum: ['Paid', 'Pending', 'Refunded'], default: 'Paid' },
          bill_status: { type: 'string', enum: ['Completed', 'Cancelled'], default: 'Completed' },
          items: {
            type: 'array',
            minItems: 1,
            items: { $ref: '#/components/schemas/BillLineItemRequest' },
            example: [
              { medicine_name: 'Napa', quantity: 4 },
              { medicine_name: 'Napa Extra', quantity: 4 },
            ],
          },
        },
      },
      SupplierRecord: {
        type: 'object',
        properties: {
          supplier_id: { type: 'integer', example: 1 },
          pharmacy_id: { type: 'integer', example: 1 },
          supplier_name: { type: 'string', example: 'Syeed' },
          company_name: { type: 'string', example: 'Square' },
          phone: { type: 'string', nullable: true, example: '01811000001' },
          email: { type: 'string', nullable: true, example: 'supply@squarepharma.com' },
          business_address: { type: 'string', example: '48 Mohakhali C/A, Dhaka' },
          trade_license: { type: 'string', nullable: true, example: 'TL-SUP-1001' },
          percentage: { type: 'number', example: 20 },
          is_verified: { type: 'boolean', example: true },
        },
      },
      CreateSupplierRequest: {
        type: 'object',
        required: ['name', 'company_name', 'physical_location'],
        properties: {
          pharmacy_id: {
            type: 'integer',
            example: 1,
            description: 'Optional when using Bearer JWT token; required otherwise',
          },
          name: { type: 'string', example: 'Syeed', description: 'Supplier contact name (or supplier_name)' },
          company_name: { type: 'string', example: 'Square' },
          drug_licence: {
            type: 'string',
            nullable: true,
            example: 'DL-SUP-2026',
            description: 'Drug licence / trade license (or trade_license)',
          },
          physical_location: {
            type: 'string',
            example: '48 Mohakhali C/A, Dhaka',
            description: 'Physical address (or business_address)',
          },
          percentage: { type: 'number', minimum: 0, maximum: 100, example: 20 },
          is_verified: { type: 'boolean', default: false, example: false },
          phone: { type: 'string', nullable: true, example: '01811000099' },
          email: { type: 'string', format: 'email', nullable: true, example: 'syeed@square.com' },
        },
      },
      UpdateSupplierRequest: {
        type: 'object',
        properties: {
          pharmacy_id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Syeed' },
          company_name: { type: 'string', example: 'Square' },
          drug_licence: { type: 'string', nullable: true, example: 'DL-SUP-2026' },
          physical_location: { type: 'string', example: '48 Mohakhali C/A, Dhaka' },
          percentage: { type: 'number', minimum: 0, maximum: 100, example: 21 },
          is_verified: { type: 'boolean', example: true },
          phone: { type: 'string', nullable: true, example: '01811000099' },
          email: { type: 'string', format: 'email', nullable: true },
        },
      },
      RegisterOwnerRequest: {
        type: 'object',
        required: ['pharmacy_name', 'address', 'full_name', 'phone', 'password'],
        properties: {
          account_type: { type: 'string', enum: ['pharmacy_owner'], default: 'pharmacy_owner' },
          pharmacy_name: { type: 'string', example: 'Sunrise Pharmacy' },
          license_number: { type: 'string', nullable: true, example: 'DL-2026-8899' },
          address: { type: 'string', example: '24 Dhanmondi, Dhaka' },
          full_name: { type: 'string', example: 'Rafiq Ahmed' },
          phone: { type: 'string', example: '01700000011' },
          email: { type: 'string', format: 'email', nullable: true, example: 'rafiq@pharmacy.com' },
          password: { type: 'string', minLength: 6, example: 'secret123' },
          confirm_password: { type: 'string', minLength: 6, example: 'secret123' },
        },
      },
      RegisterUserRequest: {
        type: 'object',
        required: ['full_name', 'phone', 'password', 'designation'],
        properties: {
          account_type: { type: 'string', enum: ['user'], default: 'user' },
          full_name: { type: 'string', example: 'Kamrul Hasan' },
          phone: { type: 'string', example: '01700000022' },
          email: { type: 'string', format: 'email', nullable: true, example: 'kamrul@pharmacy.com' },
          password: { type: 'string', minLength: 6, example: 'secret123' },
          confirm_password: { type: 'string', minLength: 6, example: 'secret123' },
          designation: { type: 'string', enum: ['Staff', 'Customer'], example: 'Staff' },
          store_id: {
            type: 'integer',
            example: 1,
            description: 'Required when designation is Staff (Pharmacy.pharmacy_id)',
          },
          date_of_birth: { type: 'string', format: 'date', nullable: true },
          default_address: { type: 'string', nullable: true },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['identifier', 'password'],
        properties: {
          identifier: {
            type: 'string',
            example: '01700000011',
            description: 'Registered mobile phone number or email address',
          },
          password: { type: 'string', example: 'secret123' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          token: { type: 'string' },
          role: { type: 'string', enum: ['pharmacy_owner', 'staff', 'customer', 'user'] },
          user: { type: 'object' },
          pharmacy: { type: 'object', nullable: true },
          worker: { type: 'object', nullable: true },
          customer: { type: 'object', nullable: true },
        },
      },
      InventoryUpdateRequest: {
        type: 'object',
        required: ['batch_number', 'quantity', 'expiry_date', 'purchase_price'],
        properties: {
          pharmacy_id: { type: 'integer', example: 1 },
          worker_id: { type: 'integer', example: 1 },
          med_id: { type: 'integer', example: 1, description: 'Provide med_id or medicine_name' },
          medicine_name: { type: 'string', example: 'Napa', description: 'Provide medicine_name or med_id' },
          supplier_id: { type: 'integer', example: 1, description: 'Provide supplier_id or supplier_name' },
          supplier_name: {
            type: 'string',
            example: 'Beximco Distribution Ltd.',
            description: 'Provide supplier_name or supplier_id',
          },
          batch_number: { type: 'string', example: 'BEX-NAPA-2024-01' },
          quantity: { type: 'integer', minimum: 1, example: 50 },
          expiry_date: { type: 'string', format: 'date', example: '2026-12-31' },
          manufacturing_date: { type: 'string', format: 'date', nullable: true, example: '2024-01-10' },
          purchase_date: { type: 'string', format: 'date-time', example: '2026-11-27' },
          purchase_price: { type: 'number', minimum: 0, example: 1.0 },
          selling_price: { type: 'number', minimum: 0, example: 1.5 },
          selling_discount: { type: 'number', minimum: 0, example: 0 },
          invoice_number: { type: 'string', nullable: true, example: 'INV-2026-001' },
          payment_status: { type: 'string', enum: ['Paid', 'Pending', 'Partial'], default: 'Paid' },
          notes: { type: 'string', nullable: true, example: 'Restocked by staff' },
        },
      },
      BatchStockAdjustRequest: {
        type: 'object',
        required: ['quantity'],
        properties: {
          operation: { type: 'string', enum: ['add', 'deduct', 'set'], default: 'set' },
          quantity: { type: 'integer', minimum: 0, example: 100 },
          purchase_price: { type: 'number', minimum: 0, example: 1.0 },
          selling_price: { type: 'number', minimum: 0, example: 1.5 },
          expiry_date: { type: 'string', format: 'date', example: '2026-12-31' },
          user_id: { type: 'integer', example: 5 },
        },
      },
      MedicineSearchResult: {
        type: 'object',
        properties: {
          med_id: { type: 'integer', example: 1 },
          brand_name: { type: 'string', example: 'Napa' },
          generic_name: { type: 'string', example: 'Paracetamol' },
          strength: { type: 'string', example: '500 mg' },
          dosage_form: { type: 'string', example: 'Tablet' },
          category_id: { type: 'integer', example: 1 },
          category_name: { type: 'string', example: 'Analgesics & Antipyretics' },
          manufacturer: { type: 'string', nullable: true, example: 'Beximco Pharmaceuticals' },
          barcode: { type: 'string', nullable: true, example: '8941001' },
          units_per_pack: { type: 'integer', nullable: true, example: 10 },
          unit_type: { type: 'string', example: 'Box' },
          matched_on: {
            type: 'array',
            items: { type: 'string' },
            example: ['brand_name'],
          },
          score: { type: 'number', example: 100 },
        },
      },
      UniversalSearchResponse: {
        type: 'object',
        properties: {
          query: { type: 'string', example: 'napa' },
          total: { type: 'integer', example: 2 },
          execution_time_ms: { type: 'number', example: 0.045 },
          medicines: {
            type: 'array',
            items: { $ref: '#/components/schemas/MedicineSearchResult' },
          },
        },
      },
      TrieStats: {
        type: 'object',
        properties: {
          total_medicines: { type: 'integer', example: 10 },
          total_indexed_terms: { type: 'integer', example: 154 },
          total_trie_nodes: { type: 'integer', example: 539 },
          last_loaded_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      SyncItem: {
        type: 'object',
        required: ['id', 'title', 'updatedAt'],
        properties: {
          id: { type: 'string', format: 'uuid', example: '550e8400-e29b-41d4-a716-446655440000' },
          title: { type: 'string', example: 'Restock Napa 500mg' },
          notes: { type: 'string', nullable: true, example: 'Check batch expiry' },
          updatedAt: { type: 'integer', example: 1732640000000 },
          deletedAt: { type: 'integer', nullable: true, example: null },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          details: {},
        },
      },
    },
  },
};
