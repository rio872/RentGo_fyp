const test = require('node:test');
const assert = require('node:assert/strict');
const { loadWithMocks, createMockRes, createJwtStub } = require('./helpers');

function loadModules() {
  process.env.ACCESS_TOKEN_SECRET = 'unit-access-secret';
  process.env.REFRESH_TOKEN_SECRET = 'unit-refresh-secret';

  const jwtStub = createJwtStub();

  const tokenUtils = loadWithMocks('../utils/token', {
    jsonwebtoken: jwtStub,
  });

  const authMiddleware = loadWithMocks('../middleware/auth', {
    '../utils/token': tokenUtils,
  });

  return { tokenUtils, authMiddleware };
}
test('Auth Test 1: extractAccessToken from Bearer header', () => {
  const { authMiddleware } = loadModules();

  const req = {
    headers: { authorization: 'Bearer abc.def.ghi' },
    cookies: {},
    query: {},
    body: {},
  };

  assert.equal(authMiddleware.extractAccessToken(req), 'abc.def.ghi');

  test('Auth Test 2: extractAccessToken from cookie', () => {
  const { authMiddleware, tokenUtils } = loadModules();

  const req = {
    headers: {},
    cookies: { [tokenUtils.ACCESS_COOKIE_NAME]: 'cookie-token' },
    query: {},
    body: {},
  };

  assert.equal(authMiddleware.extractAccessToken(req), 'cookie-token');
});

test('Auth Test 3: authenticateAccessToken with valid token', () => {
  const { authMiddleware, tokenUtils } = loadModules();

  const token = tokenUtils.generateAccessToken({
    id: 'u1',
    email: 'user@example.com',
    role: 'user',
    accountType: 'user',
  });

  const req = {
    headers: { authorization: `Bearer ${token}` },
    cookies: {},
    query: {},
    body: {},
  };

  const res = createMockRes();
  let nextCalled = false;

  authMiddleware.authenticateAccessToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.auth.id, 'u1');
});

test('Auth Test 4: authenticateAccessToken rejects missing token', () => {
  const { authMiddleware } = loadModules();

  const req = {
    headers: {},
    cookies: {},
    query: {},
    body: {},
  };

  const res = createMockRes();
  let nextCalled = false;

  authMiddleware.authenticateAccessToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('Auth Test 5: authenticateAccessToken rejects invalid token', () => {
  const { authMiddleware } = loadModules();

  const req = {
    headers: { authorization: 'Bearer invalid-token' },
    cookies: {},
    query: {},
    body: {},
  };

  const res = createMockRes();
  let nextCalled = false;

  authMiddleware.authenticateAccessToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('Auth Test 6: requireAdmin allows admin', () => {
  const { authMiddleware } = loadModules();

  const req = { auth: { role: 'admin' } };
  const res = createMockRes();
  let nextCalled = false;

  authMiddleware.requireAdmin(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('Auth Test 7: requireAdmin blocks non-admin', () => {
  const { authMiddleware } = loadModules();

  const req = { auth: { role: 'user' } };
  const res = createMockRes();
  let nextCalled = false;

  authMiddleware.requireAdmin(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test('Auth Test 8: header token should override cookie token', () => {
  const { authMiddleware, tokenUtils } = loadModules();

  const req = {
    headers: { authorization: 'Bearer header-token' },
    cookies: { [tokenUtils.ACCESS_COOKIE_NAME]: 'cookie-token' },
    query: {},
    body: {},
  };

  const result = authMiddleware.extractAccessToken(req);

  assert.equal(result, 'header-token');
});
});