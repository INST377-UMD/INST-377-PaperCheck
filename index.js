const path = require('path');
const express = require('express');
const dotenv = require('dotenv');
const { createClient } = require('@supabase/supabase-js');

dotenv.config();

const BASE_URL = 'https://api.crossref.org';
const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/;
const MAX_REFERENCES_CHECKED = 40;

const STATUS_BY_TYPE = {
  retraction: 'retracted',
  withdrawal: 'retracted',
  removal: 'retracted',
  expression_of_concern: 'concern',
  correction: 'corrected',
  erratum: 'corrected',
  corrigendum: 'corrected'
};

const STATUS_RANK = { ok: 0, corrected: 1, concern: 2, retracted: 3 };

class CrossrefError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function normalizeDoi(input) {
  if (typeof input !== 'string') return null;
  const doi = input
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
  return DOI_PATTERN.test(doi) ? doi : null;
}

function firstOf(value) {
  return Array.isArray(value) ? value[0] || null : value || null;
}

function yearOf(work) {
  const source = work.published || work.issued || work['published-print'] || work['published-online'];
  const parts = source && source['date-parts'] && source['date-parts'][0];
  return parts && parts[0] ? parts[0] : null;
}

function noticesFrom(updates) {
  if (!Array.isArray(updates)) return [];
  const seen = new Set();
  return updates
    .map((u) => ({
      doi: u.DOI || null,
      type: u.type || 'unknown',
      label: u.label || u.type || 'Update',
      source: u.source || 'publisher',
      date: (u.updated && u.updated['date-time']) || null
    }))
    .filter((n) => {
      const key = `${n.doi}|${n.type}|${n.source}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function statusFromNotices(notices) {
  return notices.reduce((current, notice) => {
    const status = STATUS_BY_TYPE[notice.type];
    return status && STATUS_RANK[status] > STATUS_RANK[current] ? status : current;
  }, 'ok');
}

function summarizeWork(work) {
  const notices = noticesFrom(work['updated-by']);
  const references = Array.isArray(work.reference) ? work.reference : [];
  return {
    doi: (work.DOI || '').toLowerCase(),
    title: firstOf(work.title) || 'Untitled',
    journal: firstOf(work['container-title']),
    publisher: work.publisher || null,
    year: yearOf(work),
    citedBy: work['is-referenced-by-count'] || 0,
    referenceCount: work['reference-count'] || references.length,
    url: work.URL || (work.DOI ? `https://doi.org/${work.DOI}` : null),
    status: statusFromNotices(notices),
    notices,
    references: references
      .filter((r) => r.DOI)
      .map((r) => ({
        doi: r.DOI.toLowerCase(),
        title: r['article-title'] || r['journal-title'] || r.unstructured || null,
        year: r.year || null
      }))
  };
}

function summarizeTrends(message, years = 15) {
  const facets = message.facets || {};
  const publisherValues = (facets['publisher-name'] && facets['publisher-name'].values) || {};
  const yearValues = (facets.published && facets.published.values) || {};
  const currentYear = new Date().getFullYear();
  const byYear = Object.entries(yearValues)
    .map(([year, count]) => ({ year: Number(year), count }))
    .filter((r) => r.year > currentYear - years && r.year <= currentYear)
    .sort((a, b) => a.year - b.year);
  const byPublisher = Object.entries(publisherValues)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  return { total: message['total-results'] || 0, byYear, byPublisher };
}

async function crossrefGet(path, params = {}) {
  const url = new URL(BASE_URL + path);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const mailto = process.env.CROSSREF_MAILTO;
  if (mailto) url.searchParams.set('mailto', mailto);
  const response = await fetch(url, {
    headers: { 'User-Agent': `PaperCheck/1.0${mailto ? ` (mailto:${mailto})` : ''}` }
  });
  if (response.status === 404) throw new CrossrefError('No Crossref record was found for that DOI.', 404);
  if (!response.ok) throw new CrossrefError(`Crossref returned ${response.status}.`, 502);
  const body = await response.json();
  return body.message;
}

async function getWork(doi) {
  return summarizeWork(await crossrefGet(`/works/${encodeURIComponent(doi)}`));
}

async function findRetractedReferences(references) {
  const checked = references.filter((r) => !r.doi.includes(',')).slice(0, MAX_REFERENCES_CHECKED);
  if (checked.length === 0) return { checked: 0, flagged: [] };
  const filter = ['update-type:retraction', ...checked.map((r) => `updates:${r.doi}`)].join(',');
  const message = await crossrefGet('/works', { filter, rows: '100', select: 'DOI,update-to' });
  const retracted = new Map();
  (message.items || []).forEach((item) => {
    (item['update-to'] || []).forEach((u) => {
      if (u.DOI && u.type === 'retraction') retracted.set(u.DOI.toLowerCase(), item.DOI);
    });
  });
  const flagged = checked
    .filter((r) => retracted.has(r.doi))
    .map((r) => ({ ...r, noticeDoi: retracted.get(r.doi) }));
  return { checked: checked.length, flagged };
}

async function searchByTitle(query) {
  const message = await crossrefGet('/works', {
    'query.bibliographic': query,
    rows: '6',
    select: 'DOI,title,container-title,publisher,published,issued'
  });
  return (message.items || []).map((item) => ({
    doi: (item.DOI || '').toLowerCase(),
    title: firstOf(item.title) || 'Untitled',
    journal: firstOf(item['container-title']),
    publisher: item.publisher || null,
    year: yearOf(item)
  }));
}

async function getRetractionTrends() {
  const message = await crossrefGet('/works', {
    filter: 'update-type:retraction',
    rows: '0',
    facet: 'publisher-name:8,published:*'
  });
  return summarizeTrends(message);
}

const STATUSES = ['ok', 'corrected', 'concern', 'retracted'];
let client = null;

function getClient() {
  if (client) return client;
  const { SUPABASE_URL, SUPABASE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    const error = new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_KEY.');
    error.status = 503;
    throw error;
  }
  client = createClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

function validateLookup(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return { errors: ['Request body must be JSON.'] };
  if (typeof body.doi !== 'string' || !body.doi.startsWith('10.')) errors.push('doi is required and must start with 10.');
  if (!STATUSES.includes(body.status)) errors.push(`status must be one of: ${STATUSES.join(', ')}.`);
  const row = {
    doi: String(body.doi || '').toLowerCase().slice(0, 300),
    title: body.title ? String(body.title).slice(0, 500) : null,
    journal: body.journal ? String(body.journal).slice(0, 300) : null,
    status: body.status,
    notice_count: Number.isInteger(body.noticeCount) ? body.noticeCount : 0,
    flagged_reference_count: Number.isInteger(body.flaggedReferenceCount) ? body.flaggedReferenceCount : 0
  };
  return { errors, row };
}

async function listLookups(limit) {
  const { data, error } = await getClient()
    .from('lookups')
    .select('id, doi, title, journal, status, notice_count, flagged_reference_count, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

async function addLookup(row) {
  const { data, error } = await getClient().from('lookups').insert(row).select().single();
  if (error) throw error;
  return data;
}

const app = express();
const publicDir = path.join(__dirname, 'public');

app.use(express.json({ limit: '20kb' }));
app.use(express.static(publicDir));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.get('/api/paper', asyncRoute(async (req, res) => {
  const doi = normalizeDoi(req.query.doi);
  if (!doi) return res.status(400).json({ error: 'Enter a valid DOI, for example 10.1177/1758835920922055.' });
  const paper = await getWork(doi);
  let referenceCheck = { checked: 0, flagged: [], error: null };
  try {
    referenceCheck = { ...(await findRetractedReferences(paper.references)), error: null };
  } catch (error) {
    referenceCheck.error = 'Cited works could not be checked right now.';
  }
  const { references, ...rest } = paper;
  res.json({ ...rest, referenceCheck });
}));

app.get('/api/search', asyncRoute(async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (query.length < 3) return res.status(400).json({ error: 'Enter at least 3 characters to search.' });
  res.json({ results: await searchByTitle(query.slice(0, 300)) });
}));

app.get('/api/trends', asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=3600');
  res.json(await getRetractionTrends());
}));

app.get('/api/lookups', asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
  res.json({ lookups: await listLookups(limit) });
}));

app.post('/api/lookups', asyncRoute(async (req, res) => {
  const { errors, row } = validateLookup(req.body);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });
  res.status(201).json({ lookup: await addLookup(row) });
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
Object.assign(module.exports, {
  normalizeDoi,
  noticesFrom,
  statusFromNotices,
  summarizeWork,
  summarizeTrends
});
