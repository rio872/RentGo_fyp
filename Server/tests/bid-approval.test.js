const test = require('node:test');
const assert = require('node:assert/strict');
const { loadWithMocks } = require('./helpers');

const bidUtils = loadWithMocks('../utils/bidApproval', {
  mongoose: {
    Types: {
      ObjectId: {
        isValid: (value) => typeof value === 'string' && value.length === 24,
      },
    },
  },
  '../models/BidSchema': {},
  '../models/CarListing': {},
});

test('Bid Test 1: normalizeMode converts rent values', () => {
  assert.equal(bidUtils.normalizeMode('rent'), 'rent');
  assert.equal(bidUtils.normalizeMode('Rental'), 'rent');
});

test('Bid Test 2: normalizeMode converts buy values', () => {
  assert.equal(bidUtils.normalizeMode('buy'), 'buy');
  assert.equal(bidUtils.normalizeMode('sale'), 'buy');
});

test('Bid Test 3: normalizeMode rejects unsupported mode', () => {
  assert.equal(bidUtils.normalizeMode('exchange'), null);
});

test('Bid Test 4: parsePositiveAmount returns valid positive number', () => {
  assert.equal(bidUtils.parsePositiveAmount('1500'), 1500);
  assert.equal(bidUtils.parsePositiveAmount(2500), 2500);
});

test('Bid Test 5: parsePositiveAmount rejects invalid numbers', () => {
  assert.equal(bidUtils.parsePositiveAmount(0), null);
  assert.equal(bidUtils.parsePositiveAmount(-10), null);
  assert.equal(bidUtils.parsePositiveAmount('abc'), null);
});

test('Bid Test 6: getListingPrice returns numeric price', () => {
  assert.equal(bidUtils.getListingPrice({ price: '42000' }), 42000);
});

test('Bid Test 7: getVehicleTitle builds full title', () => {
  assert.equal(
    bidUtils.getVehicleTitle({
      year: 2024,
      make: 'Toyota',
      model: 'Fortuner',
    }),
    '2024 Toyota Fortuner'
  );
});

test('Bid Test 8: getVehicleTitle falls back to title', () => {
  assert.equal(
    bidUtils.getVehicleTitle({
      title: 'Premium SUV',
    }),
    'Premium SUV'
  );
});

test('Bid Test 9: buildBidResponse returns correct response object', () => {
  const response = bidUtils.buildBidResponse({
    _id: 'bid123',
    user: {
      _id: 'user1',
      user_id: 7,
      name: 'Riya',
      email: 'riya@example.com',
    },
    listing: {
      _id: 'listing1',
      listing_id: 12,
      make: 'Honda',
      model: 'Civic',
      year: 2022,
      price: '30000',
      RentList: true,
    },
    vehicleTitle: '2022 Honda Civic',
    listedPrice: 30000,
    bidAmount: 32000,
    approvedPrice: 31000,
    mode: 'buy',
    status: 'accepted',
    adminNote: 'Approved',
    decidedAt: new Date('2026-04-01'),
    createdAt: new Date('2026-03-30'),
    updatedAt: new Date('2026-04-01'),
  });

  assert.equal(response.user.name, 'Riya');
  assert.equal(response.listing.make, 'Honda');
  assert.equal(response.bidAmount, 32000);
  assert.equal(response.status, 'accepted');
});

test('Bid Test 10: extractBidIntentFromPayload extracts values correctly', () => {
  const result = bidUtils.extractBidIntentFromPayload({
    useBid: true,
    listingId: '507f1f77bcf86cd799439011',
    mode: 'rent',
    approvedPrice: '4500',
  });

  assert.deepEqual(result, {
    wantsBidValidation: true,
    listingIdentifier: '507f1f77bcf86cd799439011',
    mode: 'rent',
    requestedPrice: 4500,
  });
});