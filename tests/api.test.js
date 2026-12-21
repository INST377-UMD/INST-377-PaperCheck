const test = require('node:test');
const assert = require('node:assert/strict');
const { retractedWork, referenceNotices, trendsMessage, searchMessage } = require('./fixtures');

process.env.SUPABASE_URL = '';
process.env.SUPABASE_KEY = '';
process.env.CROSSREF_MAILTO = '';

const realFetch = global.fetch;
const crossrefCalls = [];

global.fetch = async (input, init) => {
  const url = new URL(String(input));
  if (url.hostname !== 'api.crossref.org') return realFetch(input, init);
  crossrefCalls.push(url);
  const reply = (message, status = 200) => new Response(JSON.stringify({ status: 'ok', message }), { status });
  if (url.pathname === '/works/10.1177%2F1758835920922055') return reply(retractedWork);
  if (url.pathname.startsWith('/works/')) return new Response('Resource not found.', { status: 404 });
  const filter = url.searchParams.get('filter') || '';
  if (filter.includes('updates:')) return reply(referenceNotices);
  if (url.searchParams.get('facet')) return reply(trendsMessage);
  if (url.searchParams.get('query.bibliographic')) return reply(searchMessage);
  return reply({ items: [] });
};

const app = require('../index');
let server;
let base;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

const get = (path) => realFetch(base + path);
const post = (path, body) => realFetch(base + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

test('GET /api/paper returns the status, notices and flagged references', async () => {
  const res = await get('/api/paper?doi=https://doi.org/10.1177/1758835920922055');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'retracted');
  assert.equal(body.notices.length, 2);
  assert.equal(body.references, undefined);
  assert.equal(body.referenceCheck.checked, 2);
  assert.deepEqual(body.referenceCheck.flagged.map((r) => r.doi), ['10.1000/cited.one']);
});

test('GET /api/paper rejects an invalid DOI with 400', async () => {
  const res = await get('/api/paper?doi=not-a-doi');
  assert.equal(res.status, 400);
});

test('GET /api/paper returns 404 when Crossref has no record', async () => {
  const res = await get('/api/paper?doi=10.9999/missing');
  assert.equal(res.status, 404);
});

test('GET /api/search returns simplified matches', async () => {
  const res = await get('/api/search?q=retraction%20of%20papers');
  assert.equal(res.status, 200);
  const { results } = await res.json();
  assert.equal(results[0].doi, '10.1126/science.za6mbju');
  assert.equal(results[0].year, 2024);
});

test('GET /api/search requires at least 3 characters', async () => {
  const res = await get('/api/search?q=ab');
  assert.equal(res.status, 400);
});

test('GET /api/trends returns totals by year and publisher', async () => {
  const res = await get('/api/trends');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 81614);
  assert.ok(body.byYear.length > 0);
});

test('POST /api/lookups validates the body before touching the database', async () => {
  const res = await post('/api/lookups', { doi: 'abc', status: 'unknown' });
  assert.equal(res.status, 400);
  const { error } = await res.json();
  assert.match(error, /doi is required/);
  assert.match(error, /status must be one of/);
});

test('lookup endpoints report 503 when Supabase is not configured', async () => {
  assert.equal((await get('/api/lookups')).status, 503);
  assert.equal((await post('/api/lookups', { doi: '10.1000/x', status: 'ok' })).status, 503);
});

test('unknown API routes return JSON 404', async () => {
  const res = await get('/api/nope');
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Unknown API endpoint.' });
});

test('page routes serve the HTML pages', async () => {
  for (const path of ['/', '/check', '/about', '/help']) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), /text\/html/);
  }
});
