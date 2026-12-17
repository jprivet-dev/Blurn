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
  const length = [...text].length;
  const [short, long] = /^\p{N}/u.test(text) ? [blurShortDigits, blurLongDigits] : [blurShortLetters, blurLongLetters];
  return length > short && (!long || length < long);
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const PREFIXES = new Set(['$', '@', '#', '?']);

const MATH = /^[\p{Sm}\p{No}&]+$/u;
const ARROWS = /[←-⇿⟰-⟿⤀-⥿]/u;
const isMath = ({ segment }) => MATH.test(segment) && !ARROWS.test(segment);

function joinMath(parts, code) {
  const mathLike = (part) => isMath(part) || (code && /^-+$/.test(part.segment));
  const result = [];
  let group = [];
  const flush = () => {
    if (group.some(mathLike)) result.push({ segment: group.map(({ segment }) => segment).join(''), isWordLike: true });
    else result.push(...group);
    group = [];
  };
  for (const part of parts) {
    if (part.isWordLike || mathLike(part)) {
      group.push(part);
    } else {
      flush();
      result.push(part);
    }
  }
  flush();
  return result;
}

export function wordSegments(text, math = false, code = false) {
  const parts = [...segmenter.segment(text)].map(({ segment, isWordLike }) => ({ segment, isWordLike }));
  const result = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const previous = result.at(-1);
    const next = parts[i + 1];
    let end = i;
    while (PREFIXES.has(parts[end]?.segment)) end++;
    const prefix = parts.slice(i, end).map(({ segment }) => segment).join('');
    if (prefix && parts[end]?.isWordLike) {
      result.push({ segment: prefix + parts[end].segment, isWordLike: true });
      i = end;
    } else if (/^\${2,}$/.test(prefix)) {
      result.push({ segment: prefix, isWordLike: true });
      i = end - 1;
    } else if (part.segment === '-' && previous?.isWordLike && next?.isWordLike) {
      previous.segment += part.segment + next.segment;
      i++;
    } else if (part.segment === '%' && previous?.isWordLike && /^\p{N}/u.test(previous.segment)) {
      previous.segment += part.segment;
    } else {
      result.push(part);
    }
  }
  return math ? joinMath(result, code) : result;
}

export function firstLine(markdown) {
  for (const raw of markdown.split('\n')) {
    let line = raw.trim();
    if (/^(`{3,}|~{3,})/.test(line) || /^[\s|:*_-]*$/.test(line)) continue;
    if (line.startsWith('|')) line = line.split('|').map((cell) => cell.trim()).filter(Boolean).join(' · ');
    else line = line.replace(/^(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)+/, '').replace(/\s+#+$/, '');
    line = line.replace(/[*_]+/g, '').trim();
    if (line) return line;
  }
  return '';
}

export function scoreLabel(mistakes, peeks, undos) {
  return [[mistakes, 'erreur'], [peeks, 'aide'], [undos, 'retour']]
    .filter(([count]) => count)
    .map(([count, name]) => `${count} ${name}${count > 1 ? 's' : ''}`)
    .join(', ');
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
