process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../app');
const { findBadKey } = require('../middleware/rejectOperatorKeys');
const { validateEnv } = require('../config/env');

describe('operator-key rejection', () => {
  test('findBadKey', () => {
    expect(findBadKey({ a: { $gt: '' } })).toBe('$gt');
    expect(findBadKey({ list: [{ ok: 1 }, { 'a.b': 1 }] })).toBe('a.b');
    expect(findBadKey({ a: { b: { c: 1 } }, d: [1, 2] })).toBeNull();
    expect(findBadKey(undefined)).toBeNull();
  });
  test('login with an operator object is rejected before any database access', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid field names/);
  });
  test('operator keys in the query string are rejected', async () => {
    expect((await request(app).get('/api/health?type[$ne]=x')).status).toBe(400);
  });
  test('over-long passwords are rejected (bcrypt ignores bytes past 72)', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Asha', email: 'a@b.co', password: 'x'.repeat(73) });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('password');
  });
});

describe('validateEnv', () => {
  test('requires the basics', () => expect(validateEnv({})).toEqual(['MONGODB_URI is not set', 'JWT_SECRET is not set']));
  test('development allows a short secret', () => expect(validateEnv({ MONGODB_URI: 'x', JWT_SECRET: 'short', NODE_ENV: 'development' })).toEqual([]));
  test('production rejects short and placeholder secrets', () => {
    expect(validateEnv({ MONGODB_URI: 'x', JWT_SECRET: 'short', NODE_ENV: 'production' })).toHaveLength(1);
    expect(validateEnv({ MONGODB_URI: 'x', JWT_SECRET: 'replace-with-a-long-random-string', NODE_ENV: 'production' })).toHaveLength(1);
    expect(validateEnv({ MONGODB_URI: 'x', JWT_SECRET: 'a'.repeat(40), NODE_ENV: 'production' })).toEqual([]);
  });
});
