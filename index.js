const path = require('path');
const express = require('express');
const dotenv = require('dotenv');

dotenv.config();

const crossref = require('./lib/crossref');
const db = require('./lib/db');

const app = express();
const publicDir = path.join(__dirname, 'public');

app.use(express.json({ limit: '20kb' }));
app.use(express.static(publicDir));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.get('/api/paper', asyncRoute(async (req, res) => {

  const doi = crossref.normalizeDoi(req.query.doi);
  if (!doi) return res.status(400).json({ error: 'Enter a valid DOI, for example 10.1177/1758835920922055.' });
  const paper = await crossref.getWork(doi);
  let referenceCheck = { checked: 0, flagged: [], error: null };
  try {
    referenceCheck = { ...(await crossref.findRetractedReferences(paper.references)), error: null };
  } catch (error) {
    referenceCheck.error = 'Cited works could not be checked right now.';
  }
  const { references, ...rest } = paper;
  res.json({ ...rest, referenceCheck });
}));

app.get('/api/search', asyncRoute(async (req, res) => {

  const query = String(req.query.q || '').trim();
  if (query.length < 3) return res.status(400).json({ error: 'Enter at least 3 characters to search.' });
  res.json({ results: await crossref.searchByTitle(query.slice(0, 300)) });
}));

app.get('/api/trends', asyncRoute(async (req, res) => {

  res.set('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=3600');
  res.json(await crossref.getRetractionTrends());
}));

app.get('/api/lookups', asyncRoute(async (req, res) => {

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
  res.json({ lookups: await db.listLookups(limit) });
}));

app.post('/api/lookups', asyncRoute(async (req, res) => {

  const { errors, row } = db.validateLookup(req.body);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });
  res.status(201).json({ lookup: await db.addLookup(row) });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API endpoint.' }));

app.get(['/', '/check', '/about', '/help'], (req, res) => {

  const page = req.path === '/' ? 'index' : req.path.slice(1);
  res.sendFile(path.join(publicDir, `${page}.html`));
});

app.use((req, res) => res.status(404).sendFile(path.join(publicDir, 'index.html')));

app.use((error, req, res, next) => {

  const status = error.status && error.status >= 400 ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : error.message });
});

if (require.main === module) {
  
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`PaperCheck running at http://localhost:${port}`));
}

module.exports = app;
