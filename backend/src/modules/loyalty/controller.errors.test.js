'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// Inject a fake loyalty service BEFORE loading the controller. No DB is used.
const servicePath = require.resolve('./loyalty.service');
const fakeService = {};
require.cache[servicePath] = { id: servicePath, filename: servicePath, loaded: true, exports: fakeService };

const controller = require('./loyalty.controller');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

const BALANCE_MSG = 'Loyalty balance record not found for member';

test('redeemQR controller maps missing loyalty balance to 404 (no internal leak)', async () => {
  fakeService.redeemQR = async () => { throw new Error(BALANCE_MSG); };

  const req = { body: { qr_token: 't' }, user: { id: 1 } };
  const res = mockRes();

  await controller.redeemQR(req, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { success: false, message: BALANCE_MSG });
});

test('scanReward controller maps missing loyalty balance to 404 (no internal leak)', async () => {
  fakeService.scanRewardQR = async () => { throw new Error(BALANCE_MSG); };

  const req = { body: { qr_token: 't' }, user: { id: 1 } };
  const res = mockRes();

  await controller.scanReward(req, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { success: false, message: BALANCE_MSG });
});

test('unexpected service error maps to 500 with a safe message', async () => {
  fakeService.scanRewardQR = async () => { throw new Error('boom-internal-stack'); };

  const req = { body: { qr_token: 't' }, user: { id: 1 } };
  const res = mockRes();

  await controller.scanReward(req, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'Reward scan failed'); // generic; no internal detail/stack leaked
});
