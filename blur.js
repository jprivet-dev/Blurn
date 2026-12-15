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

export function canInvert(rule) {
  const { blurAll, blurStart, blurEnd, blurShortLetters, blurLongLetters, blurShortDigits, blurLongDigits } = rule;
  return !blurAll || [blurStart, blurEnd, blurShortLetters, blurLongLetters, blurShortDigits, blurLongDigits].some((value) => value > 0);
}

export function effectiveRule(rule) {
  return {
    ...rule,
    ...(rule.blurAll && { blurFirst: 0, blurLast: 0, blurEvery: 0 }),
    ...(!canInvert(rule) && { blurInvert: false }),
  };
}

export function masked(texts, rule) {
  const { blurAll, blurStart, blurEnd, blurFirst, blurLast, blurEvery, blurInvert } = rule;
  const inner = Math.max(0, texts.length - blurStart - blurEnd);
  const invert = blurInvert && canInvert(rule);
  return texts.map((text, index) => {
    const rank = index - blurStart;
    const hit = rank >= 0 && rank < inner && (
      blurAll
      || rank < blurFirst
      || rank >= inner - blurLast
      || (blurEvery > 0 && rank % blurEvery === 0));
    return (hit && fitsLength(text, rule)) !== invert;
  });
}

export function fitsLength(text, { blurShortLetters, blurLongLetters, blurShortDigits, blurLongDigits }) {
  const length = [...text.replace(/\s/gu, '')].length;
  const [short, long] = /^\p{N}/u.test(text) ? [blurShortDigits, blurLongDigits] : [blurShortLetters, blurLongLetters];
  return length > short && (!long || length < long);
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const PREFIXES = new Set(['$', '@', '#', '?']);

const MATH = /^[\p{Sm}\p{No}]+$/u;
const ARROWS = /[←-⇿⟰-⟿⤀-⥿]/u;
const OPERATOR = /\p{Sm}/u;
const INLINE_SPACE = /^[^\S\n]+$/u;

function mathKind(parts, i) {
  const { segment } = parts[i];
  if (segment === '-') {
    const neighbor = (step) => (INLINE_SPACE.test(parts[i + step]?.segment) ? parts[i + 2 * step] : parts[i + step]);
    return [neighbor(-1), neighbor(1)].some((part) => part && (part.isWordLike ? /\p{N}/u : MATH).test(part.segment)) ? 'operator' : null;
  }
  if (!MATH.test(segment) || ARROWS.test(segment)) return null;
  return OPERATOR.test(segment) ? 'operator' : 'symbol';
}

function joinMath(parts) {
  const kinds = parts.map((_, i) => mathKind(parts, i));
  const member = (i) => Boolean(kinds[i] || parts[i]?.isWordLike);
  const result = [];
  let group = [];
  const flush = () => {
    if (group.some((i) => kinds[i])) result.push({ segment: group.map((i) => parts[i].segment).join(''), isWordLike: true });
    else result.push(...group.map((i) => parts[i]));
    group = [];
  };
  parts.forEach((part, i) => {
    const space = INLINE_SPACE.test(part.segment) && member(i - 1) && member(i + 1) && [kinds[i - 1], kinds[i + 1]].includes('operator');
    if (member(i) || space) {
      group.push(i);
    } else {
      flush();
      result.push(part);
    }
  });
  flush();
  return result;
}

export function wordSegments(text, math = false) {
  const parts = [...segmenter.segment(text)].map(({ segment, isWordLike }) => ({ segment, isWordLike }));
  const result = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const previous = result.at(-1);
    const next = parts[i + 1];
    if (PREFIXES.has(part.segment) && next?.isWordLike) {
      result.push({ segment: part.segment + next.segment, isWordLike: true });
      i++;
    } else if (part.segment === '-' && previous?.isWordLike && next?.isWordLike) {
      previous.segment += part.segment + next.segment;
      i++;
    } else if (part.segment === '%' && previous?.isWordLike && /^\p{N}/u.test(previous.segment)) {
      previous.segment += part.segment;
    } else {
      result.push(part);
    }
  }
  return math ? joinMath(result) : result;
}

export function firstHeading(markdown) {
  for (let level = 1; level <= 6; level++) {
    const heading = markdown.match(new RegExp(`^ {0,3}#{${level}}[ \\t]+(.+?)[ \\t#]*$`, 'm'))?.[1];
    if (heading) return heading;
  }
  return '';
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
