const Module = require('module');

function loadWithMocks(modulePath, mocks = {}) {
  const resolvedPath = require.resolve(modulePath);
  delete require.cache[resolvedPath];

  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(mocks, request)) {
      return mocks[request];
    }
    return originalLoad.apply(this, arguments);
  };

  try {
    return require(modulePath);
  } finally {
    Module._load = originalLoad;
  }
}

function createMockRes() {
  return {
    statusCode: 200,
    jsonBody: null,
    cookiesSet: [],
    cookiesCleared: [],
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.jsonBody = payload;
      return this;
    },
    cookie(name, value, options) {
      this.cookiesSet.push({ name, value, options });
      return this;
    },
    clearCookie(name, options) {
      this.cookiesCleared.push({ name, options });
      return this;
    },
  };
}

function createJwtStub() {
  return {
    sign(payload, secret, options = {}) {
      return JSON.stringify({
        payload,
        secret,
        exp: options.expiresIn || null,
      });
    },
    verify(token, secret) {
      let decoded;
      try {
        decoded = JSON.parse(token);
      } catch (error) {
        throw new Error('invalid token');
      }

      if (decoded.secret !== secret) {
        throw new Error('invalid signature');
      }

      return decoded.payload;
    },
  };
}

module.exports = {
  loadWithMocks,
  createMockRes,
  createJwtStub,
};