export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateDistribution({ supplierPrice, sellingPrice, minimumSellingPrice, commissionRule }) {
  const supplier = Number(supplierPrice);
  const retail = Number(sellingPrice);
  const minimum = Number(minimumSellingPrice ?? supplier);
  const amount = Number(commissionRule?.amount ?? 0);
  const type = commissionRule?.type || 'fixed';

  if (![supplier, retail, minimum, amount].every(Number.isFinite) ||
      supplier < 0 || retail <= 0 || minimum < supplier || amount < 0) {
    throw new RangeError('Invalid product pricing or commission values.');
  }
  if (retail < minimum) throw new RangeError('Retail price is below the supplier minimum selling price.');

  let distributorEarning;
  if (type === 'fixed') distributorEarning = roundMoney(amount);
  else if (type === 'percent' && amount < 100) distributorEarning = roundMoney(retail * amount / 100);
  else throw new RangeError('Commission must be fixed or a percentage below 100%.');

  if (supplier + distributorEarning > retail) {
    throw new RangeError('Retail price does not cover the supplier price and distributor earnings.');
  }

  return {
    supplierUnitPrice: roundMoney(supplier),
    unitSellingPrice: roundMoney(retail),
    distributorUnitEarning: distributorEarning,
    platformUnitGross: roundMoney(retail - supplier - distributorEarning)
  };
}

export function minimumRetailForCommission(supplierPrice, commissionRule) {
  const supplier = Number(supplierPrice);
  const amount = Number(commissionRule?.amount ?? 0);
  if (!Number.isFinite(supplier) || supplier < 0 || !Number.isFinite(amount) || amount < 0) {
    throw new RangeError('Invalid supplier price or commission.');
  }
  if (commissionRule?.type === 'fixed') return roundMoney(supplier + amount);
  if (commissionRule?.type === 'percent' && amount < 100) {
    return roundMoney(Math.ceil((supplier / (1 - amount / 100)) * 100) / 100);
  }
  throw new RangeError('Commission must be fixed or a percentage below 100%.');
}
