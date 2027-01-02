export const BLUR_DEFAULTS = {
  blurAll: false, blurBold: false, blurStart: 0, blurEnd: 0, blurFirst: 0, blurLast: 0, blurEvery: 0, blurInvert: false, blurShortLetters: 0, blurLongLetters: 0, blurShortDigits: 0, blurLongDigits: 0,
};

export const LEVELS = [
  { name: 'Lire', hint: 'Rien de flouté', why: 'Parfait pour débuter !', rule: BLUR_DEFAULTS },
  { name: 'Moitié 1', hint: '1 mot sur 2 flouté, à partir du 2ème', why: 'La moitié pour s\'aider', rule: { ...BLUR_DEFAULTS, blurEvery: 2, blurStart: 1 } },
  { name: 'Moitié 2', hint: '1 mot sur 2 flouté, à partir du 1er', why: 'L\'autre moitié à trouver', rule: { ...BLUR_DEFAULTS, blurEvery: 2 } },
  { name: 'Tout flou', hint: 'Tout flouté', why: 'Tout retrouver de mémoire', rule: { ...BLUR_DEFAULTS, blurAll: true } },
];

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

export function masked(texts, rule, bold = []) {
  const { blurAll, blurBold, blurStart, blurEnd, blurFirst, blurLast, blurEvery, blurInvert } = rule;
  const inner = Math.max(0, texts.length - blurStart - blurEnd);
  const invert = blurInvert && canInvert(rule);
  return texts.map((text, index) => {
    const rank = index - blurStart;
    const hit = rank >= 0 && rank < inner && (
      blurAll
      || (blurBold && bold[index])
      || rank < blurFirst
      || rank >= inner - blurLast
      || (blurEvery > 0 && rank % blurEvery === 0));
    return (hit && fitsLength(text, rule)) !== invert;
  });
}

const startsWithDigit = (text) => /^\p{N}/u.test(text);

export function fitsLength(text, { blurShortLetters, blurLongLetters, blurShortDigits, blurLongDigits }) {
  const length = [...text].length;
  const [short, long] = startsWithDigit(text) ? [blurShortDigits, blurLongDigits] : [blurShortLetters, blurLongLetters];
  return length > short && (!long || length < long);
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const PREFIXES = new Set(['$', '@', '#', '?']);

const MATH = /^[\p{Sm}\p{No}&]+$/u;
const ARROWS = /[←-⇿⟰-⟿⤀-⥿]/u;
const CODE_ARROW = /^[-=]>$/;
const isMath = ({ segment }) => MATH.test(segment) && !ARROWS.test(segment) && !CODE_ARROW.test(segment) && !segment.includes('=') && !segment.includes('|');

const OPERAND = String.raw`(?:\p{L}|\p{N}[^\s-]*)`;
const SUBTRACTION = new RegExp(String.raw`^(?:${OPERAND} - (?:${OPERAND}|\()|\) - ${OPERAND})$`, 'u');

function joinMath(parts, code) {
  const isBlank = (part) => !part || /^\s+$/.test(part.segment);
  const isSubtraction = (index) => SUBTRACTION.test(parts.slice(Math.max(0, index - 2), index + 3).map(({ segment }) => segment).join('').replace(/[\u00a0\u202f]/g, ' '));
  const isLoneSign = ({ segment }, index) => {
    if (code) return false;
    if (segment === '-') return isSubtraction(index);
    if (segment === '%') return isBlank(parts[index - 1]);
    return ['=', '/'].includes(segment) && isBlank(parts[index - 1]) && isBlank(parts[index + 1]);
  };
  const mathLike = (part) => isMath(part) || (code && /^-+$/.test(part.segment));
  const result = [];
  let group = [];
  const flush = () => {
    if (group.some((part) => mathLike(part) && !/^[<>]+$/.test(part.segment))) result.push({ segment: group.map(({ segment }) => segment).join(''), isWordLike: true });
    else result.push(...group);
    group = [];
  };
  parts.forEach((part, index) => {
    if (part.isWordLike || mathLike(part)) {
      group.push(part);
    } else {
      flush();
      result.push(isLoneSign(part, index) ? { ...part, isWordLike: true } : part);
    }
  });
  flush();
  return result;
}

const NUMBER = String.raw`(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+)(?:[.,]\d+)*(?:[ \u00a0\u202f]?%)?`;
const OPERATION = new RegExp(String.raw`[+\-−]?${NUMBER}(?:[^\S\n]*[+\-−×÷*/][^\S\n]*${NUMBER})*`, 'gu');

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

const SIGNED = /^(?:\p{L}$|\p{N})/u;
const ELISIONS = '(?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu|quoiqu|quelqu|presqu|aujourd)';
const APOSTROPHES = '[\'’‘´`′]';
const ELISION = new RegExp(`^${ELISIONS}$`, 'iu');
const APOSTROPHE = new RegExp(`^${APOSTROPHES}$`, 'u');
const SPACE = /^[^\S\n]$/;
const ELISION_END = new RegExp(String.raw`(?<![\p{L}\p{N}]|${APOSTROPHES})${ELISIONS}(?:${APOSTROPHES}[^\S\n]?)?$`, 'iu');
const ELIDED_WORD = new RegExp(String.raw`^${ELISIONS}${APOSTROPHES}[^\S\n]?[\p{L}\p{N}]`, 'iu');

export function splitElision(before, after) {
  const elision = before.match(ELISION_END)?.[0] ?? '';
  return ELIDED_WORD.test(elision + after) ? elision : '';
}

export function joinsBackslash(before, after) {
  return /[\p{L}\p{N}_]$/u.test(before) && /^[\p{L}\p{N}_]{2}/u.test(after);
}

const TRAILING_NARROW_SPACE = /(?<=[^\u202f])(?=\u202f+$)/;

function splitNarrowSpace({ segment, isWordLike }) {
  return segment.split(TRAILING_NARROW_SPACE).map((piece, index) => ({ segment: piece, isWordLike: isWordLike && index === 0 }));
}

export function wordSegments(text, math = false, code = false) {
  const parts = text.split(/([-=<]+>)/).flatMap((piece) => (CODE_ARROW.test(piece)
    ? { segment: piece, isWordLike: false }
    : [...segmenter.segment(piece)].flatMap(splitNarrowSpace)));
  const result = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const previous = result.at(-1);
    const next = parts[i + 1];
    const isPhonetic = parts[i - 2]?.segment === '/' && !parts[i - 3]?.isWordLike && !next?.isWordLike;
    const isFraction = startsWithDigit(previous?.segment) && startsWithDigit(next?.segment);
    const joinsPrevious = previous?.isWordLike && (
      (part.segment === '/' && !isPhonetic && !isFraction)
      || (part.segment === '\\' && (!next || joinsBackslash(previous.segment, next.segment)))
      || (part.segment === '%' && startsWithDigit(previous.segment)));
    if (!code && ELISION.test(part.segment) && APOSTROPHE.test(next?.segment)) {
      const spaced = SPACE.test(parts[i + 2]?.segment) && !APOSTROPHE.test(parts[i - 1]?.segment);
      const last = i + (spaced ? 3 : 2);
      if (parts[last]?.isWordLike) {
        result.push({ segment: parts.slice(i, last + 1).map(({ segment }) => segment).join(''), isWordLike: true });
        i = last;
        continue;
      }
    }
    if (!code && part.segment === '%' && SPACE.test(previous?.segment) && result.at(-2)?.isWordLike && startsWithDigit(result.at(-2).segment)) {
      result.pop();
      result.at(-1).segment += previous.segment + part.segment;
      continue;
    }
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
    } else if (math && !code && part.segment === '-' && next?.isWordLike && SIGNED.test(next.segment) && !APOSTROPHE.test(parts[i + 2]?.segment)) {
      result.push({ segment: part.segment + next.segment, isWordLike: true });
      i++;
    } else if (joinsPrevious) {
      previous.segment += part.segment;
    } else {
      result.push(part);
    }
  }
  if (!math) return result;
  return code ? joinMath(result, code) : joinOperations(joinMath(result, code));
}

const LEADING_COMMENTS = /^(?:\s*<!--[\s\S]*?-->)+/;
const INFO_KEYS = { auteur: 'author', source: 'source', lien: 'url' };

export const cardBody = (text) => text.replace(LEADING_COMMENTS, '');

export function cardInfo(text) {
  const info = {};
  const comments = text.match(LEADING_COMMENTS)?.[0] ?? '';
  for (const [, label, content] of comments.replace(/<!--|-->/g, '\n').matchAll(/^([^:\n]+):(.*)$/gm)) {
    const key = INFO_KEYS[label.trim().toLowerCase()];
    const value = key === 'url' ? webUrl(content) : content.trim();
    if (key && value) info[key] = value;
  }
  return info;
}

export function wordCount(text) {
  return wordSegments(cardBody(text).replace(/^\s*\d+[.)]\s+/gm, ''), true).filter(({ isWordLike }) => isWordLike).length;
}

const ESSENTIALS_RULE = 'C’est une fiche de révision, pas un cours complet : reste sur l’essentiel, ce qu’il faut savoir par cœur.';

const KIND_RULES = {
  lesson: [
    ESSENTIALS_RULE,
    'Fais des parties avec des titres « ## » si besoin.',
    'Écris des phrases courtes, une idée par puce, avec les mots importants à retenir.',
    'Mets en gras une ou deux expressions complètes maximum par puce, celles qu’on cacherait pour s’interroger : « L’eau bout à **100 °C** », « Le noyau contient des **protons** et des **neutrons** ».',
    'Ne répète pas une information déjà donnée.',
    'Définis chaque notion importante en une phrase courte et exacte, facile à réciter.',
    'Utilise un tableau pour des dates, des définitions ou des valeurs à comparer, avec une seule information par case.',
  ],
  vocabulary: [
    ESSENTIALS_RULE,
    'Fais un tableau de 2 ou 3 colonnes : le mot, puis sa traduction ou sa définition.',
  ],
  poem: [
    'Garde le texte exact et complet : un vers par ligne, une ligne vide entre les strophes.',
    'Si tu ne connais pas le texte exact, ne l’invente pas : demande-le-moi.',
  ],
};

export function webUrl(text) {
  const address = text.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(address) ? address : `https://${address}`);
    return /^https?:$/.test(url.protocol) && /[^.]\.[^.]/.test(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

const pageRules = (page, isSource) => (isSource ? [
  `Reprends le texte mot pour mot depuis cette page : ${page}`,
  'Si tu ne peux pas ouvrir la page, dis-le et ne crée pas la fiche.',
] : [
  `Vérifie les dates, les chiffres et les termes avec cette page : ${page}`,
  'En cas de différence, suis la page et signale-le avant la fiche. Si tu ne peux pas ouvrir la page, dis-le aussi et retire la ligne « lien » du commentaire.',
]);

export function cardPrompt({ subject, kind, level, document, url = '' }) {
  const topic = subject.trim();
  if (!topic) return '';
  const page = webUrl(url);
  const isPoem = kind === 'poem';
  const info = [...(isPoem ? ['auteur: …', 'source: …'] : []), ...(page ? [`lien: ${page}`] : [])];
  const rules = [
    'Réponds avec la fiche dans un seul bloc de code Markdown.',
    ...(info.length ? ['Au début du bloc, avant le titre, mets le commentaire donné à la fin.'] : []),
    ...(isPoem ? ['Dans ce commentaire, remplace les « … » (source : le recueil ou la pièce, l’éditeur et l’année) et retire les lignes dont tu n’es pas sûr.'] : []),
    level ? `Écris un titre « # » qui se termine par le niveau : « # Titre (${level}) ».` : 'Écris un titre « # ».',
    ...KIND_RULES[kind],
    'Écris les formules en texte simple, avec des espaces autour des signes (1,6 × 10⁻¹⁹, H₂O), sans LaTeX.',
    `N’ajoute pas de lien, d’image, d’émoji ni ${info.length ? 'd’autre' : 'de'} commentaire dans la fiche.`,
    'N’invente rien : si tu as un doute ou s’il manque une information, dis-le avant la fiche.',
  ];
  return [
    `Crée une fiche à mémoriser sur : ${topic}`,
    ...(level ? [`Niveau : ${level}, en France. Suis le programme officiel s’il y en a un.`] : []),
    ...(document ? ['Appuie-toi uniquement sur le document ci-joint (texte ou photo).'] : []),
    ...(page ? pageRules(page, isPoem && !document) : []),
    '',
    'Elle sera utilisée dans Blurn, une application qui floute des mots pour les retrouver de mémoire.',
    '',
    ...rules.map((rule) => `- ${rule}`),
    ...(info.length ? ['', 'Commentaire à mettre avant le titre :', '<!--', ...info, '-->'] : []),
  ].join('\n');
}

export function unwrapMarkdown(text) {
  return text.match(/^\s*(`{3,}|~{3,})(?:markdown|md)[^\S\n]*\n([\s\S]*)\n\1\s*$/i)?.[2] ?? text;
}

export function readingTime(count, speed) {
  return `${Math.round(count / speed) || '< 1'} min`;
}

export const LAST_SECONDS = 10;

export function leftLabel({ minutes, seconds }) {
  if (seconds > 50) return `${minutes} min`;
  return `${seconds > LAST_SECONDS ? Math.ceil(seconds / 10) * 10 : seconds} s`;
}

export function sessionTime(end, duration, now) {
  const left = Math.min(duration, Math.max(0, end - now));
  return { minutes: Math.ceil(left / 60000), seconds: Math.round(left / 1000), rate: left * 100 / duration };
}

export function firstLine(markdown) {
  for (const raw of cardBody(markdown).split('\n')) {
    let line = raw.trim();
    if (/^(`{3,}|~{3,})/.test(line) || /^[\s|:*_-]*$/.test(line)) continue;
    if (line.startsWith('|')) line = line.split('|').map((cell) => cell.trim()).filter(Boolean).join(' · ');
    else line = line.replace(/^(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)+/, '').replace(/\s+#+$/, '');
    line = line.replace(/[*_]+/g, '').trim();
    if (line) return line;
  }
  return '';
}

export function scoreRate(total, failed) {
  return Math.floor((total - failed) * 100 / total);
}

export function blurRate(total, blurred) {
  return blurred && Math.max(1, Math.floor(blurred * 100 / total));
}

export function usefulLevels(blurred) {
  const same = (a, b) => a.length === b.length && a.every((word, index) => word === b[index]);
  const isUseful = (words, index) => words.length > 0 && !blurred.slice(index + 1).some((higher) => same(words, higher));
  return [...blurred.keys()].filter((index) => index === 0 || isUseful(blurred[index], index));
}

const STEP_DOWN_MISTAKES = 2;

export function nextLevel(levels, current, mistakes) {
  const index = levels.indexOf(current);
  if (mistakes) return levels[Math.max(0, mistakes < STEP_DOWN_MISTAKES ? index : index - 1)];
  return index === 0 && levels.length > 1 ? levels.at(-1) : levels[index + 1];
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

const CELL_MAX_WORDS = 7;

export function autoScope(columns, cellCounts) {
  if (columns === 1) return 'column';
  return cellCounts.some((count) => count > CELL_MAX_WORDS) ? 'row' : 'cell';
}

export function pairGroups(count) {
  const last = Math.max(0, Math.floor(count / 2) - 1);
  return Array.from({ length: count }, (_, index) => Math.min(Math.floor(index / 2), last));
}

export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
