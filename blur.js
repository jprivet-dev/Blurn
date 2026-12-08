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
  long: (words) => (a, b) => words[b].length - words[a].length,
  short: (words) => (a, b) => words[a].length - words[b].length,
};

const blockDirections = { end: true, start: false };

export const blurOrders = ['random', ...Object.keys(comparators), ...Object.keys(blockDirections)];

export function rangeMask(words, count, start, fromEnd) {
  const sizes = new Map();
  for (const { block } of words) sizes.set(block, (sizes.get(block) ?? 0) + 1);
  const positions = new Map();
  return words.map(({ block }) => {
    const position = positions.get(block) ?? 0;
    positions.set(block, position + 1);
    const rank = fromEnd ? sizes.get(block) - position : position + 1;
    return rank >= start && rank < start + count;
  });
}

export function spreadMask(mask, groups) {
  const blurred = new Set(groups.filter((group, i) => group !== null && mask[i]));
  return mask.map((value, i) => value || (groups[i] !== null && blurred.has(groups[i])));
}

export function alternateMask(words, every, start) {
  const positions = new Map();
  return words.map(({ block }) => {
    const position = positions.get(block) ?? 0;
    positions.set(block, position + 1);
    return position >= start - 1 && (position - start + 1) % every === 0;
  });
}

const blurredCount = (count, level) => Math.round((level / 100) * count);

export function shuffle(items, seed) {
  const result = [...items];
  const random = mulberry32(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function globalMask(words, seed, level, blurOrder) {
  const count = words.length;
  const order = shuffle(words.keys(), seed);
  const comparator = comparators[blurOrder];
  if (comparator) order.sort(comparator(words));
  const mask = new Array(count).fill(false);
  for (const i of order.slice(0, blurredCount(count, level))) mask[i] = true;
  return mask;
}

function blockMask(words, level, fromEnd) {
  const blocks = Map.groupBy(words.keys(), (i) => words[i].block);
  const mask = new Array(words.length).fill(false);
  for (const indices of blocks.values()) {
    const count = blurredCount(indices.length, level);
    const chosen = fromEnd ? indices.slice(indices.length - count) : indices.slice(0, count);
    for (const i of chosen) mask[i] = true;
  }
  return mask;
}

function perBlockMask(words, seed, level, blurOrder) {
  const mask = new Array(words.length).fill(false);
  let blockIndex = 0;
  for (const indices of Map.groupBy(words.keys(), (i) => words[i].block).values()) {
    const blockSeed = (seed + blockIndex++ * 0x9e3779b9) | 0;
    const blockMaskValues = globalMask(indices.map((i) => words[i]), blockSeed, level, blurOrder);
    indices.forEach((i, k) => {
      mask[i] = blockMaskValues[k];
    });
  }
  return mask;
}

export function blurMask(words, seed, level, blurOrder = 'random', perBlock = false) {
  if (Object.hasOwn(blockDirections, blurOrder)) return blockMask(words, level, blockDirections[blurOrder]);
  return perBlock ? perBlockMask(words, seed, level, blurOrder) : globalMask(words, seed, level, blurOrder);
}
