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

export function pages(texts, limit) {
  const result = [];
  let start = 0;
  let seen = new Set();
  texts.forEach((text, index) => {
    if (!seen.has(text) && seen.size === limit) {
      result.push([start, index]);
      start = index;
      seen = new Set();
    }
    seen.add(text);
  });
  if (texts.length) result.push([start, texts.length]);
  return result;
}

export function canInvert({ blurAll, blurMinLetters, blurMaxLetters, blurMinDigits, blurMaxDigits }) {
  return !blurAll || blurMinLetters > 1 || blurMaxLetters > 0 || blurMinDigits > 1 || blurMaxDigits > 0;
}

export function masked(texts, rule) {
  const { blurAll, blurStart, blurEnd, blurFirst, blurLast, blurEvery, blurFrom, blurInvert } = rule;
  const inner = Math.max(0, texts.length - blurStart - blurEnd);
  const invert = blurInvert && canInvert(rule);
  return texts.map((text, index) => {
    const rank = index - blurStart;
    const hit = blurAll || (rank >= 0 && rank < inner && (
      rank < blurFirst
      || rank >= inner - blurLast
      || (blurEvery > 0 && rank + 1 >= blurFrom && (rank + 1 - blurFrom) % blurEvery === 0)));
    return (hit && fitsLength(text, rule)) !== invert;
  });
}

export function fitsLength(text, { blurMinLetters, blurMaxLetters, blurMinDigits, blurMaxDigits }) {
  const length = [...text].length;
  const [min, max] = /^\p{N}/u.test(text) ? [blurMinDigits, blurMaxDigits] : [blurMinLetters, blurMaxLetters];
  return length >= min && (!max || length <= max);
}

export function shuffle(items, seed) {
  const result = [...items];
  const random = mulberry32(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
