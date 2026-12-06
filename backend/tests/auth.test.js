process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../app');
const { signToken, verifyToken } = require('../utils/token');
const User = require('../models/User');

describe('auth (no database required)', () => {
  test('health endpoint responds', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('register rejects invalid input', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['email', 'name', 'password']);
  });

  test('login rejects missing fields', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
  });

  test('protected route requires a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('protected route rejects a malformed token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer nonsense');
    expect(res.status).toBe(401);
  });

  test('unknown route returns 404 envelope', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('JWT round trip', () => {
    expect(verifyToken(signToken('abc123')).id).toBe('abc123');
  });

  test('password hashing helper hashes; model hides password in JSON', async () => {
    const { hashPassword, comparePassword } = require('../utils/password');
    const hash = await hashPassword('supersecret1');
    expect(hash).not.toBe('supersecret1');
    expect(await comparePassword('supersecret1', hash)).toBe(true);
    expect(await comparePassword('wrong-pass', hash)).toBe(false);
    const user = new User({ name: 'Test User', email: 'T@x.com', password: hash });
    await user.validate();
    expect(user.email).toBe('t@x.com');
    expect(user.toJSON().password).toBeUndefined();
    expect(User.schema.s.hooks._pres.get('save').length).toBeGreaterThan(0);
  });
});
