  'use strict';

  const test = require('node:test');
  const assert = require('node:assert/strict');
  const crypto = require('node:crypto');

  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  const JWT_SECRET = process.env.JWT_SECRET;

  // Inject a fake DB pool BEFORE loading the service. No real database is used.
  const dbPath = require.resolve('../../config/db');
  const fakePool = { query: async () => ({ rows: [] }), on() {}, end: async () => {} };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakePool };

  const jwt = require('jsonwebtoken');
  const loyalty = require('./loyalty.service');

  function makeClient(handler) {
    return {
      query: async (sql, params) => handler(String(sql), params || []),
      release() {},
    };
  }

  test('redeemQR throws safe error when loyalty_points row is missing', async () => {
    const token = jwt.sign(
      { type: 'loyalty_redeem', userId: 900003, points: 50, nonce: 'n1', exp: Math.floor(Date.now() / 1000) + 600 },
      JWT_SECRET
    );

    fakePool.connect = async () =>
      makeClient(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
        if (sql.includes('FROM loyalty_transactions') && sql.includes('reference_id')) {
          return { rows: [{ id: 1, user_id: 900003, points: -50, description: 'QR generated - pending scan', status: 'pending', expires_at: null }] };
        }
        if (sql.includes('total_points') && sql.includes('FROM loyalty_points')) return { rows: [] }; // no balance row
        return { rows: [] };
      });

    await assert.rejects(
      () => loyalty.redeemQR(token),
      /Loyalty balance record not found for member/
    );
  });

  test('no points are deducted and rollback runs when balance row is missing', async () => {
    const calls = [];

    const token = jwt.sign(
      { type: 'loyalty_redeem', userId: 900003, points: 50, nonce: 'n3', exp: Math.floor(Date.now() / 1000) + 600 },
      JWT_SECRET
    );

    fakePool.connect = async () => ({
      query: async (sql, params) => {
        calls.push(String(sql));
        const s = String(sql);
        if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [] };
        if (s.includes('FROM loyalty_transactions') && s.includes('reference_id')) {
          return { rows: [{ id: 1, user_id: 900003, points: -50, description: 'QR generated - pending scan', status: 'pending', expires_at: null }] };
        }
        if (s.includes('total_points') && s.includes('FROM loyalty_points')) return { rows: [] };
        return { rows: [] };
      },
      release() {},
    });

    await assert.rejects(() => loyalty.redeemQR(token), /Loyalty balance record not found for member/);

    const joined = calls.map(c => c.toLowerCase()).join(' ');
    assert.ok(!joined.includes('update loyalty_points'), 'no points deducted');
    assert.ok(!calls.includes('COMMIT'), 'no commit');
    assert.ok(calls.includes('ROLLBACK'), 'rollback executed');
  });

  test('scanRewardQR throws safe error when loyalty_points row is missing', async () => {
    const token = jwt.sign(
      { type: 'reward_claim', nonce: crypto.randomBytes(8).toString('hex'), reward_id: 5, exp: Math.floor(Date.now() / 1000) + 600 },
      JWT_SECRET
    );

    fakePool.connect = async () =>
      makeClient(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
        if (sql.includes('FROM rewards')) return { rows: [{ id: 5, name: 'R', points_required: 10, is_active: true }] };
        if (sql.includes('FROM loyalty_transactions') && sql.includes('reference_id')) return { rows: [] };
        if (sql.includes('INSERT INTO loyalty_points')) return { rows: [] };
        if (sql.includes('total_points') && sql.includes('FROM loyalty_points')) return { rows: [] }; // no balance row
        return { rows: [] };
      });

    await assert.rejects(
      () => loyalty.scanRewardQR(900003, token),
      /Loyalty balance record not found for member/
    );
  });
