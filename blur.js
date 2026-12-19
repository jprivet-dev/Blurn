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
const CODE_ARROW = /^[-=]>$/;
const isMath = ({ segment }) => MATH.test(segment) && !ARROWS.test(segment) && !CODE_ARROW.test(segment) && !segment.includes('=') && !segment.includes('|');

function joinMath(parts, code) {
  const mathLike = (part) => isMath(part) || (code && /^-+$/.test(part.segment));
  const result = [];
  let group = [];
  const flush = () => {
    if (group.some((part) => mathLike(part) && !/^[<>]+$/.test(part.segment))) result.push({ segment: group.map(({ segment }) => segment).join(''), isWordLike: true });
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

const NUMBER = String.raw`(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+)(?:[.,]\d+)*%?`;
const OPERATION = new RegExp(String.raw`${NUMBER}(?:[^\S\n]*[+\-−×÷*/][^\S\n]*${NUMBER})*`, 'gu');

function joinOperations(parts) {
  const starts = [0];
  for (const { segment } of parts) starts.push(starts.at(-1) + segment.length);
  const bounds = new Set(starts);
  const operations = parts.map(({ segment }) => segment).join('').matchAll(OPERATION);
  const endOf = new Map([...operations].map(({ index, 0: match }) => [index, index + match.length]));
  const result = [];
  let blockEnd = 0;
  parts.forEach((part, index) => {
    const start = starts[index];
    if (start < blockEnd) {
      result.at(-1).segment += part.segment;
    } else if (bounds.has(endOf.get(start))) {
      blockEnd = endOf.get(start);
      result.push({ segment: part.segment, isWordLike: true });
    } else {
      result.push(part);
    }
  });
  return result;
}

export function wordSegments(text, math = false, code = false) {
  const parts = text.split(/([-=<]+>)/).flatMap((piece) => (CODE_ARROW.test(piece)
    ? { segment: piece, isWordLike: false }
    : [...segmenter.segment(piece)].map(({ segment, isWordLike }) => ({ segment, isWordLike }))));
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
  if (!math) return result;
  return code ? joinMath(result, code) : joinOperations(joinMath(result, code));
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

export function needsReplay(repeat, done, faults) {
  return repeat === 'auto' ? faults > 0 : done < repeat;
}

export function sentenceGroups(counts, min) {
  const groups = [];
  let group = 0;
  let size = 0;
  for (const count of counts) {
    if (size >= min) {
      group++;
      size = 0;
    }
    groups.push(group);
    size += count;
  }
  return size < min && group > 0 ? groups.map((value) => Math.min(value, group - 1)) : groups;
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
