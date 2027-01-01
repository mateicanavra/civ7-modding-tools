/** Exact value comparison for aligned numeric grids. The caller owns grid identity and geometry. */
export function compareGridValues(valuesA: ArrayLike<number>, valuesB: ArrayLike<number>) {
  if (valuesA.length !== valuesB.length) {
    throw new Error(`Hamming length mismatch: ${valuesA.length} vs ${valuesB.length}`);
  }

  let firstIndex: number | null = null;
  let hamming = 0;
  let nonFiniteMismatchCount = 0;
  let maxAbsDiff: number | null = null;
  for (let index = 0; index < valuesA.length; index++) {
    const valueA = valuesA[index];
    const valueB = valuesB[index];
    // Object.is treats two NaNs as equal and distinguishes the signs of zero.
    if (Object.is(valueA, valueB)) continue;
    hamming++;
    firstIndex ??= index;
    if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) {
      nonFiniteMismatchCount++;
      continue;
    }
    const difference = Math.abs(valueA - valueB);
    maxAbsDiff = maxAbsDiff === null ? difference : Math.max(maxAbsDiff, difference);
  }
  return { firstIndex, hamming, nonFiniteMismatchCount, maxAbsDiff };
}
