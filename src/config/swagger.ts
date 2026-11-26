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
      name: 'Medicines',
      description: 'Universal medicine search powered by an in-memory Trie (Prefix Tree)',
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
  },
  components: {
    schemas: {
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
