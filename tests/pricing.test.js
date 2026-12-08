import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDistribution, minimumRetailForCommission } from '../api/_lib/pricing.js';

test('fixed commission splits the sale correctly', () => {
  const result = calculateDistribution({
    supplierPrice: 100, sellingPrice: 180, minimumSellingPrice: 140,
    commissionRule: { type: 'fixed', amount: 40 }
  });
  assert.deepEqual(result, {
    supplierUnitPrice: 100, unitSellingPrice: 180,
    distributorUnitEarning: 40, platformUnitGross: 40
  });
});

test('percentage commission is calculated from selling price', () => {
  const result = calculateDistribution({
    supplierPrice: 100, sellingPrice: 180, minimumSellingPrice: 111.12,
    commissionRule: { type: 'percent', amount: 10 }
  });
  assert.equal(result.distributorUnitEarning, 18);
  assert.equal(result.platformUnitGross, 62);
});

test('rejects prices that cannot cover supplier price and commission', () => {
  assert.throws(() => calculateDistribution({
    supplierPrice: 100, sellingPrice: 120, minimumSellingPrice: 100,
    commissionRule: { type: 'fixed', amount: 30 }
  }), /does not cover/);
});

test('calculates minimum retail for fixed commission', () => {
  assert.equal(minimumRetailForCommission(100, { type: 'fixed', amount: 40 }), 140);
});

test('calculates minimum retail for percentage commission', () => {
  assert.equal(minimumRetailForCommission(100, { type: 'percent', amount: 10 }), 111.12);
});
