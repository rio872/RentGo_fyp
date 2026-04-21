const test = require('node:test');
const assert = require('node:assert/strict');
const { loadWithMocks, createMockRes, createJwtStub } = require('./helpers');

function loadTokenUtils() {
  process.env.ACCESS_TOKEN_SECRET = 'unit-access-secret';
  process.env.REFRESH_TOKEN_SECRET = 'unit-refresh-secret';
  process.env.ACCESS_TOKEN_EXPIRES = '15m';
  process.env.REFRESH_TOKEN_EXPIRES = '7d';

  return loadWithMocks('../utils/token', {
    jsonwebtoken: createJwtStub(),
  });
}

test('Token Test 1: buildAuthPayload creates correct payload', () => {
  const tokenUtils = loadTokenUtils();

  const payload = tokenUtils.buildAuthPayload(
    { _id: '507f1f77bcf86cd799439011', email: 'user@example.com' },
    'user'
  );

  assert.deepEqual(payload, {
    id: '507f1f77bcf86cd799439011',
    email: 'user@example.com',
    role: 'user',
    accountType: 'user',
  });

  test('Token Test 2: generateAccessToken creates token', () => {
  const tokenUtils = loadTokenUtils();

  const token = tokenUtils.generateAccessToken({
    id: '123',
    email: 'test@example.com',
    role: 'user',
    accountType: 'user',
  });

  assert.ok(token);
  assert.equal(typeof token, 'string');
});

test('Token Test 3: verifyAccessToken verifies valid token', () => {
  const tokenUtils = loadTokenUtils();

  const token = tokenUtils.generateAccessToken({
    id: '123',
    email: 'test@example.com',
    role: 'user',
    accountType: 'user',
  });

  const decoded = tokenUtils.verifyAccessToken(token);

  assert.equal(decoded.id, '123');
  assert.equal(decoded.email, 'test@example.com');
});

test('Token Test 4: generateRefreshToken creates refresh token', () => {
  const tokenUtils = loadTokenUtils();

  const token = tokenUtils.generateRefreshToken({
    id: '999',
    email: 'admin@example.com',
    role: 'admin',
    accountType: 'admin',
  });

  assert.ok(token);
  assert.equal(typeof token, 'string');
});

test('Token Test 5: verifyRefreshToken verifies valid refresh token', () => {
  const tokenUtils = loadTokenUtils();

  const token = tokenUtils.generateRefreshToken({
    id: '999',
    email: 'admin@example.com',
    role: 'admin',
    accountType: 'admin',
  });

  const decoded = tokenUtils.verifyRefreshToken(token);

  assert.equal(decoded.id, '999');
  assert.equal(decoded.email, 'admin@example.com');
});

test('Token Test 6: verifyAccessToken rejects invalid token', () => {
  const tokenUtils = loadTokenUtils();

  assert.throws(() => {
    tokenUtils.verifyAccessToken('invalid-token');
  });
});

test('Token Test 7: setAccessTokenCookie writes cookie', () => {
  process.env.NODE_ENV = 'test';
  const tokenUtils = loadTokenUtils();
  const res = createMockRes();

  tokenUtils.setAccessTokenCookie(res, 'abc123');

  assert.equal(res.cookiesSet.length, 1);
  assert.equal(res.cookiesSet[0].name, tokenUtils.ACCESS_COOKIE_NAME);
  assert.equal(res.cookiesSet[0].value, 'abc123');
});

test('Token Test 8: clearRefreshTokenCookie clears cookie', () => {
  process.env.NODE_ENV = 'test';
  const tokenUtils = loadTokenUtils();
  const res = createMockRes();

  tokenUtils.clearRefreshTokenCookie(res);

  assert.equal(res.cookiesCleared.length, 1);
  assert.equal(res.cookiesCleared[0].name, tokenUtils.REFRESH_COOKIE_NAME);
});

});