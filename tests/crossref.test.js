const test = require('node:test');
const assert = require('node:assert/strict');
const crossref = require('../lib/crossref');
const { retractedWork, trendsMessage } = require('./fixtures');

test('normalizeDoi accepts bare DOIs, doi.org links and doi: prefixes', () => {
  assert.equal(crossref.normalizeDoi('10.1177/1758835920922055'), '10.1177/1758835920922055');
  assert.equal(crossref.normalizeDoi(' https://doi.org/10.1177/ABC '), '10.1177/abc');
  assert.equal(crossref.normalizeDoi('https://dx.doi.org/10.1177/abc'), '10.1177/abc');
  assert.equal(crossref.normalizeDoi('doi: 10.1177/abc'), '10.1177/abc');
});

test('normalizeDoi rejects input that is not a DOI', () => {
  assert.equal(crossref.normalizeDoi('retraction of papers'), null);
  assert.equal(crossref.normalizeDoi('10.12/too-short-prefix'), null);
  assert.equal(crossref.normalizeDoi(''), null);
  assert.equal(crossref.normalizeDoi(undefined), null);
});

test('noticesFrom removes duplicate notices from the same source', () => {
  const notices = crossref.noticesFrom(retractedWork['updated-by']);
  assert.equal(notices.length, 2);
  assert.deepEqual(notices.map((n) => n.source).sort(), ['publisher', 'retraction-watch']);
});

test('statusFromNotices picks the most serious status', () => {
  assert.equal(crossref.statusFromNotices([]), 'ok');
  assert.equal(crossref.statusFromNotices([{ type: 'correction' }]), 'corrected');
  assert.equal(crossref.statusFromNotices([{ type: 'erratum' }, { type: 'expression_of_concern' }]), 'concern');
  assert.equal(crossref.statusFromNotices([{ type: 'correction' }, { type: 'retraction' }]), 'retracted');
  assert.equal(crossref.statusFromNotices([{ type: 'new_edition' }]), 'ok');
});

test('summarizeWork maps a Crossref record to the fields the front end uses', () => {
  const paper = crossref.summarizeWork(retractedWork);
  assert.equal(paper.doi, '10.1177/1758835920922055');
  assert.equal(paper.journal, 'Therapeutic Advances in Medical Oncology');
  assert.equal(paper.year, 2020);
  assert.equal(paper.status, 'retracted');
  assert.equal(paper.notices.length, 2);
  assert.deepEqual(paper.references.map((r) => r.doi), ['10.1000/cited.one', '10.1000/cited.two']);
});

test('summarizeTrends keeps recent years in order and sorts publishers by count', () => {
  const trends = crossref.summarizeTrends(trendsMessage);
  assert.equal(trends.total, 81614);
  assert.deepEqual(trends.byYear.map((r) => r.year), [2021, 2023, 2024]);
  assert.equal(trends.byPublisher[0].name, 'Elsevier BV');
});
