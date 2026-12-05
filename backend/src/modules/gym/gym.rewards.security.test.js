const test = require('node:test');
const assert = require('node:assert/strict');

const poolPath = require.resolve('../../config/db');
const servicePath = require.resolve('./gym.service');
const controllerPath = require.resolve('./gym.controller');

const calls = [];
require.cache[poolPath] = {
  id: poolPath,
  filename: poolPath,
  loaded: true,
  exports: {
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [{ id: 1, name: 'Active reward', is_active: true }] };
    }
  }
};

delete require.cache[servicePath];
delete require.cache[controllerPath];
const service = require('./gym.service');
const controller = require('./gym.controller');

test('member reward query enforces active-only filtering in SQL', async () => {
  calls.length = 0;
  await service.getRewards();
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /WHERE\s+is_active\s*=\s*true/i);
});

test('staff reward query retains inactive rewards for management', async () => {
  calls.length = 0;
  await service.getAllRewards();
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].sql, /WHERE\s+is_active/i);
});

async function invokeListRewards(role) {
  let payload;
  const res = { json(value) { payload = value; return this; }, status() { return this; } };
  await controller.listRewards({ user: { role } }, res);
  return payload;
}

test('member controller response uses active-only reward service', async () => {
  const result = await invokeListRewards('user');
  assert.deepEqual(result.rewards.map(reward => reward.name), ['Active reward']);
  assert.match(calls.at(-1).sql, /WHERE\s+is_active\s*=\s*true/i);
});

test('admin controller response uses full reward service', async () => {
  const result = await invokeListRewards('admin');
  assert.deepEqual(result.rewards.map(reward => reward.name), ['Active reward']);
  assert.doesNotMatch(calls.at(-1).sql, /WHERE\s+is_active/i);
});


test('GET /rewards route is configured with authentication and role authorization', () => {
  const fs = require('node:fs');
  const routeSource = fs.readFileSync(require.resolve('./gym.routes'), 'utf8');
  assert.match(routeSource, /router\.get\(\s*'\/rewards',\s*authenticateToken,\s*authorizeRoles\('user', 'admin', 'super_admin', 'gym_manager'\),\s*listRewards\s*\)/);
});
