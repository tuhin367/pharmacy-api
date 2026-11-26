import express, { Application } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import apiRouter from './routes';
import { systemController } from './controllers/system.controller';
import { swaggerDocument } from './config/swagger';

const app: Application = express();

// Global Middlewares
app.use(cors());
app.use(express.json());

// Swagger UI & OpenAPI Specification
app.get('/api-docs.json', (_req, res) => {
  res.json(swaggerDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, { explorer: true }));

// API Routes
app.use('/api', apiRouter);

// Root Welcome & Sitemap Page
app.get('/', systemController.getRootStatus.bind(systemController));

export default app;
