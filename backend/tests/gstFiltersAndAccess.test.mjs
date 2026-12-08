// node --test tests/   (no database needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGstFilterQuery } from '../routes/gstRoutes.js';
import { extractToken } from '../middleware/auth.js';

test('buildGstFilterQuery: monthly filter bounds cover entire calendar month', () => {
  const q = buildGstFilterQuery({ month: '2', year: '2026' });
  assert.ok(q.createdAt.$gte instanceof Date);
  assert.ok(q.createdAt.$lte instanceof Date);
  assert.equal(q.createdAt.$gte.getFullYear(), 2026);
  assert.equal(q.createdAt.$gte.getMonth(), 1);
  assert.equal(q.createdAt.$gte.getDate(), 1);
  assert.equal(q.createdAt.$lte.getFullYear(), 2026);
  assert.equal(q.createdAt.$lte.getMonth(), 1);
  assert.equal(q.createdAt.$lte.getDate(), 28);
});

test('buildGstFilterQuery: yearly filter covers Jan 1 to Dec 31', () => {
  const q = buildGstFilterQuery({ year: '2026' });
  assert.equal(q.createdAt.$gte.getFullYear(), 2026);
  assert.equal(q.createdAt.$gte.getMonth(), 0);
  assert.equal(q.createdAt.$gte.getDate(), 1);
  assert.equal(q.createdAt.$lte.getFullYear(), 2026);
  assert.equal(q.createdAt.$lte.getMonth(), 11);
  assert.equal(q.createdAt.$lte.getDate(), 31);
});

test('buildGstFilterQuery: financial year (fy=2026-27) covers Apr 1 2026 to Mar 31 2027', () => {
  const q = buildGstFilterQuery({ fy: '2026-27' });
  assert.equal(q.createdAt.$gte.getFullYear(), 2026);
  assert.equal(q.createdAt.$gte.getMonth(), 3);
  assert.equal(q.createdAt.$gte.getDate(), 1);
  assert.equal(q.createdAt.$lte.getFullYear(), 2027);
  assert.equal(q.createdAt.$lte.getMonth(), 2);
  assert.equal(q.createdAt.$lte.getDate(), 31);
});

test('buildGstFilterQuery: custom startDate / endDate (including single bound)', () => {
  const both = buildGstFilterQuery({ startDate: '2026-10-01', endDate: '2026-10-31' });
  assert.equal(both.createdAt.$gte.getFullYear(), 2026);
  assert.equal(both.createdAt.$gte.getMonth(), 9);
  assert.equal(both.createdAt.$lte.getDate(), 31);

  const startOnly = buildGstFilterQuery({ startDate: '2026-11-01' });
  assert.ok(startOnly.createdAt.$gte instanceof Date);
  assert.equal(startOnly.createdAt.$lte, undefined);
});

test('buildGstFilterQuery: status and search escaping', () => {
  const q = buildGstFilterQuery({ status: 'refunded', search: 'WT/26-27/001' });
  assert.equal(q.status, 'refunded');
  assert.equal(q.$or.length, 6);
});

test('extractToken: ignores literal null/undefined and falls back to cookie', () => {
  const req1 = {
    headers: { authorization: 'Bearer null', cookie: 'token=abc.def.ghi' },
    query: { token: 'undefined' }
  };
  assert.equal(extractToken(req1), 'abc.def.ghi');

  const req2 = {
    headers: { authorization: 'Bearer real.jwt.token' },
    query: {}
  };
  assert.equal(extractToken(req2), 'real.jwt.token');

  const req3 = { headers: {}, query: { token: 'null' } };
  assert.equal(extractToken(req3), null);
});

