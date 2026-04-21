const test = require('node:test');
const assert = require('node:assert/strict');
const socketUtils = require('../utils/socket');

test('Socket Test 1: setIo stores socket instance', () => {
  const fakeIo = { name: 'fake-io-instance' };

  socketUtils.setIo(fakeIo);

  assert.equal(socketUtils.getIo(), fakeIo);
});

test('Socket Test 2: getIo returns same stored instance', () => {
  const fakeIo = { name: 'second-io-instance' };

  socketUtils.setIo(fakeIo);

  const result = socketUtils.getIo();
  assert.equal(result, fakeIo);
});