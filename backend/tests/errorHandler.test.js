
const express = require('express');
const request = require('supertest');

const ApiError = require('../utils/ApiError');
const { notFound, errorHandler } = require('../middleware/errorHandler');

function createApp() {
  const app = express();

  app.use(express.json());

  app.get('/api/test/api-error', (_req, _res, next) => {
    next(new ApiError(422, 'Invalid input'));
  });

  app.get('/api/test/cast-error', (_req, _res, next) => {
    const error = new Error('Cast failed');
    error.name = 'CastError';
    error.path = 'userId';
    next(error);
  });

  app.get('/api/test/duplicate-error', (_req, _res, next) => {
    const error = new Error('Duplicate key');
    error.code = 11000;
    error.keyPattern = { email: 1 };
    next(error);
  });

  app.get('/api/test/jwt-error', (_req, _res, next) => {
    const error = new Error('JWT verification failed');
    error.name = 'JsonWebTokenError';
    next(error);
  });

  app.get('/api/test/server-error', (_req, _res, next) => {
    next(new Error('Internal database details'));
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

describe('Error handling middleware', () => {
  const app = createApp();

  test('preserves ApiError status and message', async () => {
    const response = await request(app).get('/api/test/api-error');

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      message: 'Invalid input'
    });
  });

  test('converts CastError into a 400 response', async () => {
    const response = await request(app).get('/api/test/cast-error');

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid userId');
  });
  test('converts duplicate key errors into 409 responses', async () => {
    const response = await request(app).get('/api/test/duplicate-error');

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('email already exists');
  });

  test('converts JWT errors into 401 responses', async () => {
    const response = await request(app).get('/api/test/jwt-error');

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid or expired token');
  });

  test('returns 404 for an unknown route', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test('does not expose internal error details in production', async () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      const response = await request(app).get('/api/test/server-error');

      expect(response.status).toBe(500);
      expect(response.body.message).toBe('Server error');
      expect(response.body.message).not.toContain('database');
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  test('returns 400 for malformed JSON instead of 500', async () => {
    const response = await request(app)
      .post('/api/test/api-error')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid JSON payload');
  });
});
