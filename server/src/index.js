import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import locationsRouter from './routes/locations.js';
import categoriesRouter from './routes/categories.js';
import listingsRouter from './routes/listings.js';
import favoritesRouter from './routes/favorites.js';
import reportsRouter from './routes/reports.js';
import eventsRouter from './routes/events.js';
import recommendationsRouter from './routes/recommendations.js';
import aiRouter from './routes/ai.js';

const app = express();
const port = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        return callback(null, true);
      }
      const err = new Error('Not allowed by CORS');
      err.status = 403;
      return callback(err);
    },
  })
);
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/locations', locationsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/listings', listingsRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/recommendations', recommendationsRouter);
app.use('/api/ai', aiRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
  });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
