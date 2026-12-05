function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed() {
  return Math.floor(Math.random() * 2 ** 32);
}

const comparators = {
  long: (lengths) => (a, b) => lengths[b] - lengths[a],
  short: (lengths) => (a, b) => lengths[a] - lengths[b],
};

export const blurOrders = ['random', ...Object.keys(comparators)];

export function blurMask(lengths, seed, level, blurOrder = 'random') {
  const count = lengths.length;
  const order = [...Array(count).keys()];
  const random = mulberry32(seed);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const comparator = comparators[blurOrder];
  if (comparator) order.sort(comparator(lengths));
  const blurredCount = Math.round((level / 100) * count);
  const mask = new Array(count).fill(false);
  for (let rank = 0; rank < blurredCount; rank++) mask[order[rank]] = true;
  return mask;
}
