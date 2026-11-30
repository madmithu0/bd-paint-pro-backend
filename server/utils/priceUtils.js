const calculateJobEstimate = (sqft, category, coatCount = 2, isMistriOnly = false) => {
  const validSqft = Math.max(100, Number(sqft) || 100);
  const baseSqftPerDay = Number(category?.slotSqftPerDay) > 0 ? Number(category.slotSqftPerDay) : 450;
  const defaultCoats = Number(category?.defaultCoats) || 2;
  const requestedCoats = Math.max(1, Number(coatCount) || defaultCoats);
  const extraCoatFactor = Number(category?.perCoatRateMultiplier) || 0.25;

  const coatMultiplier = requestedCoats > defaultCoats
    ? 1 + ((requestedCoats - defaultCoats) * extraCoatFactor)
    : 1;

  const effectiveSqft = validSqft * coatMultiplier;
  const calculatedSlots = Number((effectiveSqft / baseSqftPerDay).toFixed(2));
  const estimatedDays = Math.max(1, Math.ceil(calculatedSlots));
  const requiredMistris = Math.max(1, Math.ceil(calculatedSlots / 3));

  const ratePerSqft = isMistriOnly
    ? (Number(category?.labourRatePerSqft) || 10)
    : (Number(category?.withMaterialRatePerSqft) || 18);

  const totalBill = Math.round(validSqft * ratePerSqft * coatMultiplier);

  return {
    sqft: validSqft,
    coatCount: requestedCoats,
    slotSqftPerDay: baseSqftPerDay,
    ratePerSqft,
    calculatedSlots,
    estimatedDays,
    requiredMistris,
    totalBill
  };
};

module.exports = { calculateJobEstimate };
