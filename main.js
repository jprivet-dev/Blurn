import { marked } from './vendor/marked.esm.js';
import DOMPurify from './vendor/purify.es.mjs';
import hljs from './vendor/highlight.min.js';
import confetti from './vendor/confetti.module.mjs';
import { BLUR_DEFAULTS, LAST_SECONDS, LEVELS, autoScope, blurRate, canInvert, cardBody, cardInfo, cardPrompt, effectiveRule, firstLine, joinsBackslash, leftLabel, masked, nextLevel, pairGroups, readingTime, scoreRate, sentenceGroups, sessionTime, shuffle, splitElision, unwrapMarkdown, usefulLevels, webUrl, wordCount, wordSegments } from './blur.js';
import { examples } from './examples.js';

const STORAGE_KEY = 'blurn';
const ACTIVITY_KEY = 'blurn-activity';
const SESSION_KEY = 'blurn-session';
const RECENT_COUNT = 3;
const SESSION_MINUTES = [1, 3, 5, 8, 10, 12, 15, 0];
const SESSION_TICK = 1000;
const IDLE_LIMIT = 60 * 60 * 1000;
const MAX_CARDS = 30;
const SILENT_READING = 250;
const ALOUD_READING = 100;

const sourceFile = document.getElementById('source-file');
const sourceFileName = document.getElementById('source-file-name');
const library = document.getElementById('library');
const libraryList = document.getElementById('library-list');
const text = document.getElementById('text');
const viewStudy = document.getElementById('view-study');
const editCopy = document.getElementById('edit-copy');
const deleteButton = document.getElementById('delete-card');
const copyButton = document.getElementById('copy');
const shareButton = document.getElementById('share');
const output = document.getElementById('output');
const editSection = document.getElementById('edit');
const studySection = document.getElementById('study');
const methodSection = document.getElementById('method');
const gameBand = document.getElementById('game-band');
const bandVisible = () => scrollY < gameBand.offsetHeight - 1;
const scrollToText = (behavior) => scrollTo({ top: gameBand.offsetHeight, behavior });
const BLOCK_SELECTOR = [
  'p', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'dt', 'dd', 'caption', 'figcaption', 'summary', 'legend',
  'blockquote', 'div', 'section', 'article', 'aside', 'details', 'figure', 'address',
].join(', ');
const SENTENCE_UNITS = 'p, li, .line';
const SENTENCE_END = /[.!?…]["'»)\]]*\s/;
const SENTENCE_MIN_WORDS = 12;
const VERSE = 'p > .line';

const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
const SIZE_LIMITS = { textSize: [80, 200], siteSize: [80, 150] };
const SIZE_STEP = 10;
const AUTO_MAX_VALUES = range(100, 200, SIZE_STEP);
const SIZE_RESET = ['autoSize', 'autoMin', 'autoMinMobile', 'autoMax', 'tableAuto', 'textSize', 'snapBack'];
const MAX_CELL_LINES = 3;
const TAG_COUNTS = [6, 8, 10, 12];
const TAG_FREE = 1;
const TAG_FONT_MIN = 0.6;
const TAG_FADE = 400;
const TAG_ZOOM = 0.6;
const DOTS_BLINK = 400;
const SCROLL_VALUES = range(1, 10);
const FOLLOW_VALUES = ['underline', 'text', 'zoom'];
const HIGHLIGHT_LABELS = { yellow: 'Jaune', green: 'Vert', orange: 'Orange', pink: 'Rose', blue: 'Bleu' };
const BLUR_RULE_MAX = 10;
const ruleValues = (min) => [0, ...range(min, BLUR_RULE_MAX)];
const marginValues = range(0, BLUR_RULE_MAX - 1);
const BLUR_OPTIONS = {
  blurFirst: ruleValues(1),
  blurLast: ruleValues(1),
  blurEvery: ruleValues(1),
  blurStart: marginValues,
  blurEnd: marginValues,
  blurShortLetters: ruleValues(1),
  blurLongLetters: ruleValues(2),
  blurShortDigits: ruleValues(1),
  blurLongDigits: ruleValues(2),
};

const isBoolean = (v) => typeof v === 'boolean';
const isOption = (id) => (v) => [...document.getElementById(id).options].some(({ value }) => value === v);

const validators = {
  source: (v) => v === 'custom' || Object.hasOwn(examples, v),
  slot: (v) => Number.isInteger(v) && v >= 0,
  recent: (v) => Array.isArray(v) && v.every((entry) => validators.slot(entry?.slot) && validators.source(entry.source)),
  cards: (v) => Array.isArray(v) && v.every((entry) => typeof entry?.text === 'string' && typeof entry.fileName === 'string'),
  mode: (v) => v === 'edit' || v === 'study',
  askKind: isOption('ask-ai-kind'),
  askLevel: isOption('ask-ai-level'),
  theme: (v) => v === null || v === 'light' || v === 'dark',
  font: (v) => v === 'roboto' || v === 'comic' || v === 'default',
  lines: isBoolean,
  highlight: isBoolean,
  highlightColor: (v) => Object.hasOwn(HIGHLIGHT_LABELS, v),
  excludeComments: isBoolean,
  excludeHeadings: isBoolean,
  excludeMath: isBoolean,
  disableNumbers: isBoolean,
  codeLines: isBoolean,
  sentences: isBoolean,
  ...Object.fromEntries(Object.entries(SIZE_LIMITS).map(([key, [min, max]]) => [key, (v) => Number.isInteger(v) && v >= min && v <= max])),
  autoSize: isBoolean,
  autoMin: (v) => AUTO_MAX_VALUES.includes(v),
  autoMinMobile: (v) => AUTO_MAX_VALUES.includes(v),
  autoMax: (v) => AUTO_MAX_VALUES.includes(v),
  tableAuto: isBoolean,
  tagCount: (v) => TAG_COUNTS.includes(v),
  tagAll: isBoolean,
  sessionMinutes: (v) => SESSION_MINUTES.includes(v),
  scrollLines: (v) => SCROLL_VALUES.includes(v),
  wordFollow: (v) => FOLLOW_VALUES.includes(v),
  snapBack: isBoolean,
  tagStyle: isBoolean,
  reciting: isBoolean,
  blurAll: isBoolean,
  blurBold: isBoolean,
  blurInvert: isBoolean,
  ...Object.fromEntries(Object.entries(BLUR_OPTIONS).map(([key, values]) => [key, (v) => values.includes(v)])),
  customRule: (v) => v === null || (typeof v === 'object' && BLUR_KEYS.every((key) => validators[key](v[key]))),
};

const DEFAULTS = {
  source: 'custom', slot: 0, recent: [], cards: [], mode: 'study', askKind: 'lesson', askLevel: '', theme: null, font: 'roboto', lines: false, highlight: false, highlightColor: 'yellow', excludeComments: true, excludeHeadings: true, excludeMath: false, disableNumbers: true, codeLines: true, textSize: 100, siteSize: 100, autoSize: true, autoMin: 120, autoMinMobile: 100, autoMax: 150, tableAuto: true, tagCount: 6, tagAll: true, scrollLines: 3, wordFollow: 'zoom', snapBack: true, tagStyle: true, sentences: true, sessionMinutes: 3,
  reciting: false, ...LEVELS.at(-1).rule,
  customRule: null,
};
const CARD_KEYS = ['source', 'slot', 'recent', 'cards', 'mode'];
const BLUR_KEYS = Object.keys(BLUR_DEFAULTS);
const BLUR_RESET = ['reciting', ...BLUR_KEYS, 'excludeComments', 'excludeHeadings', 'excludeMath', 'disableNumbers', 'codeLines'];
const RENDER_KEYS = ['lines', 'excludeComments', 'excludeHeadings', 'excludeMath', 'disableNumbers'];

function load() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    saved = null;
  }
  if (typeof saved?.text === 'string' && !saved.texts) {
    saved.texts = [{ text: saved.text, fileName: typeof saved.fileName === 'string' ? saved.fileName : '' }];
  }
  if (!saved?.recent && validators.recent([saved?.last])) saved.recent = [saved.last];
  if (!saved?.cards && validators.cards(saved?.texts)) {
    saved.cards = saved.texts.filter(({ text }) => text.trim());
    const cardSlot = (slot) => saved.cards.indexOf(saved.texts[slot - 1]) + 1;
    saved.slot = cardSlot(saved.slot);
    if (validators.recent(saved.recent)) for (const entry of saved.recent) entry.slot = cardSlot(entry.slot);
  }
  if (saved?.customRule) saved.customRule = { blurBold: false, ...saved.customRule };
  const loaded = Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, value]) => [key, structuredClone(validators[key](saved?.[key]) ? saved[key] : value)]),
  );
  if (saved?.levelAuto) for (const key of BLUR_KEYS) loaded[key] = DEFAULTS[key];
  if (loaded.slot > loaded.cards.length) loaded.slot = 0;
  loaded.recent = loaded.recent.filter(({ source, slot }) => source !== 'custom' || loaded.cards[slot - 1]);
  const slug = new URLSearchParams(location.search).get('ex');
  const source = Object.keys(examples).find((key) => examples[key].slug === slug);
  if (source && source !== loaded.source) Object.assign(loaded, { source, lines: examples[source].lines });
  return loaded;
}

const state = load();
const custom = () => state.cards[state.slot - 1] ?? { text: '', fileName: '' };
const customName = (slot = state.slot) => `Ma fiche ${slot}`;
const isSlotEmpty = (slot = state.slot) => !state.cards[slot - 1].text.trim();
const fillSlot = (slot, text, fileName) => Object.assign(state.cards[slot - 1], { text, fileName });
const addCard = () => state.cards.push({ text: '', fileName: '' });
const confirmReplace = (slot, content) => isSlotEmpty(slot) || confirm(`Remplacer « ${customName(slot)} » par ${content} ?`);

let saveFailed = false;
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    saveFailed = false;
  } catch (error) {
    console.warn('Blurn: unable to save to localStorage', error);
    if (!saveFailed) alert('Enregistrement impossible : la place est pleine dans le navigateur. Les dernières modifications ne seront pas conservées.');
    saveFailed = true;
  }
}

const switches = [];

function bindSwitch(input, key, after) {
  input.checked = state[key];
  switches.push([input, key]);
  input.addEventListener('change', () => {
    state[key] = input.checked;
    save();
    after();
  });
}

function bindReset(id, message, keys, after) {
  document.getElementById(id).addEventListener('click', () => {
    if (!confirm(message)) return;
    const before = { ...state };
    for (const key of keys) state[key] = DEFAULTS[key];
    save();
    for (const [input, key] of switches) input.checked = state[key];
    after(before);
  });
}

function currentText() {
  return state.source === 'custom' ? custom().text : examples[state.source].text;
}

function fitHeight(area) {
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
}

function fitText() {
  const top = scrollY;
  fitHeight(text);
  scrollTo({ top, behavior: 'instant' });
}

function showSource() {
  text.value = currentText();
  fitText();
  const isCustom = state.source === 'custom';
  history.replaceState(null, '', isCustom ? location.pathname : `?ex=${examples[state.source].slug}`);
  shareButton.hidden = isCustom;
  showEditor();
  showSlots();
  if (!studySection.hidden) render();
}

function showSlots() {
  const isCustom = state.source === 'custom';
  showCards();
  showTextInfo();
  const copyLabel = isCustom ? `Modifier « ${customName()} »` : 'Modifier une copie';
  editCopy.title = copyLabel;
  editCopy.setAttribute('aria-label', copyLabel);
  const activeKey = isCustom ? `custom-${state.slot}` : state.source;
  for (const item of libraryList.querySelectorAll('[data-source]')) {
    const active = item.dataset.source === activeKey;
    if (active) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }
}

function sourceName() {
  return examples[state.source]?.label ?? (custom().fileName || customName());
}

function sourceReference() {
  const { author, source, url } = cardInfo(currentText());
  const link = url && Object.assign(document.createElement('a'), { href: url, textContent: new URL(url).hostname.replace(/^www\./, ''), target: '_blank', rel: 'noopener' });
  return [author, source, link].filter(Boolean).flatMap((part, index) => (index ? [' — ', part] : [part]));
}

function importedName(slot) {
  const fileName = state.cards[slot - 1]?.fileName;
  return fileName && !isSlotEmpty(slot) && !Object.values(examples).some(({ label }) => label === fileName) ? fileName : '';
}

function joinElisions(nodes) {
  const unit = (node) => node.parentElement.closest(`td, th, ${BLOCK_SELECTOR}`);
  nodes.slice(1).forEach((next, index) => {
    const node = nodes[index];
    const follower = node.nextSibling ?? node.parentElement.nextSibling;
    if (follower?.nodeName === 'BR' || unit(node) !== unit(next)) return;
    if ([node, next].some(({ parentElement }) => parentElement.closest('pre, code'))) return;
    const elision = splitElision(node.data, next.data);
    if (!elision) return;
    node.data = node.data.slice(0, -elision.length);
    next.data = elision + next.data;
  });
}

function joinBackslashes(nodes) {
  nodes.slice(1, -1).forEach((node, index) => {
    const [previous, next] = [nodes[index], nodes[index + 2]];
    if (node.data !== '\\' || !node.parentElement.closest('pre') || !joinsBackslash(previous.data, next.data)) return;
    previous.data += node.data;
    node.data = '';
  });
}

function wrapWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('button, select')) nodes.push(walker.currentNode);
  joinElisions(nodes);
  joinBackslashes(nodes);
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    for (const { segment, isWordLike } of wordSegments(node.data, !state.excludeMath, Boolean(node.parentElement.closest('pre, code')))) {
      fragment.append(isWordLike ? Object.assign(document.createElement('span'), { className: 'word', textContent: segment }) : segment);
    }
    node.replaceWith(fragment);
  }
}

function wrapLines(root) {
  for (const block of new Set([...root.querySelectorAll('br')].map((br) => br.parentElement))) {
    const groups = [[]];
    for (const node of [...block.childNodes]) {
      if (node.nodeName === 'BR') groups.push([]);
      else groups.at(-1).push(node);
    }
    for (const group of groups.filter((nodes) => nodes.length)) {
      const line = Object.assign(document.createElement('span'), { className: 'line' });
      group[0].before(line);
      line.append(...group);
    }
  }
}

let words = [];
let wordSet = new Set();
let blockOf = new Map();
let codeLineOf = new Map();
let sentenceOf = new Map();
const autoLevels = new Map();
let blurButtons = [];
let blockEntries = [];
let tableEntries = [];
const linkedTables = new Set();
let entryOf = new Map();
let lastEntry = null;

function columnOf(cell) {
  return cell?.closest('table').tHead?.rows[0]?.cells[cell.cellIndex];
}

function tableZone(cell) {
  return cell.closest('table').dataset.blurScope === 'column' ? columnOf(cell) : cell.parentElement;
}

function blurUnit(word) {
  const cell = word.closest('td');
  return cell?.closest('table').dataset.blurScope === 'cell' ? cell : word;
}

function inBlur(word) {
  const cell = word.closest('td');
  const table = cell?.closest('table');
  const column = columnOf(cell);
  const row = cell?.parentElement.sectionRowIndex + 1;
  const inRange = row >= Number(table?.dataset.blurFrom) && row <= Number(table?.dataset.blurTo);
  const block = word.closest('.blurred-block');
  const line = codeLineOf.get(word) - Number(block?.dataset.lineOffset);
  const inLines = !block?.matches('pre') || (line >= Number(block.dataset.blurFrom) && line <= Number(block.dataset.blurTo));
  return Boolean((column?.classList.contains('blurred-column') && inRange) || (block && inLines));
}

function zonedWords() {
  return [...output.querySelectorAll('.word')].filter((word) => wordSet.has(word) && inBlur(word));
}

function applyScopes() {
  const cells = Map.groupBy(zonedWords(), (word) => word.closest('td'));
  const tableCells = Map.groupBy(cells, ([cell]) => cell?.closest('table'));
  for (const { table, applyScope } of tableEntries) applyScope((tableCells.get(table) ?? []).map(([, own]) => own.length));
}

const isBold = (word) => Boolean(word.closest('strong'));

function zonedBlocks(zoned = zonedWords()) {
  return [...Map.groupBy(zoned, (word) => {
    const cell = word.closest('td');
    return (state.codeLines && codeLineOf.get(word)) || (cell ? tableZone(cell) : blockOf.get(word));
  }).values()];
}

function maskedWords(blocks, rule) {
  return blocks.flatMap((block) => {
    const units = [...Map.groupBy(block, blurUnit).values()];
    const texts = units.map((unit) => unit.map((word) => word.textContent).join(' '));
    const flags = masked(texts, rule, units.map((unit) => unit.some(isBold)));
    return units.filter((_, index) => flags[index]).flat();
  });
}

function levelWords(zoned) {
  const blocks = zonedBlocks(zoned);
  return LEVELS.map(({ rule }) => maskedWords(blocks, { ...state, ...rule }));
}

const targetWords = (zoned) => levelWords(zoned).slice(0, currentPreset() + 1);
const levelMasks = (zoned) => targetWords(zoned).map((own) => new Set(own));

function levelsByUnit(zoned) {
  const masks = levelMasks(zoned);
  return new Map([...Map.groupBy(zoned, unitOf)].map(([unit, own]) => [unit, usefulLevels(masks.map((mask) => own.filter((word) => mask.has(word))))]));
}

const levelOf = (word) => autoLevels.get(unitOf(word)) ?? 0;

function progressOf(game) {
  if (!game.length) return 0;
  const foundShare = (own) => own.filter(isFound).length / own.length;
  if (!isLearning()) return Math.round(foundShare(game) * 100);
  const zoned = zonedWords();
  const levels = levelsByUnit(zoned);
  const played = Map.groupBy(game, unitOf);
  let done = 0;
  for (const [unit, own] of Map.groupBy(zoned, unitOf)) {
    const steps = levels.get(unit);
    done += own.length * (steps.indexOf(levelOf(own[0])) + foundShare(played.get(unit))) / steps.length;
  }
  return Math.round(done / zoned.length * 100);
}

const chosenWords = (zoned = zonedWords()) => maskedWords(zonedBlocks(zoned), state);

function blurredWords() {
  if (!isLearning()) return chosenWords();
  const zoned = zonedWords();
  const masks = levelMasks(zoned);
  return zoned.filter((word) => masks[levelOf(word)].has(word));
}

function blursNothing(rule) {
  return !rule.blurInvert && !rule.blurAll && !rule.blurBold && !rule.blurFirst && !rule.blurLast && !rule.blurEvery;
}

function gameWords() {
  const zoned = zonedWords();
  if (state.tagAll) return zoned;
  const blurred = new Set(blurredWords());
  const learning = isLearning();
  const isRead = (word) => (learning ? levelOf(word) === 0 : blursNothing(state));
  return zoned.filter((word) => blurred.has(word) || isRead(word));
}

function applyBlur(game = gameWords()) {
  const playing = output.classList.contains('playing');
  const hidden = new Set(playing ? blurredWords() : chosenWords());
  const current = playing && nextToFind(game);
  nextWord = playing ? current : game[0];
  for (const word of words) {
    word.classList.toggle('blurred', hidden.has(word) && !isFound(word));
    word.classList.toggle('current', word === current);
  }
  showChecks(current);
  revealInBox(current);
  placeUnderline();
  showZoom();
}

function showChecks(current) {
  const learning = isLearning();
  const stepOf = (word) => (learning ? unitOf(word) : word);
  const repeated = learning && current ? unitOf(current) : null;
  const zoned = zonedWords();
  const unfinished = new Set(zoned.filter((word) => !isFound(word)).map(stepOf));
  const entryWords = Map.groupBy(zoned, (word) => entryOf.get(blockOf.get(word)) ?? entryOf.get(word.closest('.table-card')));
  for (const entry of blockEntries) {
    const own = entryWords.get(entry) ?? [];
    const recited = (learning || state.reciting) && own.length > 0 && own.every((word) => !isMissed(word) && !unfinished.has(stepOf(word)));
    entry.button.classList.toggle('recited', recited);
    entry.button.classList.toggle('repeated', own.some((word) => unitOf(word) === repeated));
  }
}

const zoomFrame = Object.assign(document.createElement('div'), { className: 'word-zoom mb-2', hidden: true });
zoomFrame.setAttribute('aria-hidden', 'true');
const zoomTrack = zoomFrame.appendChild(Object.assign(document.createElement('div'), { className: 'zoom-track' }));
let nextWord = null;
let zoomWord = null;
let zoomSpans = new Map();

const ZOOM_STYLE = ['color', 'fontFamily', 'fontSize', 'fontStyle', 'fontWeight'];

function copyStyle(element, source) {
  const style = getComputedStyle(source);
  for (const key of ZOOM_STYLE) element.style[key] = style[key];
  return element;
}

function zoomLine(word) {
  const zone = zoneOf(word);
  const row = zone.matches('tr');
  const lines = [[]];
  let cell = null;
  const walker = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement: source } = walker.currentNode;
    if (zone !== word && (source.closest('.line, pre') ?? source.closest(BLOCK_SELECTOR)) !== zone) continue;
    const own = source.closest('td, th');
    if (row && !own) continue;
    if (own?.matches('.hidden-cell') && !own.contains(word)) continue;
    if (cell && own !== cell) lines.at(-1).push({ source: null });
    cell = own;
    const texts = zone.matches('pre') ? data.split('\n') : [data.replace(/\s+/g, ' ')];
    texts.forEach((text, index) => {
      if (index) lines.push([]);
      lines.at(-1).push({ source, text });
    });
  }
  return lines.find((line) => line.some(({ source }) => source === word));
}

function fillZoom() {
  const phrase = copyStyle(document.createElement('div'), zoneOf(zoomWord));
  phrase.style.zoom = parseFloat(getComputedStyle(zoomFrame).fontSize) / parseFloat(phrase.style.fontSize);
  zoomSpans = new Map();
  for (const { source, text } of zoomLine(zoomWord)) {
    const holder = phrase.appendChild(document.createElement('span'));
    if (!source) {
      holder.className = 'zoom-divider border-start border-secondary';
      continue;
    }
    const span = copyStyle(Object.assign(document.createElement('span'), { textContent: text }), source);
    holder.append(span);
    if (!source.matches('.word')) continue;
    span.className = source.className;
    zoomSpans.set(source, span);
  }
  zoomTrack.replaceChildren(phrase);
}

function slideZoom(smooth) {
  if (!smooth) zoomTrack.style.transition = 'none';
  const { left, width } = zoomSpans.get(zoomWord).getBoundingClientRect();
  zoomTrack.style.translate = `${zoomTrack.getBoundingClientRect().left - left - width / 2}px`;
  if (smooth) return;
  zoomTrack.getBoundingClientRect();
  zoomTrack.style.transition = '';
}

function showZoom(restyle = false) {
  zoomFrame.hidden = state.wordFollow !== 'zoom';
  const previous = zoomWord;
  const last = output.classList.contains('playing') ? previous : null;
  zoomWord = zoomFrame.clientWidth ? nextWord ?? last : null;
  if (!zoomWord) {
    zoomSpans.clear();
    return zoomTrack.replaceChildren();
  }
  const slides = zoomSpans.has(previous) && zoomSpans.has(zoomWord);
  if (restyle || !zoomSpans.has(zoomWord)) fillZoom();
  else {
    for (const [word, span] of zoomSpans) {
      if (span.className === word.className) continue;
      span.className = word.className;
      copyStyle(span, word);
    }
  }
  zoomTrack.querySelector('.zoom-target')?.classList.remove('zoom-target');
  zoomSpans.get(zoomWord).parentElement.classList.toggle('zoom-target', !isFound(zoomWord));
  slideZoom(slides);
  if (previous && !slides && !reducedMotion.matches) zoomTrack.animate({ opacity: [0, 1] }, { duration: 250, easing: 'ease-out' });
}

let boxScroll = null;

function revealInBox(word) {
  boxScroll = null;
  let box = word?.parentElement;
  while (box && box !== output && box.scrollWidth <= box.clientWidth) box = box.parentElement;
  if (!box || box === output) return;
  const rect = word.getBoundingClientRect();
  const { left, width } = box.getBoundingClientRect();
  const scale = width / box.offsetWidth;
  const margin = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const wordLeft = box.scrollLeft + (rect.left - left) / scale;
  const wordRight = box.scrollLeft + (rect.right - left) / scale;
  const wanted = wordRight - wordLeft + 2 * margin > box.clientWidth ? wordLeft - margin : wordRight + margin - box.clientWidth;
  const target = Math.min(Math.max(wanted, 0), box.scrollWidth - box.clientWidth);
  if (Math.abs(target - box.scrollLeft) < 1) return;
  boxScroll = { box, target, scale };
  box.scrollTo({ left: target, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function boxPending() {
  const pending = boxScroll ? (boxScroll.box.scrollLeft - boxScroll.target) * boxScroll.scale : 0;
  if (Math.abs(pending) < 1) boxScroll = null;
  return pending;
}

function centerWord(rect, pending) {
  const frame = output.parentElement;
  if (!rect) {
    frame.style.setProperty('--fade-left', '0px');
    frame.style.setProperty('--fade-right', '0px');
    return output.style.removeProperty('--shift');
  }
  const current = parseFloat(getComputedStyle(output).translate) || 0;
  const shift = innerWidth / 2 - (rect.left + pending + rect.width / 2 - current);
  output.style.setProperty('--shift', `${shift}px`);
  frame.style.setProperty('--fade-left', shift < -1 ? '4rem' : '0px');
  frame.style.setProperty('--fade-right', shift > 1 ? '4rem' : '0px');
}

function placeUnderline() {
  const line = output.querySelector(':scope > .word-underline')
    ?? output.appendChild(Object.assign(document.createElement('div'), { className: 'word-underline' }));
  const rect = output.querySelector('.word.current')?.getClientRects()[0];
  const pending = boxPending();
  centerWord(rect, pending);
  if (!rect) return line.classList.remove('shown');
  const box = output.getBoundingClientRect();
  line.style.transform = `translate(${rect.left + pending - box.left}px, ${rect.bottom - box.top}px)`;
  line.style.width = `${rect.width}px`;
  line.classList.add('shown');
}

const collator = new Intl.Collator('fr', { numeric: true });
const AUTO_SCOPE = 'auto';
const SCOPES = {
  [AUTO_SCOPE]: { label: 'Auto', iconName: 'wand-magic-sparkles', hint: 'Une colonne cochée : Colonne. Plusieurs : Cellule, ou Ligne si une cellule dépasse 7 mots.' },
  cell: { label: 'Cellule', iconName: 'blur-cell', hint: 'Flouter des cellules entières, ligne par ligne.' },
  column: { label: 'Colonne', iconName: 'blur-column', hint: 'Flouter mot par mot, de haut en bas.' },
  row: { label: 'Ligne', iconName: 'blur-row', hint: 'Flouter mot par mot, de gauche à droite.' },
};
const icon = (name, size = 16) =>
  `<svg width="${size}" height="${size}" fill="currentColor" class="icon" aria-hidden="true"><use href="vendor/icons.svg#${name}"/></svg>`;

function roundButton(iconName, label, className = 'btn-sm btn-outline-primary btn-round') {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: `btn ${className}`, title: label, innerHTML: icon(iconName) });
  button.setAttribute('aria-label', label);
  return button;
}

function celebrate(element) {
  const { top, height } = element.getBoundingClientRect();
  const y = (top + height / 2) / innerHeight;
  for (const [x, angle] of [[0.05, 60], [0.95, 120]]) {
    confetti({ disableForReducedMotion: true, zIndex: 1100, angle, particleCount: 70, spread: 75, startVelocity: 60, origin: { x, y } });
  }
}

const isFound = (word) => word.classList.contains('found');
const isMissed = (word) => word.classList.contains('missed');
const nextToFind = (words) => words.find((word) => !isFound(word));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const NO_WORD = 'Aucun mot à flouter';
const tagButton = () => Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-outline-secondary', disabled: true });
const fadeTag = (tag, opacity) => {
  const frames = reducedMotion.matches ? [1, 1] : opacity;
  return tag.animate({ opacity: frames, scale: frames.map((value) => (value ? 1 : TAG_ZOOM)) }, { duration: TAG_FADE, easing: 'ease-in-out', fill: 'both' });
};
const fitTag = (tag) => {
  tag.style.fontSize = '';
  tag.classList.remove('wrap');
  const { clientWidth, scrollWidth } = tag;
  if (!clientWidth || scrollWidth <= clientWidth) return;
  const ratio = clientWidth / scrollWidth * 0.98;
  tag.style.fontSize = `${Math.max(ratio, TAG_FONT_MIN)}em`;
  tag.classList.toggle('wrap', ratio < TAG_FONT_MIN);
};
const WORD_STYLE = { '--word-color': 'color', '--word-font': 'fontFamily' };
const wordStyle = (word) => {
  const style = getComputedStyle(word.parentElement);
  return Object.values(WORD_STYLE).map((key) => style[key]);
};
const tagKey = (word) => (state.tagStyle ? JSON.stringify([word.textContent, ...wordStyle(word)]) : word.textContent);
const tagWords = new WeakMap();
const cellKey = (tag) => tagWords.get(tag) && tagKey(tagWords.get(tag));
const styleTag = (tag) => {
  const word = tagWords.get(tag);
  const style = word ? wordStyle(word) : [];
  Object.keys(WORD_STYLE).forEach((name, index) => tag.style.setProperty(name, style[index] ?? ''));
  fitTag(tag);
};
const setTag = (tag, word) => {
  for (const animation of tag.getAnimations()) animation.cancel();
  const text = word?.textContent ?? '';
  tagWords.set(tag, word);
  tag.textContent = text;
  tag.disabled = !text;
  styleTag(tag);
  if (text) fadeTag(tag, [0, 1]);
};

const zoneOf = (word) => {
  const block = blockOf.get(word);
  return block && block !== output ? block : word;
};

const unitOf = (word) => codeLineOf.get(word) ?? ((state.sentences && sentenceOf.get(word)) || zoneOf(word));

const groupOf = (zone) => {
  if (zone.matches('tr')) return zone.parentElement;
  return zone.matches('h1, h2, h3, h4, h5, h6') ? zone : output;
};

function rowLines(row) {
  const rects = [...row.querySelectorAll('.word')].map((word) => word.getClientRects()[0]).filter(Boolean).sort((a, b) => a.top - b.top);
  let lines = 0;
  let bottom = -Infinity;
  for (const rect of rects) {
    if (rect.top < bottom) continue;
    lines++;
    bottom = rect.bottom;
  }
  return Math.max(1, lines);
}

function chunkUnits(units, groupOfUnit, linesOf) {
  const chunks = [];
  let lines = 0;
  for (const unit of units) {
    const chunk = chunks.at(-1);
    const size = linesOf(unit);
    if (chunk && lines + size <= state.scrollLines && groupOfUnit(chunk[0]) === groupOfUnit(unit)) {
      chunk.push(unit);
      lines += size;
    } else {
      chunks.push([unit]);
      lines = size;
    }
  }
  return chunks;
}

function alignZone(word, words) {
  if (!word) return;
  const units = [];
  let own = null;
  for (const item of words) {
    const zone = zoneOf(item);
    const row = zone.matches('tr');
    const rect = item.getClientRects()[0];
    const last = units.at(-1);
    const sameUnit = last && groupOf(last.zone) === groupOf(zone) && (row ? last.zone === zone : !rect || rect.top < last.bottom);
    if (sameUnit) {
      if (!row) last.target = item;
      if (rect) last.bottom = Math.max(last.bottom, rect.bottom);
    } else {
      units.push({ zone, bottom: rect?.bottom ?? -Infinity, target: row ? zone : item });
    }
    if (item === word) own = units.at(-1);
  }
  if (!own) return scrollToEnd(word);
  const chunks = chunkUnits(units, (unit) => groupOf(unit.zone), (unit) => (unit.zone.matches('tr') ? rowLines(unit.zone) : 1));
  scrollToEnd(chunks.find((chunk) => chunk.includes(own)).at(-1).target);
}

function scrollToEnd(element) {
  const root = document.documentElement;
  const padding = parseFloat(getComputedStyle(root).scrollPaddingBottom) || 0;
  scrollTo({ top: scrollY + element.getBoundingClientRect().bottom - root.clientHeight + padding });
}

const SECOND_HALF = { name: 'Moitié 2', hint: '1 mot sur 2 flouté, à partir du 1er', why: 'L\'autre moitié à trouver', rule: { ...BLUR_DEFAULTS, blurEvery: 2 } };
const BLUR_PRESETS = [
  ...LEVELS,
  SECOND_HALF,
  { name: 'Mots en gras', hint: 'Mots en gras floutés', why: 'Retenir les mots clés', rule: { ...BLUR_DEFAULTS, blurBold: true } },
];
const STAR = 'star';
const presetOf = (index) => BLUR_PRESETS[index] ?? { name: 'Personnalisé', hint: 'Réglage personnalisé', why: 'Fait sur mesure', rule: state.customRule };
const currentPreset = () => {
  const current = effectiveRule(state);
  return BLUR_PRESETS.findIndex(({ rule }) => BLUR_KEYS.every((key) => current[key] === rule[key]));
};
const isLearning = () => !state.reciting && Boolean(LEVELS[currentPreset()]);

const span = (className, textContent = '') => Object.assign(document.createElement('span'), { className, textContent });

const upAndDown = (from, to) => [from, Object.assign(span('mx-1'), { innerHTML: `${icon('arrows-left-right', '1em')}<span class="visually-hidden"> à </span>` }), to];

const muted = (textContent) => span('fw-normal text-body-tertiary', textContent);

function levelTitle(preset, current) {
  const { name } = presetOf(preset);
  if (state.reciting) return span('badge rounded-pill d-inline-flex px-2 py-1 text-bg-success bg-opacity-100', 'Réciter');
  if (!LEVELS[preset]) return name;
  return infoTag('Apprendre', current > 0 ? upAndDown(LEVELS[0].name, name) : name, 'text-bg-warning bg-opacity-100', 'bg-secondary-subtle text-body');
}

function levelNumber(current) {
  if (state.reciting) return [muted('D\'une traite')];
  if (current === -1) return ['Perso'];
  return current === 0 ? [muted('Niveau '), '1'] : [muted('Niv. auto '), ...upAndDown(1, current + 1)];
}

function showReached(steps, count, level) {
  if (steps.childElementCount !== count) steps.replaceChildren(...Array.from({ length: count }, () => span('rounded-pill')));
  [...steps.children].forEach((step, index) => step.classList.toggle('reached', index <= level));
}

function levelBar(onPick) {
  let order = [];
  let current = 0;
  const bar = Object.assign(document.createElement('div'), { className: 'word-levels' });
  const [easier, harder] = [['Plus facile', -1, '−'], ['Plus dur', 1, '+']].map(([label, step, sign]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn word-levels-end', title: label, innerHTML: `<span aria-hidden="true">Aa</span><small aria-hidden="true">${sign}</small>` });
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => onPick(order[current + step]));
    return button;
  });
  const capsule = Object.assign(document.createElement('div'), { className: 'word-levels-capsule mx-2 text-center' });
  capsule.setAttribute('role', 'status');
  capsule.setAttribute('aria-atomic', 'true');
  const label = span('word-levels-label px-1 fw-normal overflow-hidden');
  const [number, share] = [span('px-1 text-truncate'), span('px-1 text-truncate')];
  const steps = Object.assign(document.createElement('div'), { className: 'word-levels-steps' });
  steps.setAttribute('aria-hidden', 'true');
  capsule.append(label, steps, number, share);
  bar.append(easier, capsule, harder);
  harder.insertAdjacentHTML('beforebegin', icon('star', 56));
  const star = harder.previousElementSibling;
  const show = (playable) => {
    const { reciting } = state;
    const preset = currentPreset();
    const zoned = zonedWords();
    order = [...usefulLevels(levelWords(zoned)), STAR];
    current = order.indexOf(reciting ? STAR : preset);
    if (zoned.length && LEVELS[preset] && current === -1) return onPick(0);
    const rate = blurRate(zoned.length, chosenWords(zoned).length);
    number.replaceChildren(...levelNumber(current));
    share.replaceChildren(muted('Flou '), `${rate} %`);
    showReached(steps, order.length, current);
    const lines = [levelTitle(preset, current), ...(reciting ? [] : [presetOf(preset).why])];
    const rows = (playable ? lines : [NO_WORD]).map((line) => {
      const row = span('text-truncate');
      row.append(line);
      return row;
    });
    if (label.textContent !== rows.map((row) => row.textContent).join('')) label.replaceChildren(...rows);
    label.classList.toggle('text-body-tertiary', playable);
    label.classList.toggle('text-danger', !playable);
    easier.disabled = current <= 0;
    harder.classList.toggle('d-none', reciting);
    star.classList.toggle('d-none', !reciting);
  };
  return { bar, show };
}

const BLUR_CONTROLS = '.blur-all, .block-blur, .table-check, .block-bar';

function addWordTags() {
  const tags = Object.assign(document.createElement('div'), { className: 'word-tags', hidden: true });
  const presets = Object.assign(document.createElement('div'), { className: 'word-setup' });
  const list = Object.assign(document.createElement('div'), { className: 'word-list' });
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Mots à cliquer dans l\'ordre du texte');
  let cells = [];
  new ResizeObserver(() => cells.forEach(fitTag)).observe(list);
  const tagShown = () => state.tagCount - TAG_FREE;
  const fading = (cell) => cell.classList.contains('right');
  const clearCell = (cell) => {
    cell.classList.remove('right');
    setTag(cell, null);
  };
  const take = (items) => items.splice(Math.floor(Math.random() * items.length), 1)[0];
  const free = () => cells.filter((cell) => !cell.textContent && !fading(cell));
  const occupied = () => cells.filter((cell) => cell.textContent && !fading(cell)).length;
  let started = false;
  const showTags = (words, avoid) => {
    for (const cell of cells) cell.classList.remove('wrong');
    const left = words.filter((word) => !isFound(word));
    const wanted = left.slice(0, tagShown()).map((word) => [tagKey(word), word]);
    const leftTexts = new Set(left.map((word) => word.textContent));
    const found = new Map(words.filter((word) => isFound(word) && !leftTexts.has(word.textContent)).map((word) => [tagKey(word), word]));
    const shown = new Set([avoid]);
    const decoys = [];
    for (const cell of cells) {
      const key = cellKey(cell);
      if (!key || fading(cell)) continue;
      const index = wanted.findIndex(([wantedKey]) => wantedKey === key);
      if (index !== -1) wanted.splice(index, 1);
      else if (found.has(key) && !shown.has(key)) decoys.push(cell);
      else clearCell(cell);
      shown.add(key);
    }
    for (const [key, word] of wanted) {
      if (!free().length) clearCell(decoys.length ? take(decoys) : cells.find(fading));
      setTag(take(free()), word);
      shown.add(key);
    }
    while ((occupied() > tagShown() || (!left.length && !free().length && !cells.some(fading))) && decoys.length) clearCell(take(decoys));
    const extra = left.length ? [...found].filter(([key]) => !shown.has(key)).map(([, word]) => word) : [];
    while (occupied() < tagShown() && extra.length && free().length) setTag(take(free()), take(extra));
    for (const cell of cells) cell.inert = !left.length || !started;
  };
  const clearBlur = roundButton('xmark', 'Arrêter et tout afficher');
  const alignButton = roundButton('crosshairs', 'Réaligner sur le mot à trouver');
  const goButton = Object.assign(document.createElement('button'), { type: 'button', className: 'btn word-go flex-column gap-1 px-0 w-100 h-100 fs-4 lh-1', innerHTML: `<span class="d-inline-flex align-items-center gap-2">${icon('rocket', 20)}<span class="go-text">Go</span></span><span class="go-pause"></span>` });
  const levels = levelBar((level) => (level === STAR ? pickStar() : applyPreset(level)));
  presets.append(levels.bar, goButton);
  let complete = false;
  const failed = new Set();
  const score = Object.assign(document.createElement('div'), { className: 'word-score', hidden: true, innerHTML: '<span class="visually-hidden"> des mots trouvés du premier coup</span>' });
  score.setAttribute('role', 'status');
  const progress = Object.assign(document.createElement('div'), { className: 'progress tags-progress' });
  const progressBar = Object.assign(document.createElement('div'), { className: 'progress-bar' });
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Avancement');
  progress.setAttribute('aria-valuemin', 0);
  progress.setAttribute('aria-valuemax', 100);
  progress.append(progressBar);
  const dots = Object.assign(document.createElement('div'), { className: 'level-dots position-absolute bottom-100 start-50 translate-middle-x gap-2 mb-1 px-2 py-1 rounded-pill pe-none', hidden: true });
  dots.setAttribute('aria-hidden', 'true');
  const blinkDots = () => {
    if (reducedMotion.matches) return;
    dots.animate({ '--back': ['var(--level)', 'var(--bs-body-bg)'], '--front': ['var(--bs-body-bg)', 'var(--level)'] }, { duration: DOTS_BLINK, iterations: 2 });
  };
  let shown = {};
  const showDots = (word) => {
    dots.hidden = !word;
    const { unit, level } = shown;
    shown = word ? { unit: unitOf(word), level: levelOf(word) } : {};
    if (!word) return;
    const zoned = zonedWords();
    const steps = usefulLevels(targetWords(zoned));
    showReached(dots, steps.length, steps.indexOf(shown.level));
    dots.classList.toggle('failed', zoned.some((item) => isMissed(item) && unitOf(item) === shown.unit));
    if (shown.unit !== unit || shown.level !== level) blinkDots();
  };
  const showStatus = (words) => {
    const ended = complete && started && words.length > 0;
    const playing = started && !ended;
    const perfect = !failed.size;
    output.classList.toggle('playing', started);
    for (const control of document.querySelectorAll(BLUR_CONTROLS)) control.inert = playing;
    presets.hidden = playing;
    list.hidden = !playing;
    goButton.disabled = !words.length;
    goButton.title = words.length ? '' : NO_WORD;
    alignButton.hidden = !playing;
    clearBlur.title = playing ? 'Revenir au choix du niveau' : 'Arrêter et tout afficher';
    clearBlur.querySelector('use').setAttribute('href', `vendor/icons.svg#${playing ? 'chevron-left' : 'xmark'}`);
    clearBlur.setAttribute('aria-label', clearBlur.title);
    const percent = progressOf(words);
    progressBar.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', percent);
    progress.classList.toggle('failed', !perfect);
    tags.classList.toggle('ended', ended);
    score.hidden = !ended;
    score.classList.toggle('failed', !perfect);
    if (ended) score.style.setProperty('--score', scoreRate(words.length, failed.size));
    showDots(playing && isLearning() && nextToFind(words));
    if (!playing) levels.show(words.length > 0);
  };
  const showGame = (words, avoid) => {
    showTags(words, avoid);
    showStatus(words);
    applyBlur(words);
    fitBar();
    alignZone(nextToFind(words), words);
  };
  const changeLevel = (word, words) => {
    const unit = unitOf(word);
    const own = words.filter((item) => unitOf(item) === unit);
    if (!isLearning() || !own.every(isFound)) return;
    const mistakes = own.filter(isMissed).length;
    const level = nextLevel(levelsByUnit(zonedWords()).get(unit), levelOf(word), mistakes);
    if (level === undefined) return;
    autoLevels.set(unit, level);
    for (const item of own) item.classList.remove('found', 'missed');
  };
  const restart = (align = started) => {
    if (complete) started = false;
    autoLevels.clear();
    const words = gameWords();
    for (const word of words) word.classList.remove('found', 'missed');
    cells = Array.from({ length: state.tagCount }, tagButton);
    list.replaceChildren(...cells);
    tags.style.setProperty('--tag-columns', state.tagCount / 2);
    failed.clear();
    complete = false;
    refresh();
    applyBlur();
    if (!align) return;
    fitBar();
    alignZone(words[0], words);
  };
  const refresh = () => {
    applyScopes();
    const words = gameWords();
    if (complete && !words.every(isFound)) return restart();
    const current = new Set(words);
    for (const word of output.querySelectorAll('.found, .missed')) if (!current.has(word)) word.classList.remove('found', 'missed');
    tags.hidden = !zonedWords().length;
    if (!words.length) {
      failed.clear();
      started = false;
    }
    tags.style.setProperty('--tag-chars', Math.max(0, ...words.map((word) => word.textContent.length)));
    showTags(words);
    showStatus(words);
  };
  alignButton.addEventListener('click', () => {
    const words = gameWords();
    const next = nextToFind(words);
    revealInBox(next);
    placeUnderline();
    alignZone(next, words);
  });
  clearBlur.addEventListener('click', () => {
    if (started && !complete) {
      started = false;
      return restart(true);
    }
    for (const element of output.querySelectorAll('.blurred-block, .blurred-column')) element.classList.remove('blurred-block', 'blurred-column');
    for (const th of output.querySelectorAll('.hidden-column')) setColumnHidden(th, false);
    for (const show of blurButtons) show();
    refresh();
    applyBlur();
    if (bandVisible()) scrollToText();
  });
  list.addEventListener('click', (event) => {
    const tag = event.target.closest('button');
    if (!cells.includes(tag)) return;
    const words = gameWords();
    const next = nextToFind(words);
    if (!next || cellKey(tag) !== tagKey(next)) {
      if (next) failed.add(next);
      next?.classList.add('missed');
      showZoom();
      tag.classList.add('wrong');
      showStatus(words);
      blinkDots();
      return;
    }
    next.classList.add('found');
    tag.disabled = true;
    tag.classList.add('right');
    fadeTag(tag, [1, 0]).finished.then(() => clearCell(tag), () => {});
    changeLevel(next, words);
    const left = gameWords();
    complete = left.every(isFound);
    showGame(left, cellKey(tag));
    if (complete && !failed.size) celebrate(tags);
  });
  goButton.addEventListener('click', () => {
    planBreak();
    if (complete) restart(false);
    started = true;
    showGame(gameWords());
  });
  const prepare = () => {
    started = false;
  };
  for (const button of [clearBlur, alignButton]) button.classList.add('tag-action');
  tags.append(zoomFrame, score, presets, list);
  return { tags, presets, progress, dots, refresh, restart, prepare, restyle: () => cells.forEach(styleTag), actions: [clearBlur, alignButton] };
}

const wordTags = addWordTags();
const goPause = wordTags.presets.querySelector('.go-pause');
const studyBar = studySection.querySelector('.fixed-bottom');
const pageBar = document.querySelector('main > .fixed-bottom');
const studyMenu = studyBar.querySelector('.bottom-menu');
studyMenu.prepend(wordTags.dots, wordTags.progress);
document.getElementById('toc-button').after(...wordTags.actions);
document.getElementById('controls').before(wordTags.tags);

const showTagStyle = () => wordTags.tags.classList.toggle('styled', state.tagStyle);
bindSwitch(document.getElementById('tag-style'), 'tagStyle', () => {
  showTagStyle();
  wordTags.refresh();
});
showTagStyle();

function fitBar() {
  document.documentElement.style.setProperty('--bar-height', `${studyBar.offsetHeight}px`);
}
new ResizeObserver(fitBar).observe(studyBar);

const topBar = document.getElementById('top-bar');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--header-height', `${topBar.offsetHeight}px`);
}).observe(topBar);

const isTableWrapper = (block) => block.matches('.table-card');
const blurClass = (block) => (isTableWrapper(block) ? 'blurred-column' : 'blurred-block');
const visibleColumns = (card) => [...card.querySelectorAll('thead th:not(.hidden-column, .row-check)')];
const blurTargets = (block) => (isTableWrapper(block) ? visibleColumns(block).filter((th) => !th.matches('.inactive-column')) : [block]);

function commonState(states) {
  const [first = 'false', ...others] = new Set(states);
  return others.length ? 'mixed' : first;
}

const blurState = ({ block }) => commonState(blurTargets(block).map((target) => String(target.classList.contains(blurClass(block)))));

const isBlockBlurred = (entry) => blurState(entry) === 'true';
const BLUR_ICONS = { true: 'square-check', mixed: 'square-minus', false: 'square-regular' };
const activeEntries = () => blockEntries.filter(({ button }) => !button.disabled);
const blurAllButton = Object.assign(document.createElement('button'), { type: 'button', className: 'blur-all ms-auto' });
document.querySelector('#study-top > .bar-inner').append(blurAllButton);

function showLabel(button, label) {
  button.title = label;
  button.setAttribute('aria-label', label);
}

function showPressed(button, pressed, label) {
  showLabel(button, label);
  button.setAttribute('aria-pressed', pressed);
}

function showCheck(button, pressed, label) {
  showPressed(button, pressed, label);
  button.innerHTML = icon(BLUR_ICONS[pressed]);
}

function showBlurAll() {
  const states = activeEntries().map(blurState);
  const pressed = commonState(states);
  const total = states.length;
  const count = states.filter((state) => state === 'true').length;
  blurAllButton.hidden = !total;
  showPressed(blurAllButton, pressed, `${pressed === 'true' ? 'Afficher tous les blocs en clair' : 'Flouter tous les blocs'} (${count} sur ${total} floutés)`);
  blurAllButton.innerHTML = `<span><span class="d-none d-sm-inline">Tout flouter </span>(${count}/${total})</span>${icon(BLUR_ICONS[pressed], 16)}`;
}

blurAllButton.addEventListener('click', () => {
  const entries = activeEntries();
  const blurred = !entries.every(isBlockBlurred);
  setBlocksBlur(entries, blurred);
  lastEntry = null;
  blockBlurDone();
});

function setBlocksBlur(entries, blurred) {
  const changed = entries.filter((entry) => blurState(entry) !== String(blurred));
  for (const { block } of changed) for (const target of blurTargets(block)) target.classList.toggle(blurClass(block), blurred);
  for (const entry of changed) entry.show();
  showBlurAll();
}

function setBlockBlur(entry, blurred) {
  if (blurState(entry) === String(blurred)) return;
  setBlocksBlur([entry], blurred);
  applyScopes();
  applyBlur();
}

function blockBlurDone(checked) {
  wordTags.prepare();
  wordTags.refresh();
  applyBlur();
  fitBar();
  if (checked?.getBoundingClientRect().bottom > document.documentElement.clientHeight - studyBar.offsetHeight) scrollToEnd(checked);
}

const tableOptions = document.getElementById('table-options');
const tableOptionsBody = document.getElementById('table-options-body');
let openTable = null;
document.getElementById('table-reset').addEventListener('click', () => openTable.reset());

const tableLink = document.getElementById('table-link');
const tableLinkInput = tableLink.querySelector('input');
const sameTables = (table) => tableEntries.filter((entry) => entry !== table && entry.key === table.key);
let sharingTable = false;

function showTableLink() {
  const count = sameTables(openTable).length;
  const linked = linkedTables.has(openTable.key);
  const { classList } = tableLinkInput.parentElement;
  tableLink.hidden = !count;
  tableLinkInput.checked = linked;
  classList.toggle('bg-warning-subtle', linked);
  classList.toggle('text-warning-emphasis', linked);
  classList.toggle('bg-body-secondary', !linked);
  tableLink.querySelector('span').textContent = count > 1 ? `Appliquer aux ${count} tableaux similaires` : 'Appliquer au tableau similaire';
}

function shareTable(table, reorder = false) {
  if (sharingTable || !linkedTables.has(table.key)) return;
  const settings = table.getSettings();
  const others = sameTables(table).filter((entry) => reorder || JSON.stringify(entry.getSettings()) !== JSON.stringify(settings));
  if (!others.length) return;
  sharingTable = true;
  for (const entry of others) entry.applySettings(settings, reorder);
  sharingTable = false;
  reblur();
}

tableLinkInput.addEventListener('change', () => {
  const linked = tableLinkInput.checked;
  linkedTables[linked ? 'add' : 'delete'](openTable.key);
  for (const entry of [openTable, ...sameTables(openTable)]) entry.showLinked(linked);
  showTableLink();
  shareTable(openTable);
});

const showOpenTable = (open) => openTable.button.setAttribute('aria-expanded', open);
const revealTable = () => {
  if (openTable.card.getBoundingClientRect().bottom > tableOptions.getBoundingClientRect().top) openTable.card.scrollIntoView();
};
const closeTableOptions = () => bootstrap.Offcanvas.getInstance(tableOptions)?.hide();
tableOptions.addEventListener('shown.bs.offcanvas', revealTable);
tableOptions.addEventListener('hide.bs.offcanvas', () => {
  showOpenTable(false);
  if (tableOptions.contains(document.activeElement)) openTable.button.focus({ preventScroll: true });
});

function toggleTableOptions(target) {
  const shown = document.querySelector('.offcanvas.show');
  if (shown === tableOptions && openTable.button === target.button) return closeTableOptions();
  if (openTable) showOpenTable(false);
  openTable = target;
  tableOptionsBody.replaceChildren(target.panel);
  showOpenTable(true);
  showTableLink();
  if (shown === tableOptions) return revealTable();
  if (shown) bootstrap.Offcanvas.getInstance(shown).hide();
  bootstrap.Offcanvas.getOrCreateInstance(tableOptions).show();
}

const stopGame = () => {
  wordTags.prepare();
  wordTags.restart();
};

function leaveResult({ target }) {
  if (output.classList.contains('playing') && target.closest(`${BLUR_CONTROLS}, #table-reset, #table-link, #table-options-body`)) stopGame();
}
for (const root of [topBar, studySection, tableOptions]) {
  for (const type of ['pointerdown', 'click', 'change']) root.addEventListener(type, leaveResult, true);
}

function entryAt(x, y) {
  let element = document.elementFromPoint(x, y);
  while (element && !entryOf.has(element)) element = element.parentElement;
  return entryOf.get(element);
}

function addBlockBlurButton(block) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'block-blur me-1' });
  const name = isTableWrapper(block) ? 'tableau' : 'bloc';
  const show = () => {
    const pressed = blurState({ block });
    showCheck(button, pressed, pressed === 'true' ? `Afficher le ${name} en clair` : `Flouter le ${name}`);
    button.disabled = !blurTargets(block).length;
  };
  const entry = { block, button, show };
  button.addEventListener('click', (event) => {
    if (event.detail) return;
    setBlockBlur(entry, !isBlockBlurred(entry));
    lastEntry = entry;
    blockBlurDone(button);
  });
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (event.shiftKey && lastEntry) {
      const [from, to] = [blockEntries.indexOf(lastEntry), blockEntries.indexOf(entry)].sort((a, b) => a - b);
      const blurred = isBlockBlurred(lastEntry);
      setBlocksBlur(blockEntries.slice(from, to + 1), blurred);
      lastEntry = entry;
      blockBlurDone(button);
      return;
    }
    const blurred = !isBlockBlurred(entry);
    setBlockBlur(entry, blurred);
    lastEntry = entry;
    const { left, width } = button.getBoundingClientRect();
    let last = entry;
    const move = ({ clientY }) => {
      const other = entryAt(left + width / 2, clientY);
      if (!other) return;
      setBlockBlur(other, blurred);
      last = other;
    };
    button.setPointerCapture(event.pointerId);
    button.addEventListener('pointermove', move);
    button.addEventListener('lostpointercapture', () => {
      button.removeEventListener('pointermove', move);
      blockBlurDone(last.button);
    }, { once: true });
  });
  show();
  blurButtons.push(show);
  blockEntries.push(entry);
  entryOf.set(block, entry).set(button, entry);
  if (isTableWrapper(block)) block.querySelector('th:last-child .column-checks').append(button);
  else if (block.tagName === 'PRE') block.before(button);
  else block.prepend(button);
  return entry;
}

function placeTableBlur(card) {
  visibleColumns(card).at(-1).querySelector('.column-checks').append(card.querySelector('.block-blur'));
}

function setColumnHidden(th, hidden) {
  if (th.classList.contains('hidden-column') === hidden) return;
  th.classList.toggle('hidden-column', hidden);
  for (const row of th.closest('table').tBodies[0].rows) row.cells[th.cellIndex]?.classList.toggle('hidden-cell', hidden);
  placeTableBlur(th.closest('.table-card'));
  remeasure();
}

function swapItems(items, index, step) {
  const [item, other] = [items[index], items[index + step]];
  if (item && other) item[step > 0 ? 'before' : 'after'](other);
}

function tableCheck() {
  return Object.assign(document.createElement('button'), { type: 'button', className: 'table-check position-relative d-inline-flex align-middle border-0 bg-transparent p-0' });
}

function checkbox(label, onChange) {
  const input = Object.assign(document.createElement('input'), { type: 'checkbox', className: 'form-check-input' });
  input.setAttribute('aria-label', label);
  input.addEventListener('change', onChange);
  return input;
}

function addColumnControls(th, name, showColumns) {
  const blurred = () => th.classList.contains('blurred-column');
  const hidden = () => th.classList.contains('hidden-column');
  const active = () => !th.classList.contains('inactive-column');
  const toggleBlur = (checked) => {
    th.classList.toggle('blurred-column');
    blockBlurDone(checked);
    showColumns();
  };
  const button = tableCheck();
  button.addEventListener('click', () => toggleBlur(th));
  const checks = Object.assign(document.createElement('span'), { className: 'column-checks d-inline-flex align-items-center align-middle ms-1' });
  checks.append(button);
  th.append(checks);

  const activeInput = checkbox(`Activer la colonne ${name}`, () => {
    if (blurred()) toggleBlur();
    th.classList.toggle('inactive-column');
    showColumns();
  });
  const visibleInput = checkbox(`Afficher la colonne ${name}`, () => {
    if (blurred()) toggleBlur();
    setColumnHidden(th, !hidden());
    showColumns();
  });
  const row = document.createElement('tr');
  row.append(...[name, activeInput, visibleInput].map((content, index) => {
    const cell = Object.assign(document.createElement('td'), { className: index ? 'text-center' : 'w-100' });
    cell.append(content);
    return cell;
  }));

  const show = () => {
    showCheck(button, blurred(), `${blurred() ? 'Afficher en clair' : 'Flouter'} la colonne ${name}`);
    for (const { cells } of th.closest('table').tBodies[0].rows) cells[th.cellIndex]?.classList.toggle('blurred-cell', blurred());
    button.classList.toggle('d-none', !active());
    const card = th.closest('.table-card');
    const targets = blurTargets(card);
    const lastActive = targets.length === 1 && targets[0] === th;
    activeInput.checked = active();
    activeInput.disabled = lastActive;
    activeInput.title = lastActive ? 'Garder au moins une colonne active' : '';
    visibleInput.checked = !hidden();
    visibleInput.disabled = lastActive || (!hidden() && visibleColumns(card).length === 1);
    visibleInput.title = visibleInput.disabled ? `Garder au moins une colonne ${lastActive ? 'active' : 'visible'}` : '';
  };
  return { row, show };
}

function columnTable(rows) {
  const table = Object.assign(document.createElement('table'), {
    className: 'table table-sm align-middle mb-0',
    innerHTML: '<thead><tr><th scope="col" class="bg-body-secondary border-0 px-2">Colonne</th></tr></thead><tbody></tbody>',
  });
  const [body] = table.tBodies;
  body.append(...rows);
  const shows = [['Active', 'Activer'], ['Visible', 'Afficher']].map(([title, action], index) => {
    const inputs = () => [...body.rows].map((row) => row.cells[index + 1].querySelector('input'));
    const all = checkbox(`${action} toutes les colonnes`, () => {
      const wanted = all.checked;
      for (const input of inputs()) if (input.checked !== wanted) input.click();
      show();
    });
    const th = Object.assign(document.createElement('th'), { scope: 'col', className: 'bg-body-secondary border-0 px-2 text-center' });
    const label = Object.assign(document.createElement('label'), { className: 'd-flex flex-column align-items-center gap-1' });
    label.append(title, all);
    th.append(label);
    table.tHead.rows[0].append(th);
    const show = () => {
      const state = commonState(inputs().map((input) => String(input.checked)));
      all.checked = state === 'true';
      all.indeterminate = state === 'mixed';
      all.disabled = inputs().every((input) => input.disabled);
    };
    return show;
  });
  return { columnList: table, showAll: () => shows.forEach((show) => show()) };
}

function linePicker(element, count, showLines) {
  let start = null;
  let picked = false;
  const linesButton = roundButton('list-check', 'Choisir des lignes', 'btn-sm btn-round');

  const showRange = () => {
    const [from, to] = [Number(element.dataset.blurFrom), Number(element.dataset.blurTo)];
    const partial = from > 1 || to < count;
    const showLine = (button, line) => {
      const inRange = line >= from && line <= to;
      showCheck(button, picked && inRange, `${start ? 'Aller jusqu\'à' : 'Commencer à'} la ligne ${line}`);
      return inRange;
    };
    showLines({ partial, picked, showLine });
    const picking = element.classList.contains('picking');
    showLabel(linesButton, picking ? 'Annuler le choix des lignes' : 'Choisir des lignes');
    linesButton.innerHTML = icon(picking ? 'xmark' : 'list-check');
    linesButton.classList.toggle('btn-primary', picking);
  };
  const setRange = (from, to) => {
    element.dataset.blurFrom = from;
    element.dataset.blurTo = to;
    showRange();
  };
  const resetRange = (checked = false) => {
    start = null;
    picked = checked;
    setRange(1, count);
  };
  const pickLine = (line) => {
    const first = start ?? line;
    start = start ? null : line;
    picked = true;
    setRange(Math.min(first, line), Math.max(first, line));
    reblur();
  };

  linesButton.addEventListener('click', () => {
    element.classList.toggle('picking');
    resetRange();
    remeasure();
    reblur();
  });
  return { linesButtons: count > 1 ? [linesButton] : [], showRange, resetRange, pickLine };
}

function addRowPicker(table, rows) {
  const addCheck = (row, tagName, onClick) => {
    const cell = Object.assign(document.createElement(tagName), { className: 'row-check' });
    const button = tableCheck();
    button.addEventListener('click', onClick);
    cell.append(button);
    row.prepend(cell);
    return button;
  };
  const picker = linePicker(table, rows.length, ({ partial, picked, showLine }) => {
    [...table.tBodies[0].rows].forEach((row, index) => {
      row.classList.toggle('out-of-range', !showLine(row.querySelector('.row-check > button'), index + 1));
    });
    const pressed = partial ? 'mixed' : String(picked);
    showCheck(headButton, pressed, `${pressed === 'true' ? 'Décocher' : 'Cocher'} toutes les lignes`);
  });
  const headButton = addCheck(table.tHead.rows[0], 'th', () => {
    picker.resetRange(headButton.getAttribute('aria-pressed') !== 'true');
    reblur();
  });
  for (const row of rows) addCheck(row, 'td', () => picker.pickLine(row.sectionRowIndex + 1));
  picker.resetRange();
  return picker;
}

function tableMark(innerHTML = '') {
  const mark = Object.assign(document.createElement('span'), { className: 'table-mark align-self-center lh-1', innerHTML });
  mark.setAttribute('role', 'img');
  return mark;
}

function scopePicker(table, showOptions) {
  const scopeButtons = Object.entries(SCOPES).map(([scope, { label, iconName }]) => {
    const button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'btn btn-outline-primary d-flex align-items-center justify-content-center gap-1 gap-sm-2 px-1 px-sm-2',
      innerHTML: `${icon(iconName)}${label}`,
    });
    button.addEventListener('click', () => {
      setScope(scope);
      reblur();
    });
    return { scope, button };
  });
  const scopeHint = Object.assign(document.createElement('div'), { className: 'small text-body-secondary mt-1' });
  const setScope = (current) => {
    table.dataset.scopeChoice = current;
    scopeHint.textContent = SCOPES[current].hint;
    for (const { scope, button } of scopeButtons) {
      button.classList.toggle('active', scope === current);
      button.setAttribute('aria-pressed', scope === current);
    }
    showOptions();
  };
  const scopeMark = tableMark();
  const applyScope = (counts) => {
    const { scopeChoice } = table.dataset;
    const auto = scopeChoice === AUTO_SCOPE;
    const columns = table.querySelectorAll('.blurred-column').length;
    const scope = auto ? autoScope(columns, counts) : scopeChoice;
    table.dataset.blurScope = scope;
    const { label, iconName } = SCOPES[scopeChoice];
    const applied = auto && columns ? SCOPES[scope] : null;
    scopeMark.innerHTML = icon(iconName) + (applied ? icon(applied.iconName) : '');
    showLabel(scopeMark, `Effet de flou : ${label}${applied ? ` (${applied.label})` : ''}`);
  };
  const scopeGroup = Object.assign(document.createElement('div'), { className: 'btn-group w-100' });
  scopeGroup.setAttribute('role', 'group');
  scopeGroup.setAttribute('aria-label', 'Effet de flou');
  scopeGroup.append(...scopeButtons.map(({ button }) => button));
  const scopeField = document.createElement('div');
  scopeField.append(Object.assign(document.createElement('div'), { className: 'mb-1', textContent: 'Effet de flou' }), scopeGroup, scopeHint);
  return { scopeField, scopeMark, setScope, applyScope };
}

function orderPicker(table, { headers, names, original, showRange, showOptions, onReorder }) {
  let descending = false;
  const orderSelect = Object.assign(document.createElement('select'), { className: 'form-select' });
  orderSelect.append(new Option('Ordre d\'origine', 'none'), new Option('Mélangé', 'shuffle'));
  const columnOptions = names.map((name, column) => new Option(name, column));
  const orderLabel = Object.assign(document.createElement('label'), { className: 'flex-grow-1' });
  orderLabel.append(Object.assign(document.createElement('span'), { className: 'd-block mb-1', textContent: 'Ordonner par' }), orderSelect);
  const orderButton = roundButton('shuffle', 'Mélanger à nouveau', 'btn-outline-primary btn-round form-select-round');
  const orderField = Object.assign(document.createElement('div'), { className: 'd-flex align-items-end gap-1' });
  orderField.append(orderLabel, orderButton);

  const withinRange = (reorder) => {
    const [from, to] = [table.dataset.blurFrom - 1, Number(table.dataset.blurTo)];
    return [...original.slice(0, from), ...reorder(original.slice(from, to)), ...original.slice(to)];
  };
  const orderedRows = (order) => {
    if (order === 'none') return original;
    if (order === 'shuffle') return withinRange(shuffle);
    const cell = (row) => row.cells[headers[order].cellIndex]?.textContent.trim() ?? '';
    const sign = descending ? -1 : 1;
    return withinRange((rows) => rows.sort((a, b) => sign * collator.compare(cell(a), cell(b))));
  };
  const getOrder = () => ({ order: orderSelect.value, descending });
  const setOrder = (order, reverse = false) => {
    descending = reverse;
    table.tBodies[0].append(...orderedRows(order));
    showRange();
    orderSelect.value = order;
    const shuffled = order === 'shuffle';
    orderButton.hidden = order === 'none';
    showLabel(orderButton, shuffled ? 'Mélanger à nouveau' : 'Inverser l\'ordre');
    orderButton.innerHTML = icon(shuffled ? 'shuffle' : `arrow-down-${descending ? 'z-a' : 'a-z'}`);
    headers.forEach((th, column) => {
      if (String(column) === order) th.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    });
    showOptions();
  };
  const showColumnOptions = () => {
    columnOptions.sort((a, b) => headers[a.value].cellIndex - headers[b.value].cellIndex);
    columnOptions.forEach((option, index) => {
      option.textContent = `${index + 1}. ${names[option.value]}`;
    });
    const order = orderSelect.value;
    orderSelect.append(...columnOptions);
    orderSelect.value = order;
  };
  orderSelect.addEventListener('change', () => {
    setOrder(orderSelect.value);
    reblur();
  });
  orderButton.addEventListener('click', () => {
    setOrder(orderSelect.value, orderSelect.value !== 'shuffle' && !descending);
    onReorder();
    reblur();
  });
  return { orderField, getOrder, setOrder, showColumnOptions };
}

function columnPicker({ headers, names, columnRows, tableRows, onOrder }) {
  const { columnList, showAll } = columnTable(columnRows);
  const [columnBody] = columnList.tBodies;
  const columnOrder = () => [...headers.keys()].sort((a, b) => headers[a].cellIndex - headers[b].cellIndex);
  const orderColumns = (order) => {
    const positions = order.map((column) => headers[column].cellIndex);
    for (const row of tableRows) row.append(...positions.map((position) => row.cells[position]).filter(Boolean));
    columnBody.append(...order.map((column) => columnRows[column]));
    onOrder();
  };
  const moveColumn = (index, step) => {
    swapItems(columnBody.rows, index, step);
    for (const { cells } of tableRows) swapItems(cells, index + 1, step);
    onOrder();
    reblur();
  };
  columnRows.forEach((row, column) => row.cells[0].prepend(dragHandle(columnBody, names[column], 'btn-sm me-1', moveColumn)));
  const reverseButton = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-sm btn-outline-primary d-flex align-items-center gap-2 mt-2 ms-auto', innerHTML: `${icon('sort')}Inverser l'ordre des colonnes` });
  reverseButton.addEventListener('click', () => {
    const inactive = (column) => headers[column].classList.contains('inactive-column');
    const order = columnOrder();
    const reversed = order.filter((column) => !inactive(column)).reverse();
    orderColumns(order.map((column) => (inactive(column) ? column : reversed.shift())));
    reblur();
  });
  const columnsField = Object.assign(document.createElement('div'), { className: 'col-lg-6 pe-lg-4' });
  columnsField.append(columnList, reverseButton);
  return { columnsField, columnOrder, orderColumns, showAll };
}

function addTableControls(table, wrapper) {
  const body = table.tBodies[0];
  const headers = [...(table.tHead?.rows[0]?.cells ?? [])];
  if (!body || !headers.length) return;
  const original = [...body.rows];
  const names = headers.map((th, column) => th.textContent.trim() || `Colonne ${column + 1}`);
  headers.forEach((th, column) => th.classList.toggle('inactive-column', state.disableNumbers && names[column] === '#'));
  const tableEntry = { key: JSON.stringify(names), card: wrapper };
  let initialSettings = null;
  const columnShows = [];
  const showColumns = () => {
    for (const show of columnShows) show();
  };
  const columns = headers.map((th, column) => addColumnControls(th, names[column], showColumns));
  const { linesButtons, showRange, resetRange } = addRowPicker(table, original);

  const optionsButton = roundButton('sliders', 'Réglages du tableau', 'btn-sm btn-round');
  const resetButton = roundButton('rotate-left', 'Réinitialiser le tableau', 'btn-sm btn-round');
  resetButton.addEventListener('click', () => {
    reset();
    optionsButton.focus();
  });
  const linkMark = Object.assign(tableMark(icon('link')), { hidden: true });
  showLabel(linkMark, 'Tableau lié aux tableaux similaires');
  const showLinked = (linked) => {
    linkMark.hidden = !linked;
    showLabel(resetButton, linked ? 'Réinitialiser les tableaux liés' : 'Réinitialiser le tableau');
  };
  const showOptions = () => {
    const changed = initialSettings !== null && JSON.stringify(getSettings()) !== JSON.stringify(initialSettings);
    showLabel(optionsButton, `Réglages du tableau${changed ? ' (modifiés)' : ''}`);
    optionsButton.classList.toggle('btn-primary', changed);
    resetButton.hidden = !changed;
    shareTable(tableEntry);
  };

  const onReorder = () => shareTable(tableEntry, true);
  const { orderField, getOrder, setOrder, showColumnOptions } = orderPicker(table, { headers, names, original, showRange, showOptions, onReorder });
  const { scopeField, scopeMark, setScope, applyScope } = scopePicker(table, showOptions);
  setScope(AUTO_SCOPE);

  const columnRows = columns.map(({ row }) => row);
  const onOrder = () => {
    placeTableBlur(wrapper);
    showColumnOptions();
    showOptions();
  };
  const { columnsField, columnOrder, orderColumns, showAll } = columnPicker({ headers, names, columnRows, tableRows: [table.tHead.rows[0], ...original], onOrder });
  const settings = Object.assign(document.createElement('div'), { className: 'col-lg-6 ps-lg-4 d-flex flex-column gap-3' });
  settings.append(orderField, scopeField);
  const panel = Object.assign(document.createElement('div'), { className: 'row g-3' });
  panel.append(columnsField, settings);

  const getSettings = () => ({
    ...getOrder(),
    scope: table.dataset.scopeChoice,
    columns: columnOrder().map((column) => {
      const { classList } = headers[column];
      return { column, inactive: classList.contains('inactive-column'), hidden: classList.contains('hidden-column') };
    }),
  });
  const applySettings = (settings, reorder = false) => {
    const { order, descending } = getOrder();
    for (const th of headers) setColumnHidden(th, false);
    orderColumns(settings.columns.map(({ column }) => column));
    for (const { column, inactive, hidden } of settings.columns) {
      headers[column].classList.toggle('inactive-column', inactive);
      if (inactive || hidden) headers[column].classList.remove('blurred-column');
      setColumnHidden(headers[column], hidden);
    }
    if (reorder || settings.order !== order || settings.descending !== descending) setOrder(settings.order, settings.descending);
    setScope(settings.scope);
    showColumns();
  };
  initialSettings = getSettings();
  const reset = () => {
    resetRange();
    applySettings(initialSettings);
    reblur();
  };
  tableEntries.push(Object.assign(tableEntry, { table, applyScope, button: optionsButton, panel, reset, getSettings, applySettings, showLinked }));
  optionsButton.setAttribute('aria-controls', 'table-options');
  optionsButton.setAttribute('aria-expanded', false);
  optionsButton.addEventListener('click', () => toggleTableOptions(tableEntry));

  addBar(table.parentElement, linkMark, scopeMark, resetButton, ...linesButtons, optionsButton);
  const entry = addBlockBlurButton(wrapper);
  columnShows.push(...columns.map(({ show }) => show), showAll, entry.show, showBlurAll, showOptions);
  entry.show = showColumns;
  blurButtons.push(showColumns);
  for (const { show } of columns) show();
  showAll();
  setOrder('none');
  onOrder();
}

function reblur() {
  wordTags.refresh();
  applyBlur();
}

function addBar(before, ...buttons) {
  const bar = Object.assign(document.createElement('div'), { className: 'block-bar d-flex justify-content-end gap-2 me-3 mb-1' });
  bar.append(...buttons);
  before.before(bar);
}

function addCodeBar(pre) {
  const count = pre.textContent.replace(/\n$/, '').split('\n').length;
  const buttons = range(1, count).map(tableCheck);
  const { linesButtons, resetRange, pickLine } = linePicker(pre, count, ({ partial, showLine }) => {
    buttons.forEach((button, index) => showLine(button, index + 1));
    pre.style.setProperty('--from', pre.dataset.blurFrom - 1);
    pre.style.setProperty('--to', pre.dataset.blurTo);
    pre.classList.toggle('partial', partial);
  });
  buttons.forEach((button, index) => button.addEventListener('click', () => pickLine(index + 1)));
  const checks = Object.assign(document.createElement('span'), { className: 'code-checks' });
  checks.append(...buttons);
  pre.prepend(checks);
  resetRange();
  pre.dataset.numbers = range(1, count).join('\n');
  if (linesButtons.length) addBar(pre, ...linesButtons);
}

function renderMarkdown(target) {
  target.innerHTML = DOMPurify.sanitize(marked.parse(cardBody(currentText()), { breaks: state.lines }), { FORBID_TAGS: ['a'] });
  for (const code of target.querySelectorAll('pre code[class*="language-"]')) hljs.highlightElement(code);
  for (const table of target.querySelectorAll('table')) {
    table.classList.add('table', 'mb-0');
    const card = Object.assign(document.createElement('div'), { className: 'table-card mx-auto mb-4' });
    const scroller = Object.assign(document.createElement('div'), { className: 'table-responsive' });
    table.replaceWith(card);
    card.append(scroller);
    scroller.append(table);
  }
}

let renderedKey;
const renderKey = () => JSON.stringify([currentText(), state.source, ...RENDER_KEYS.map((key) => state[key])]);

const emptyState = document.getElementById('empty-state');
const studyHead = [document.getElementById('study-top'), studySection.querySelector('.text-info-tags')];
const blurDemo = document.getElementById('blur-demo');
const DEMO_ORDER = ['Flouter', 'poèmes', 'chansons', 'Leçons', 'retrouver', 'mémoriser'];
const demoWords = [...blurDemo.querySelectorAll('span')].sort((a, b) => DEMO_ORDER.indexOf(a.textContent) - DEMO_ORDER.indexOf(b.textContent));
const DEMO_WORD_DELAY = 1200;
const DEMO_CLEAR_DELAY = 2000;
let demoTimer;

function stepDemo() {
  if (!blurDemo.checkVisibility()) return;
  const next = demoWords.find((word) => !word.classList.contains('blurred'));
  if (!next) return startDemo();
  next.classList.add('blurred');
  demoTimer = setTimeout(stepDemo, DEMO_WORD_DELAY);
}

function startDemo() {
  clearTimeout(demoTimer);
  for (const word of demoWords) word.classList.remove('blurred');
  demoTimer = setTimeout(stepDemo, DEMO_CLEAR_DELAY);
}

const resume = document.getElementById('resume');
const resumeList = document.getElementById('resume-list');

function remember({ source, slot }) {
  const others = state.recent.filter((entry) => entry.source !== source || (source === 'custom' && entry.slot !== slot));
  state.recent = [{ source, slot }, ...others].slice(0, RECENT_COUNT);
}

function updateSlots(follow) {
  state.slot = follow(state.slot);
  for (const entry of state.recent) entry.slot = follow(entry.slot);
  state.recent = state.recent.filter(({ source, slot }) => source !== 'custom' || slot);
}

function showResume() {
  const entries = state.recent.filter(({ source, slot }) => source !== 'custom' || !isSlotEmpty(slot));
  resume.hidden = !entries.length;
  resumeList.replaceChildren(...entries.map(({ source, slot }) => (
    source === 'custom' ? customItem(slot, () => selectSource('custom', slot)) : exampleItem(source)
  )));
}

function splitSentences(block) {
  const sentences = [[]];
  let gap = '';
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest(SENTENCE_UNITS) !== block) continue;
    const word = node.parentElement.closest('.word');
    if (!word) {
      gap += node.data;
      continue;
    }
    if (SENTENCE_END.test(gap) && sentences.at(-1).length) sentences.push([]);
    gap = '';
    sentences.at(-1).push(word);
  }
  return sentences;
}

function splitStanzas() {
  const verses = Map.groupBy(words.filter((word) => blockOf.get(word)?.matches(VERSE)), (word) => blockOf.get(word));
  return [...Map.groupBy(verses.values(), ([word]) => blockOf.get(word).parentElement).values()];
}

function joinUnits(units, groups) {
  units.forEach((unit, index) => {
    const [first] = units[groups.indexOf(groups[index])];
    for (const word of unit) sentenceOf.set(word, first);
  });
}

function groupSentences() {
  sentenceOf = new Map();
  for (const block of new Set(blockOf.values())) {
    if (!block?.matches(SENTENCE_UNITS) || block.matches(VERSE) || block.closest('table')) continue;
    const sentences = splitSentences(block);
    joinUnits(sentences, sentenceGroups(sentences.map((sentence) => sentence.length), SENTENCE_MIN_WORDS));
  }
  for (const stanza of splitStanzas()) joinUnits(stanza, pairGroups(stanza.length));
}

function render() {
  closeTableOptions();
  startDemo();
  showResume();
  renderedKey = renderKey();
  naturalWidths = null;
  const empty = !currentText().trim();
  emptyState.hidden = !empty;
  output.hidden = empty;
  for (const element of studyHead) element.classList.toggle('d-none', empty);
  renderMarkdown(output);
  blurButtons = [];
  blockEntries = [];
  tableEntries = [];
  linkedTables.clear();
  entryOf = new Map();
  lastEntry = null;
  for (const table of output.querySelectorAll('table')) addTableControls(table, table.closest('.table-card'));
  for (const entry of tableEntries.filter((table) => sameTables(table).length)) {
    linkedTables.add(entry.key);
    entry.showLinked(true);
  }
  for (const pre of output.querySelectorAll('pre')) addCodeBar(pre);
  wrapWords(output);
  if (state.lines) wrapLines(output);
  words = [...output.querySelectorAll('.word')].filter((word) => !(state.excludeComments && word.closest('.hljs-comment')) && !(state.excludeHeadings && word.closest('h1, h2, h3, h4, h5, h6')));
  wordSet = new Set(words);
  codeLineOf = new Map();
  let codeLine = 0;
  for (const pre of output.querySelectorAll('pre')) {
    codeLine++;
    pre.dataset.lineOffset = codeLine - 1;
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const word = walker.currentNode.parentElement.closest('.word');
      if (word) codeLineOf.set(word, codeLine);
      else codeLine += walker.currentNode.data.split('\n').length - 1;
    }
  }
  blockOf = new Map(words.map((word) => [word, word.closest('.line, pre') ?? word.parentElement.closest(BLOCK_SELECTOR)]));
  groupSentences();
  for (const block of new Set(blockOf.values())) {
    if (block && block !== output && !block.closest('table')) addBlockBlurButton(block);
  }
  blockEntries.sort((a, b) => (a.button.compareDocumentPosition(b.button) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  showBlurAll();
  blurButtons.push(showBlurAll);
  updateAutoZoom();
  stopGame();
  showToc();
  showLinesNotice();
  showLinesToggle();
  showMathToggle();
}

const linesNotice = document.getElementById('lines-notice');
let linesKeptText;

function showLinesNotice() {
  linesNotice.hidden = state.source !== 'custom' || !state.lines || !currentText().trim() || linesKeptText === currentText();
}

document.getElementById('lines-off').addEventListener('click', () => {
  lines.checked = false;
  lines.dispatchEvent(new Event('change'));
});

document.getElementById('lines-keep').addEventListener('click', () => {
  linesKeptText = currentText();
  showLinesNotice();
});

const toc = document.getElementById('toc');
const tocButton = document.getElementById('toc-button');
const tocList = document.getElementById('toc-list');
let tocTarget;

function showToc() {
  const headings = [...output.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  const topLevel = Math.min(...headings.map((heading) => Number(heading.tagName[1])));
  tocButton.hidden = headings.length < 2;
  tocList.replaceChildren(...headings.map((heading) => {
    const link = Object.assign(document.createElement('a'), { href: '#', className: 'd-block py-1 text-decoration-none', textContent: heading.textContent.trim() });
    link.style.paddingLeft = `${Number(heading.tagName[1]) - topLevel}rem`;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      tocTarget = heading;
      bootstrap.Offcanvas.getInstance(toc)?.hide();
    });
    const item = document.createElement('li');
    item.append(link);
    return item;
  }));
}

toc.addEventListener('hidden.bs.offcanvas', () => {
  tocTarget?.scrollIntoView();
  tocTarget = null;
});

function showMode() {
  closeTableOptions();
  for (const section of [editSection, studySection, methodSection]) section.hidden = section.id !== state.mode;
  (studySection.hidden ? pageBar : studyBar).append(sessionBand);
  if (state.mode === 'edit') fitText();
  else if (renderKey() !== renderedKey) render();
  else {
    startDemo();
    showResume();
    updateAutoZoom();
    stopGame();
  }
  scrollToText('instant');
}

function setMode(mode) {
  state.mode = mode;
  save();
  showMode();
}

const lines = document.getElementById('lines');

function selectSource(key, slot = 0) {
  if (currentText().trim()) remember(state);
  state.source = key;
  state.slot = slot;
  if (examples[state.source]) state.lines = examples[state.source].lines;
  lines.checked = state.lines;
  if (state.mode === 'method' || (key !== 'custom' && state.mode === 'edit')) state.mode = 'study';
  studySection.hidden = true;
  save();
  showSource();
  showMode();
  bootstrap.Offcanvas.getInstance(library)?.hide();
}

bindSwitch(lines, 'lines', render);

const linesToggle = document.getElementById('lines-toggle');
function showLinesToggle() {
  linesToggle.checked = state.lines;
}
linesToggle.addEventListener('change', () => {
  lines.checked = linesToggle.checked;
  lines.dispatchEvent(new Event('change'));
});

const highlightButton = document.getElementById('highlight');
const highlightItems = Object.entries(HIGHLIGHT_LABELS).map(([color, label]) => {
  const item = Object.assign(document.createElement('button'), { type: 'button', className: 'dropdown-item d-flex align-items-center gap-2' });
  const swatch = Object.assign(document.createElement('span'), { className: 'highlight-swatch rounded-circle' });
  swatch.dataset.highlight = color;
  item.append(swatch, label);
  item.addEventListener('click', () => setHighlight({ highlight: true, highlightColor: color }));
  document.getElementById('highlight-colors').appendChild(document.createElement('li')).append(item);
  return [item, color];
});

function setHighlight(changes) {
  Object.assign(state, changes);
  save();
  showHighlight();
}

function showHighlight() {
  if (state.highlight) document.documentElement.dataset.highlight = state.highlightColor;
  else delete document.documentElement.dataset.highlight;
  highlightButton.setAttribute('aria-pressed', state.highlight);
  highlightButton.nextElementSibling.dataset.highlight = state.highlightColor;
  for (const [item, color] of highlightItems) {
    item.classList.toggle('fw-bold', color === state.highlightColor);
    item.setAttribute('aria-current', color === state.highlightColor);
  }
}
highlightButton.addEventListener('click', () => setHighlight({ highlight: !state.highlight }));
showHighlight();

const sessionBand = document.getElementById('session');
const sessionFill = document.getElementById('session-fill');
const sessionLine = document.getElementById('session-line');
const sessionMessages = sessionBand.querySelectorAll('.session-message');
const sessionStart = document.getElementById('session-start');
const sessionStop = document.getElementById('session-stop');
const sessionConfirm = document.getElementById('session-confirm');
const sessionContinue = document.getElementById('session-continue');
let session = null;

const durationLabel = (minutes) => `${minutes} min`;
const sessionItems = SESSION_MINUTES.map((minutes) => {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'dropdown-item', textContent: minutes ? durationLabel(minutes) : 'Pas de pause' });
  button.addEventListener('click', () => setSessionMinutes(minutes));
  const item = document.createElement('li');
  item.append(button);
  document.getElementById('session-menu').append(item);
  return [button, minutes];
});

function setSessionMinutes(minutes) {
  state.sessionMinutes = minutes;
  save();
  showSessionMinutes();
  showIdle();
}

function showSessionMinutes() {
  document.getElementById('session-minutes').textContent = state.sessionMinutes ? durationLabel(state.sessionMinutes) : 'Choisir';
  sessionStart.hidden = !state.sessionMinutes;
  for (const [button, minutes] of sessionItems) {
    button.classList.toggle('active', minutes === state.sessionMinutes);
    button.setAttribute('aria-current', minutes === state.sessionMinutes);
  }
}
showSessionMinutes();

function showBand(message, rate, status, left = state.sessionMinutes && durationLabel(state.sessionMinutes)) {
  const ended = status === 'ended';
  sessionBand.dataset.status = status;
  sessionMessages[0].setAttribute('aria-live', ended ? 'polite' : 'off');
  for (const element of sessionMessages) element.textContent = message;
  for (const element of [sessionFill, sessionLine]) element.style.clipPath = `inset(0 ${100 - rate}% 0 0)`;
  sessionStop.title = ended ? 'Pause ! Fermer le message' : 'Faire ma pause';
  sessionStop.setAttribute('aria-label', sessionStop.title);
  goPause.textContent = left ? `avec pause dans ${left}` : '';
}

const showIdle = () => showBand(state.sessionMinutes ? 'Je fais une pause dans' : 'Je ne fais pas de pause', 0, 'idle');
showIdle();

function showSession() {
  const now = Date.now();
  const time = sessionTime(session.end, session.duration, now);
  if (!time.seconds) return stopSession();
  session.lastMinute = time.minutes === 1;
  if (session.lastMinute) document.body.classList.remove('bars-hidden');
  const left = leftLabel(time);
  const elapsed = session.duration / 1000 - time.seconds;
  const dots = reducedMotion.matches || time.seconds <= LAST_SECONDS ? '' : '.'.repeat(elapsed % 4);
  showBand(`Pause dans ${left}${dots}`, sessionTime(session.end, session.duration, now + SESSION_TICK).rate, 'running', left);
}

function planBreak() {
  if (!session && state.sessionMinutes) startSession();
}

function startSession() {
  const duration = state.sessionMinutes * 60000;
  const timer = { duration, end: Date.now() + duration };
  saveSession(timer);
  runSession(timer);
  bootstrap.Toast.getInstance(pasteToast)?.hide();
}

function runSession({ duration, end }) {
  session = { duration, end, ticker: setInterval(showSession, SESSION_TICK) };
  showBand('', sessionTime(end, duration, Date.now()).rate, 'running');
  getComputedStyle(sessionFill).clipPath;
  showSession();
}

function saveSession(timer) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(timer));
  } catch {}
}

function resumeSession() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    saved = null;
  }
  if (saved?.duration > 0 && SESSION_MINUTES.includes(saved.duration / 60000) && Number.isFinite(saved.end)) runSession(saved);
}

function stopSession() {
  saveSession({ duration: session.duration, end: Date.now() });
  clearInterval(session.ticker);
  session = null;
  showConfirm(false);
  showBand('C\'est l\'heure de la pause !', 100, 'ended');
}

addEventListener('beforeunload', (event) => {
  const inGame = !studySection.hidden && output.classList.contains('playing') && !wordTags.tags.classList.contains('ended');
  if (inGame) event.preventDefault();
});

sessionStart.addEventListener('click', startSession);

const confirmCopy = sessionConfirm.cloneNode(true);
for (const element of [confirmCopy, ...confirmCopy.querySelectorAll('[id]')]) element.removeAttribute('id');
confirmCopy.inert = true;
confirmCopy.classList.add('invisible');
confirmCopy.firstElementChild.classList.add('visible');
sessionFill.firstElementChild.append(confirmCopy);

function showConfirm(asking) {
  for (const element of [sessionConfirm, confirmCopy]) element.hidden = !asking;
  sessionStop.hidden = asking;
}

function askStop(asking) {
  showConfirm(asking);
  (asking ? sessionContinue : sessionStop).focus();
}

sessionStop.addEventListener('click', () => {
  if (session) return askStop(true);
  saveSession(null);
  showIdle();
});
sessionContinue.addEventListener('click', () => askStop(false));
document.getElementById('session-end').addEventListener('click', () => {
  stopSession();
  sessionStop.focus();
});
sessionConfirm.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') askStop(false);
});

viewStudy.addEventListener('click', () => setMode('study'));

const tagCount = document.getElementById('tag-count');
for (const count of TAG_COUNTS) {
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'tag-count', id: `tag-count-${count}`, value: count, className: 'btn-check' });
  const label = Object.assign(document.createElement('label'), { htmlFor: input.id, title: `${count} cases`, className: 'btn btn-outline-primary rounded-3 w-100 h-100 d-flex justify-content-center align-items-center p-3' });
  const grid = Object.assign(document.createElement('span'), { className: 'tag-count-grid' });
  grid.style.setProperty('--tag-columns', count / 2);
  grid.append(...Array.from({ length: count }, (_, index) => Object.assign(document.createElement('span'), { className: index >= count - TAG_FREE ? 'free' : '' })));
  label.append(grid, Object.assign(document.createElement('span'), { className: 'visually-hidden', textContent: `${count} cases` }));
  const col = Object.assign(document.createElement('div'), { className: 'col-6 col-md-3' });
  col.append(input, label);
  tagCount.append(col);
}

function showTagGrid() {
  tagCount.querySelector(`[value="${state.tagCount}"]`).checked = true;
}

tagCount.addEventListener('change', () => {
  state.tagCount = Number(tagCount.querySelector(':checked').value);
  save();
  wordTags.restart();
});

const scrollLines = document.getElementById('scroll-lines');
scrollLines.append(...SCROLL_VALUES.map((value) => new Option(value)));
scrollLines.addEventListener('change', () => {
  state.scrollLines = Number(scrollLines.value);
  save();
  showScrollSteps();
});

function showRuleValue(select, off = false) {
  const value = select.closest('tr').querySelector('.rule-value');
  value.textContent = off ? 'N' : select.selectedOptions[0].text;
  value.closest('td').classList.toggle('text-body-tertiary', off);
  value.classList.toggle('text-primary', !off);
  value.classList.toggle('fw-semibold', !off);
}

function showScrollSteps() {
  scrollLines.value = state.scrollLines;
  showRuleValue(scrollLines);
  wordFollow.value = state.wordFollow;
  const zoom = state.wordFollow === 'zoom';
  output.classList.toggle('slide', state.wordFollow === 'text');
  output.classList.toggle('zoomed', zoom);
  placeUnderline();
  showZoom();
}

const wordFollow = document.getElementById('word-follow');
wordFollow.addEventListener('change', () => {
  state.wordFollow = wordFollow.value;
  save();
  showScrollSteps();
});

bindSwitch(document.getElementById('exclude-comments'), 'excludeComments', render);
bindSwitch(document.getElementById('code-lines'), 'codeLines', wordTags.restart);
bindSwitch(document.getElementById('exclude-headings'), 'excludeHeadings', render);
bindSwitch(document.getElementById('disable-numbers'), 'disableNumbers', render);
const excludeMath = document.getElementById('exclude-math');
bindSwitch(excludeMath, 'excludeMath', render);

const mathToggle = document.getElementById('math-toggle');
function showMathToggle() {
  mathToggle.checked = !state.excludeMath;
}
mathToggle.addEventListener('change', () => {
  excludeMath.checked = !mathToggle.checked;
  excludeMath.dispatchEvent(new Event('change'));
});

const blurSelects = Object.fromEntries(Object.keys(BLUR_OPTIONS).map((key) => [key, document.getElementById(key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))]));
const blurInvert = document.getElementById('blur-invert');
const blurAll = document.getElementById('blur-all');
const blurSelection = document.getElementById('blur-selection');
const blurPreview = document.getElementById('blur-preview');
const PREVIEW_BOLD = ['chat', 'gris', 'canapé', '2019', 'souris'];
blurPreview.append(...wordSegments(
  'Le vieux chat gris dort 14 heures par jour sur le canapé du salon : depuis 2019, il ne chasse plus ! Et la souris ? Elle grignote ses 3 miettes… « Tranquille », dit-elle.',
).map(({ segment, isWordLike }) => (isWordLike
  ? Object.assign(document.createElement('span'), { className: PREVIEW_BOLD.includes(segment) ? 'fw-bold' : '', textContent: segment })
  : segment)));
const previewWords = [...blurPreview.children];
for (const [key, select] of Object.entries(blurSelects)) {
  const label = BLUR_OPTIONS[key] === marginValues
    ? (value) => (value ? `${value + 1}ème` : '1er')
    : (value) => (value ? value : '—');
  select.append(...BLUR_OPTIONS[key].map((value) => new Option(label(value), value)));
}

const updateRule = (changes) => {
  Object.assign(state, changes);
  save();
  showBlurRule();
  wordTags.restart();
};
const applyPreset = (index) => updateRule({ ...presetOf(index).rule, reciting: false });
const pickStar = () => updateRule({ ...LEVELS.at(-1).rule, reciting: true });
const blurPresets = document.getElementById('blur-presets');
const presetInputs = [...BLUR_PRESETS.keys(), -1].map((index) => {
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'blur-preset', id: `blur-preset-${index === -1 ? 'custom' : index}`, className: 'btn-check' });
  const button = Object.assign(document.createElement('label'), { htmlFor: input.id, className: 'btn btn-outline-primary word-preset w-100 h-100 d-flex align-items-center justify-content-center', title: presetOf(index).hint });
  button.append(presetOf(index).name);
  const col = Object.assign(document.createElement('div'), { className: 'col-6 col-md-4' });
  col.append(input, button);
  if (presetOf(index) === SECOND_HALF) blurPresets.lastElementChild.before(col);
  else blurPresets.append(col);
  input.addEventListener('change', () => applyPreset(index));
  return input;
});

const optionsButton = Object.assign(document.createElement('button'), { type: 'button', className: 'btn word-go word-options px-0 w-100 h-100 fs-4 lh-1', title: 'Options', innerHTML: `${icon('gear', 20)}<span class="go-text">Options</span>` });
const customDot = Object.assign(document.createElement('span'), { className: 'custom-dot position-absolute top-0 start-100 translate-middle rounded-circle' });
customDot.append(Object.assign(document.createElement('span'), { className: 'visually-hidden', textContent: presetOf(-1).hint }));
optionsButton.append(customDot);
optionsButton.dataset.bsToggle = 'offcanvas';
optionsButton.dataset.bsTarget = '#options';
optionsButton.setAttribute('aria-controls', 'options');
wordTags.presets.lastElementChild.before(optionsButton);

bindSwitch(document.getElementById('tag-all'), 'tagAll', wordTags.restart);
bindSwitch(document.getElementById('sentences'), 'sentences', wordTags.restart);

function showBlurRule() {
  const preset = currentPreset();
  if (preset === -1) state.customRule = Object.fromEntries(BLUR_KEYS.map((key) => [key, state[key]]));
  for (const input of presetInputs) input.checked = !state.reciting && input === presetInputs.at(preset);
  presetInputs.at(-1).disabled = !state.customRule;
  customDot.hidden = preset !== -1;
  for (const [key, input] of Object.entries(blurSelects)) {
    input.value = state[key];
    showRuleValue(input, !state[key] && BLUR_OPTIONS[key] !== marginValues);
  }
  blurInvert.checked = state.blurInvert;
  blurAll.checked = state.blurAll;
  blurSelection.hidden = state.blurAll;
  blurInvert.disabled = !canInvert(state);
  const texts = previewWords.map((word) => word.textContent);
  const flags = masked(texts, state, texts.map((text) => PREVIEW_BOLD.includes(text)));
  previewWords.forEach((word, index) => word.classList.toggle('blurred', flags[index]));
}

for (const input of [...Object.values(blurSelects), blurInvert, blurAll]) {
  input.addEventListener('change', () => {
    const values = Object.fromEntries(Object.entries(blurSelects).map(([key, field]) => [key, Number(field.value)]));
    updateRule({ ...values, blurInvert: blurInvert.checked, blurAll: blurAll.checked, blurBold: false, reciting: false });
  });
}

const IMPORT_MAX_SIZE = 1024 * 1024;
const importFile = document.getElementById('import-file');
document.getElementById('import').addEventListener('click', () => importFile.click());
document.getElementById('home').addEventListener('click', goHome);

function goHome() {
  selectSource('custom');
  setMode('study');
}

importFile.addEventListener('change', async () => {
  const [file] = importFile.files;
  importFile.value = '';
  if (!file) return;
  if (file.size > IMPORT_MAX_SIZE) {
    alert('Fichier trop volumineux : 1 Mo maximum.');
    return;
  }
  const { slot } = state;
  if (!confirmReplace(slot, 'le contenu du fichier')) return;
  fillSlot(slot, await file.text(), file.name);
  save();
  showSource();
});

document.getElementById('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([currentText()], { type: 'text/markdown' }));
  Object.assign(document.createElement('a'), { href: url, download: `${sourceName().replace(/\.(txt|md)$/i, '')}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url));
});

deleteButton.addEventListener('click', () => deleteCard(state.slot));

function deleteCard(slot, ask = !isSlotEmpty(slot)) {
  const title = firstLine(state.cards[slot - 1].text);
  const shortTitle = title.length > 60 ? `${title.slice(0, 60).trim()}…` : title;
  if (ask && !confirm(`Supprimer la fiche ${slot}${title && ` « ${shortTitle} »`} ? Son contenu sera perdu.`)) return;
  const isCurrent = state.source === 'custom' && state.slot === slot;
  state.cards.splice(slot - 1, 1);
  updateSlots((value) => (value === slot ? 0 : value - (value > slot)));
  if (isCurrent) state.mode = 'study';
  save();
  if (!isCurrent) {
    showSlots();
    return showResume();
  }
  showSource();
  showMode();
}

const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');
async function copyWithToast(content, success, failure) {
  try {
    await navigator.clipboard.writeText(content);
  } catch {
    alert(failure);
    return;
  }
  toastMessage.textContent = success;
  bootstrap.Toast.getOrCreateInstance(toast).show();
}

async function readClipboard(onDenied) {
  let copied;
  try {
    copied = await navigator.clipboard.readText();
  } catch {
    alert('Presse-papiers inaccessible : coller le texte à la main dans une fiche.');
    onDenied();
    return '';
  }
  copied = copied.replace(/\r\n/g, '\n');
  if (!copied.trim()) alert('Presse-papiers vide : copier d\'abord un texte.');
  else if (copied === askPrompt.value) alert('Le texte copié est encore la demande : copier d\'abord la réponse de l\'IA.');
  else if (copied.length > IMPORT_MAX_SIZE) alert('Texte trop long : 1 Mo maximum.');
  else return unwrapMarkdown(copied);
  return '';
}

const askAi = document.getElementById('ask-ai');
const askForm = document.getElementById('ask-ai-form');
const askPrompt = document.getElementById('ask-ai-prompt');
const askView = document.getElementById('ask-ai-view');
const askOpen = document.getElementById('ask-ai-open');
const askUrlError = document.getElementById('ask-ai-url-error');
let promptExpanded = false;

function showPrompt() {
  askPrompt.value = cardPrompt(Object.fromEntries(new FormData(askForm)));
  document.getElementById('ask-ai-copy').disabled = !askPrompt.value;
  const { subject, url, kind } = askForm.elements;
  document.getElementById('ask-ai-url-label').textContent = `Lien vers ${kind.value === 'poem' ? 'le texte' : 'une page pour vérifier'} (facultatif)`;
  for (const field of [subject, url]) field.nextElementSibling.hidden = !field.value;
  askOpen.href = webUrl(url.value);
  askOpen.hidden = !webUrl(url.value);
  askUrlError.hidden ||= !url.value.trim() || Boolean(webUrl(url.value));
  showPromptSize();
}

function showPromptSize() {
  const expanded = promptExpanded && Boolean(askPrompt.value);
  askView.hidden = !askPrompt.value;
  askView.textContent = expanded ? 'Réduire' : 'Tout voir';
  askView.setAttribute('aria-expanded', expanded);
  askPrompt.classList.toggle('prompt-preview', !expanded && Boolean(askPrompt.value));
  if (expanded) return fitHeight(askPrompt);
  askPrompt.style.height = '';
  askPrompt.scrollTop = 0;
}

askView.addEventListener('click', () => {
  promptExpanded = !promptExpanded;
  showPromptSize();
});

for (const [name, key] of [['kind', 'askKind'], ['level', 'askLevel']]) {
  const field = askForm.elements[name];
  field.value = state[key];
  field.addEventListener('change', () => {
    state[key] = field.value;
    save();
  });
}
askForm.addEventListener('input', showPrompt);
for (const field of [askForm.elements.subject, askForm.elements.url]) {
  field.nextElementSibling.addEventListener('click', () => {
    field.value = '';
    showPrompt();
    field.focus();
  });
}
askForm.elements.url.addEventListener('change', ({ target }) => {
  askUrlError.hidden = !target.value.trim() || Boolean(webUrl(target.value));
});
askForm.addEventListener('submit', (event) => {
  event.preventDefault();
  copyWithToast(askPrompt.value, 'Demande copiée', 'Impossible de copier la demande.');
});
askAi.addEventListener('shown.bs.modal', () => askForm.elements.subject.focus());
showPrompt();

function showMethodTab(name) {
  const tab = document.getElementById(`method-${name}-tab`);
  bootstrap.Tab.getOrCreateInstance(tab).show();
  return tab;
}

document.getElementById('method-open').addEventListener('click', () => {
  setMode('method');
  showMethodTab('phases');
});
document.getElementById('method-tips-open').addEventListener('click', () => showMethodTab('tips').focus());
document.getElementById('method-try').addEventListener('click', () => selectSource('leCorbeauEtLeRenard'));
methodSection.addEventListener('shown.bs.tab', () => scrollToText('instant'));

const pasteToast = document.getElementById('paste-toast');
let pasted = null;

document.getElementById('paste-undo').addEventListener('click', () => {
  bootstrap.Toast.getInstance(pasteToast).hide();
  const index = state.cards.indexOf(pasted.card);
  if (index >= 0) deleteCard(index + 1, pasted.card.text !== pasted.text);
});

for (const button of document.querySelectorAll('.paste-card')) {
  button.addEventListener('click', async () => {
    const closeAskAi = () => bootstrap.Modal.getInstance(askAi)?.hide();
    const copied = await readClipboard(() => {
      closeAskAi();
      if (!addButton.disabled) addButton.click();
    });
    if (!copied) return;
    closeAskAi();
    const count = state.cards.length;
    createCard({ text: copied, fileName: '' }, 'le texte copié', 'study');
    if (state.cards.length === count) return;
    pasted = { card: custom(), text: custom().text };
    bootstrap.Toast.getOrCreateInstance(pasteToast).show();
  });
}

document.getElementById('paste').addEventListener('click', async () => {
  const copied = await readClipboard(() => text.focus());
  if (!copied || !confirmReplace(state.slot, 'le texte copié')) return;
  fillSlot(state.slot, copied, '');
  save();
  showSource();
});

copyButton.addEventListener('click', () => copyWithToast(currentText(), 'Texte copié', 'Impossible de copier le texte.'));

shareButton.addEventListener('click', async () => {
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ title: sourceName(), url });
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  await copyWithToast(url, 'Lien copié', 'Impossible de copier le lien.');
});

output.addEventListener('scroll', () => placeUnderline(), true);

text.addEventListener('input', () => {
  fitText();
  custom().text = text.value;
  if (!custom().text) custom().fileName = '';
  showEditor();
  showCustomItem(state.slot);
  showTextInfo();
  save();
});

const THEMES = [null, 'dark', 'light'];
const THEME_LABELS = { auto: 'Thème : automatique', dark: 'Thème : sombre', light: 'Thème : clair' };
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const themeButtons = document.querySelectorAll('.theme-toggle');
const codeDark = document.getElementById('code-dark');
const themeColor = document.querySelector('meta[name="theme-color"]');

function setColorTheme(theme) {
  document.documentElement.dataset.bsTheme = theme;
  codeDark.disabled = theme !== 'dark';
  themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--bs-body-bg').trim();
}

function showTheme() {
  const mode = state.theme ?? 'auto';
  document.documentElement.dataset.theme = mode;
  setColorTheme(state.theme ?? (systemDark.matches ? 'dark' : 'light'));
  for (const button of themeButtons) {
    button.title = THEME_LABELS[mode];
    button.setAttribute('aria-label', THEME_LABELS[mode]);
  }
  wordTags.restyle();
  showZoom(true);
}

for (const button of themeButtons) {
  button.addEventListener('click', () => {
    state.theme = THEMES[(THEMES.indexOf(state.theme) + 1) % THEMES.length];
    save();
    showTheme();
  });
}
systemDark.addEventListener('change', showTheme);
addEventListener('beforeprint', () => setColorTheme('light'));
addEventListener('afterprint', showTheme);
document.getElementById('print').addEventListener('click', () => print());

const fontSelect = document.getElementById('font');
const relayout = () => {
  updateAutoZoom();
  wordTags.restyle();
};

function remeasure() {
  naturalWidths = null;
  relayout();
}

function showFont() {
  naturalWidths = null;
  document.documentElement.dataset.font = state.font;
  fontSelect.value = state.font;
}

fontSelect.addEventListener('change', () => {
  state.font = fontSelect.value;
  save();
  showFont();
  relayout();
});
document.fonts.addEventListener('loadingdone', remeasure);

const textSmaller = document.getElementById('text-smaller');
const textLarger = document.getElementById('text-larger');
const textSizeValue = document.getElementById('text-size-value');
const autoSizeInput = document.getElementById('auto-size');
const barTextSmaller = document.getElementById('bar-text-smaller');
const barTextLarger = document.getElementById('bar-text-larger');
const barTextSize = document.getElementById('bar-text-size');
const barAutoSizeInput = document.getElementById('bar-auto-size');
const autoMinSelect = document.getElementById('auto-min');
const autoMinMobileSelect = document.getElementById('auto-min-mobile');
const mobileWidth = matchMedia('(max-width: 575.98px)');
const autoMaxSelect = document.getElementById('auto-max');
const tableAutoInput = document.getElementById('table-auto');
bindSwitch(tableAutoInput, 'tableAuto', relayout);
const siteSmaller = document.getElementById('site-smaller');
const siteLarger = document.getElementById('site-larger');
const siteReset = document.getElementById('site-reset');
const siteSizeValue = document.getElementById('site-size-value');

for (const [select, key, values] of [[autoMinSelect, 'autoMin', AUTO_MAX_VALUES], [autoMinMobileSelect, 'autoMinMobile', AUTO_MAX_VALUES], [autoMaxSelect, 'autoMax', AUTO_MAX_VALUES]]) {
  select.append(...values.map((value) => new Option(`${value} %`, value)));
  select.addEventListener('change', () => {
    state[key] = Number(select.value);
    save();
    updateAutoZoom();
  });
}

bindReset('reset-sizes', 'Réinitialiser les réglages de taille du texte ?', SIZE_RESET, relayout);

let autoZoom = 1;

let tableZooms = new Map();
let naturalWidths = null;

function measureNaturalWidths() {
  output.style.setProperty('--text-zoom', 1);
  const tables = [...output.querySelectorAll(':scope > .table-card')];
  for (const table of tables) table.style.removeProperty('--table-zoom');
  const top = scrollY;
  output.classList.add('measuring');
  const width = (element) => element.getBoundingClientRect().width;
  const blocks = [...output.children].filter((child) => !child.matches('.word-underline, .block-bar') && !tables.includes(child));
  const text = Math.max(0, ...blocks.map(width));
  const tableWidths = new Map(tables.map((table) => [table, width(table)]));
  output.classList.remove('measuring');
  scrollTo({ top, behavior: 'instant' });
  return { text, tables: tableWidths };
}

function updateAutoZoom() {
  if (!naturalWidths && !studySection.hidden) naturalWidths = measureNaturalWidths();
  const { text = 0, tables = new Map() } = naturalWidths ?? {};
  const { paddingLeft, paddingRight } = getComputedStyle(output);
  const available = output.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  const fit = (size, max, min = 100) => Math.min(max, Math.max(min, size && available > size ? Math.floor(available / size * 100) : 100)) / 100;
  autoZoom = fit(state.tableAuto ? text : Math.max(text, ...tables.values()), state.autoMax, mobileWidth.matches ? state.autoMinMobile : state.autoMin);
  tableZooms = new Map([...tables].map(([table, size]) => [table, state.tableAuto ? fit(size, state.autoMax) : null]));
  showTextSize();
}

function showTextSize() {
  const auto = state.autoSize;
  const zoom = auto ? autoZoom : state.textSize / 100;
  for (const element of [output, blurAllButton]) element.style.setProperty('--text-zoom', zoom);
  for (const [table, zoom] of tableZooms) {
    if (auto && zoom) table.style.setProperty('--table-zoom', zoom);
    else table.style.removeProperty('--table-zoom');
  }
  fitTableLines();
  tableAutoInput.checked = state.tableAuto;
  tableAutoInput.closest('tr').hidden = !auto;
  textSizeValue.textContent = auto ? `${Math.round(autoZoom * 100)} % (auto)` : `${state.textSize} %`;
  autoSizeInput.checked = auto;
  barAutoSizeInput.checked = auto;
  placeUnderline();
  showZoom(true);
  const size = auto ? Math.round(autoZoom * 100) : state.textSize;
  barTextSize.textContent = `${size} %`;
  for (const button of [textSmaller, barTextSmaller]) button.disabled = size <= SIZE_LIMITS.textSize[0];
  for (const button of [textLarger, barTextLarger]) button.disabled = size >= SIZE_LIMITS.textSize[1];
  autoMinSelect.value = state.autoMin;
  autoMinSelect.closest('tr').hidden = !auto;
  autoMinMobileSelect.value = state.autoMinMobile;
  autoMinMobileSelect.closest('tr').hidden = !auto;
  autoMaxSelect.value = state.autoMax;
  autoMaxSelect.closest('tr').hidden = !auto;
}

function cellLines(cell) {
  const range = document.createRange();
  range.selectNodeContents(cell);
  const tops = [...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => rect.top).sort((a, b) => a - b);
  return tops.filter((top, index) => index === 0 || top - tops[index - 1] > 2).length;
}

function fitTableLines() {
  for (const [wrapper, size] of naturalWidths?.tables ?? []) {
    const table = wrapper.querySelector('table');
    table.style.removeProperty('min-width');
    if (!mobileWidth.matches) continue;
    const cells = [...table.querySelectorAll('td, th')];
    for (let step = 1; step <= 10 && cells.some((cell) => cellLines(cell) > MAX_CELL_LINES); step++) {
      table.style.minWidth = `${size * step / 10}px`;
    }
  }
}

bindSwitch(autoSizeInput, 'autoSize', showTextSize);
bindSwitch(barAutoSizeInput, 'autoSize', showTextSize);

function showSiteSize() {
  naturalWidths = null;
  document.documentElement.style.fontSize = `${state.siteSize}%`;
  siteSizeValue.textContent = `${state.siteSize} %`;
  siteSmaller.disabled = state.siteSize <= SIZE_LIMITS.siteSize[0];
  siteLarger.disabled = state.siteSize >= SIZE_LIMITS.siteSize[1];
  siteReset.disabled = state.siteSize === DEFAULTS.siteSize;
}

function stepSize(key, delta) {
  const [min, max] = SIZE_LIMITS[key];
  let value = state[key] + delta;
  if (key === 'textSize' && state.autoSize) {
    const zoom = Math.round(autoZoom * 100) / SIZE_STEP;
    value = (delta < 0 ? Math.ceil(zoom) - 1 : Math.floor(zoom) + 1) * SIZE_STEP;
    state.autoSize = false;
  }
  state[key] = Math.min(max, Math.max(min, value));
  save();
  if (key === 'siteSize') showSiteSize();
  relayout();
}

siteSmaller.addEventListener('click', () => stepSize('siteSize', -SIZE_STEP));
siteLarger.addEventListener('click', () => stepSize('siteSize', SIZE_STEP));
siteReset.addEventListener('click', () => stepSize('siteSize', DEFAULTS.siteSize - state.siteSize));
for (const button of [textSmaller, barTextSmaller]) button.addEventListener('click', () => stepSize('textSize', -SIZE_STEP));
for (const button of [textLarger, barTextLarger]) button.addEventListener('click', () => stepSize('textSize', SIZE_STEP));
const scrollTops = document.querySelectorAll('.scroll-top');
const scrollBottoms = document.querySelectorAll('.scroll-bottom');
let scrollIdle;

function showScrollJumps(top, bottom) {
  for (const button of scrollTops) button.classList.toggle('visible', top);
  for (const button of scrollBottoms) button.classList.toggle('visible', bottom);
}

let atTextTop = true;
const scrollButton = document.getElementById('scroll-jump-bar');
let scrollDown = true;
let lastScrollY = scrollY;
let barsY = scrollY;

function showScrollButton(down) {
  if (down === scrollDown) return;
  scrollDown = down;
  const label = down ? 'Aller à la fin du texte' : 'Aller au début du texte';
  scrollButton.title = label;
  scrollButton.setAttribute('aria-label', label);
  scrollButton.innerHTML = icon(down ? 'chevron-down' : 'chevron-up');
}

function fitScrollButton() {
  scrollButton.hidden = document.documentElement.scrollHeight - gameBand.offsetHeight <= innerHeight + 1;
}

const scrollToBottom = () => scrollTo({ top: document.documentElement.scrollHeight });

new ResizeObserver(fitScrollButton).observe(output);
scrollButton.addEventListener('click', () => (scrollDown ? scrollToBottom() : scrollToText()));

addEventListener('scroll', () => {
  const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
  const awayFromTop = Math.abs(scrollY - gameBand.offsetHeight) > 1;
  atTextTop = !awayFromTop;
  if (!awayFromTop) showScrollButton(true);
  else if (atBottom) showScrollButton(false);
  else if (scrollY !== lastScrollY) showScrollButton(scrollY > lastScrollY);
  lastScrollY = scrollY;
  if (scrollY <= gameBand.offsetHeight + topBar.offsetHeight || atBottom) {
    document.body.classList.remove('bars-hidden');
    barsY = scrollY;
  } else if (Math.abs(scrollY - barsY) > 10) {
    document.body.classList.toggle('bars-hidden', scrollY > barsY && !session?.lastMinute);
    barsY = scrollY;
  }
  fitScrollButton();
  showScrollJumps(awayFromTop, !atBottom);
  clearTimeout(scrollIdle);
  scrollIdle = setTimeout(() => showScrollJumps(false, false), 2000);
});

bindSwitch(document.getElementById('snap-back'), 'snapBack', () => {});

let layoutWidth = document.documentElement.clientWidth;

addEventListener('resize', () => {
  const { clientWidth } = document.documentElement;
  if (clientWidth !== layoutWidth) {
    layoutWidth = clientWidth;
    if (state.mode === 'edit') fitText();
    else updateAutoZoom();
  }
  if (!studySection.hidden && !output.classList.contains('playing') && (atTextTop || (state.snapBack && bandVisible()))) scrollToText('instant');
});

addEventListener('scrollend', () => {
  if (state.snapBack && !output.classList.contains('playing') && bandVisible()) scrollToText(reducedMotion.matches ? 'instant' : 'smooth');
});

for (const button of scrollTops) button.addEventListener('click', () => scrollToText());
for (const button of scrollBottoms) button.addEventListener('click', scrollToBottom);

const CATEGORY_STYLES = {
  Poésie: ['info', 'feather'],
  Théâtre: ['warning', 'masks-theater'],
  Mathématiques: ['success', 'calculator'],
  Anglais: ['pink', 'language'],
  Sciences: ['orange', 'atom'],
  Histoire: ['lime', 'landmark'],
  Journalisme: ['danger', 'newspaper'],
  Droit: ['primary', 'scale-balanced'],
};
const CUSTOM_STYLE = ['purple', 'pen-to-square'];
const categoryStyle = (category) => CATEGORY_STYLES[category] ?? ['secondary', 'book'];

function categoryBadge(category, [color, iconName] = categoryStyle(category)) {
  const badge = Object.assign(document.createElement('span'), { className: `badge rounded-pill bg-${color}-subtle text-${color}-emphasis d-inline-flex align-items-center gap-1`, textContent: category });
  badge.insertAdjacentHTML('afterbegin', icon(iconName, 12));
  return badge;
}

function infoTag(label, value, labelClass = 'bg-body-secondary text-body-secondary', valueClass = 'bg-primary-subtle text-primary-emphasis') {
  const tag = Object.assign(document.createElement('span'), { className: 'badge rounded-pill d-inline-flex p-0 overflow-hidden' });
  const part = (content, className) => {
    const element = span(`px-2 py-1 ${className}`);
    element.append(...[content].flat());
    return element;
  };
  tag.append(part(label, labelClass), ' ', part(value, valueClass));
  return tag;
}

const wordsTag = (count) => infoTag(count > 1 ? 'Mots' : 'Mot', count.toLocaleString('fr'));

function libraryItem(key, label, category, select, style = categoryStyle(category)) {
  const [color] = style;
  const item = Object.assign(document.createElement('button'), { type: 'button', className: 'card card-body w-100 mb-2 text-start' });
  const heading = Object.assign(document.createElement('div'), { className: 'fw-semibold pe-5', textContent: label });
  item.style.setProperty('--card-color', `var(--bs-${color})`);
  heading.style.color = 'var(--card-color)';
  const badge = categoryBadge(category, style);
  badge.classList.add('ms-auto');
  const count = Object.assign(document.createElement('span'), { className: 'word-count d-flex' });
  const tags = Object.assign(document.createElement('div'), { className: 'd-flex align-items-center' });
  tags.style.margin = '0.5rem -0.5rem -0.5rem';
  tags.append(count, badge);
  item.append(heading, tags);
  item.style.borderLeft = '3px solid var(--card-color)';
  item.dataset.source = key;
  item.addEventListener('click', select);
  return item;
}

const textInfos = document.querySelectorAll('.text-info-tags');
const cardInfoBlock = document.getElementById('card-info');
const cardFile = document.getElementById('card-file');
const cardReference = document.getElementById('card-reference');

function showCardInfo() {
  const fileName = state.source === 'custom' ? importedName(state.slot) : '';
  const reference = sourceReference();
  cardFile.lastElementChild.textContent = fileName;
  cardFile.classList.toggle('d-none', !fileName);
  cardReference.replaceChildren(...reference);
  cardInfoBlock.hidden = !fileName && !reference.length;
}

function showTextInfo() {
  showCardInfo();
  const count = wordCount(currentText());
  for (const info of textInfos) {
    info.replaceChildren(
      ...(count ? [
        wordsTag(count),
        infoTag('Lecture silencieuse', readingTime(count, SILENT_READING)),
        infoTag('Lecture voix haute', readingTime(count, ALOUD_READING)),
      ] : []),
      state.source === 'custom' ? categoryBadge(customName(), CUSTOM_STYLE) : categoryBadge(examples[state.source].category),
    );
  }
}

function showWordCount(item, text) {
  const count = wordCount(text);
  item.querySelector('.word-count').replaceChildren(...(count ? [wordsTag(count)] : []));
}

function detailLines(text) {
  const { author, source } = cardInfo(text);
  return [author, source].filter(Boolean).map((line) => Object.assign(document.createElement('div'), { className: 'small text-body-secondary', textContent: line }));
}

function exampleItem(key) {
  const { label, category, text } = examples[key];
  const item = libraryItem(key, label, category, () => selectSource(key));
  item.firstElementChild.after(...detailLines(text));
  showWordCount(item, text);
  return item;
}

function customItem(slot, select) {
  const item = libraryItem(`custom-${slot}`, '', customName(slot), select, CUSTOM_STYLE);
  const heading = item.firstElementChild;
  heading.classList.add('custom-title', 'text-truncate');
  heading.after(Object.assign(document.createElement('div'), { className: 'custom-file small text-body-secondary text-truncate pe-5' }), Object.assign(document.createElement('div'), { className: 'custom-details' }));
  updateCustomItem(item, slot);
  return item;
}

const customList = document.getElementById('custom-list');
const addButton = document.getElementById('add-card');
const cardLimit = document.getElementById('card-limit');

function customRow(slot) {
  const row = Object.assign(document.createElement('div'), { className: 'position-relative' });
  row.append(customItem(slot, () => {
    selectSource('custom', slot);
    if (isSlotEmpty()) setMode('edit');
  }), dragHandle(customList, customName(slot), 'position-absolute top-0 bottom-0 start-0 px-2', moveSlot), cardDeleteButton(slot));
  return row;
}

function cardDeleteButton(slot) {
  const button = roundButton('trash-can', `Supprimer « ${customName(slot)} »`, 'card-delete position-absolute top-0 end-0 border-0 p-2 text-body-tertiary');
  button.addEventListener('click', () => {
    deleteCard(slot);
    (customList.children[Math.min(slot, state.cards.length) - 1]?.querySelector('.card') ?? addButton).focus();
  });
  return button;
}

function showCards() {
  const count = state.cards.length;
  while (customList.children.length > count) customList.lastElementChild.remove();
  while (customList.children.length < count) customList.append(customRow(customList.children.length + 1));
  for (let slot = 1; slot <= count; slot++) showCustomItem(slot);
  const full = count >= MAX_CARDS;
  addButton.disabled = full;
  cardLimit.textContent = full ? `Limite de ${MAX_CARDS} fiches atteinte : en supprimer une pour en ajouter` : `${MAX_CARDS} fiches maximum`;
}

addButton.addEventListener('click', () => {
  selectSource('custom', addCard());
  setMode('edit');
});

function dragHandle(list, name, className, move) {
  const handle = roundButton('grip-vertical', `Déplacer « ${name} » (glisser, ou touches ↑ et ↓)`, `drag-handle border-0 text-body-tertiary ${className}`);
  const position = () => [...list.children].findIndex((row) => row.contains(handle));
  let dragged = -1;
  const drag = (target) => {
    dragged = target;
    [...list.children].forEach((row, index) => row.classList.toggle('dragging', index === dragged));
  };
  const step = (by) => {
    move(dragged, by);
    drag(dragged + by);
  };
  const middle = (target) => {
    const { top, height } = list.children[target].getBoundingClientRect();
    return top + height / 2;
  };
  handle.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    handle.setPointerCapture(event.pointerId);
    drag(position());
  });
  handle.addEventListener('pointermove', ({ clientY }) => {
    if (dragged < 0) return;
    while (dragged < list.children.length - 1 && clientY > middle(dragged + 1)) step(1);
    while (dragged > 0 && clientY < middle(dragged - 1)) step(-1);
  });
  handle.addEventListener('lostpointercapture', () => drag(-1));
  handle.addEventListener('keydown', (event) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const from = position();
    if (!list.children[from + by]) return;
    move(from, by);
    list.children[from + by].querySelector('.drag-handle').focus();
  });
  return handle;
}

function moveSlot(index, step) {
  const slot = index + 1;
  const target = slot + step;
  const { cards } = state;
  [cards[slot - 1], cards[target - 1]] = [cards[target - 1], cards[slot - 1]];
  updateSlots((value) => (value === slot ? target : value === target ? slot : value));
  save();
  showSlots();
  showResume();
}

const showCustomItem = (slot) => updateCustomItem(customList.children[slot - 1], slot);

function updateCustomItem(item, slot) {
  const { text } = state.cards[slot - 1];
  const empty = isSlotEmpty(slot);
  const title = item.querySelector('.custom-title');
  title.textContent = firstLine(text) || (empty ? 'Vide' : customName(slot));
  title.classList.toggle('text-body-secondary', empty);
  showWordCount(item, text);
  item.querySelector('.custom-details').replaceChildren(...detailLines(text));
  const file = item.querySelector('.custom-file');
  file.textContent = importedName(slot);
  file.hidden = !file.textContent;
}

const copyTarget = document.getElementById('copy-target');
const copyTargetList = document.getElementById('copy-target-list');
copyTarget.addEventListener('hidden.bs.modal', () => editCopy.focus({ preventScroll: true }));

editCopy.addEventListener('click', () => {
  if (state.source === 'custom') return setMode('edit');
  const { label, text } = examples[state.source];
  linesKeptText = text;
  createCard({ text, fileName: label }, `une copie de « ${label} »`, 'edit');
});

function createCard({ text, fileName }, content, mode) {
  const fill = (slot) => {
    if (!confirmReplace(slot, content)) return;
    fillSlot(slot, text, fileName);
    bootstrap.Modal.getInstance(copyTarget)?.hide();
    selectSource('custom', slot);
    setMode(mode);
  };
  if (state.cards.length < MAX_CARDS) return fill(addCard());
  copyTargetList.replaceChildren(...state.cards.map((_, index) => customItem(index + 1, () => fill(index + 1))));
  bootstrap.Modal.getOrCreateInstance(copyTarget).show();
}

function showEditor() {
  copyButton.disabled = !custom().text;
  sourceFileName.textContent = firstLine(custom().text);
  sourceFile.hidden = !sourceFileName.textContent;
}

const exampleList = document.getElementById('library-examples');
const byLabel = (a, b) => examples[a].label.localeCompare(examples[b].label, 'fr');
exampleList.append(...[...Map.groupBy(Object.keys(examples), (key) => examples[key].category).values()].flatMap((keys) => keys.sort(byLabel)).map(exampleItem));

library.addEventListener('show.bs.offcanvas', ({ relatedTarget }) => {
  const showCustom = state.source === 'custom' && state.cards.length > 0;
  const tab = relatedTarget?.dataset.libraryTab ?? (showCustom ? 'library-custom-tab' : 'library-examples-tab');
  bootstrap.Tab.getOrCreateInstance(document.getElementById(tab)).show();
  libraryList.querySelector('[aria-current]')?.scrollIntoView({ block: 'center', behavior: 'instant' });
});

bindReset('reset-holes', 'Réinitialiser les réglages du texte à trous ?', ['tagCount', 'tagAll', 'tagStyle', 'scrollLines', 'wordFollow', 'sentences'], () => {
  showTagStyle();
  showTagGrid();
  showScrollSteps();
  wordTags.restart();
});

bindReset('reset-blur', 'Réinitialiser les règles de floutage ?', BLUR_RESET, (before) => {
  showBlurRule();
  if (RENDER_KEYS.some((key) => state[key] !== before[key])) render();
  else wordTags.restart();
});

document.getElementById('reset-all').addEventListener('click', () => {
  if (!confirm('Réinitialiser tous les réglages ? Les fiches sont conservées.')) return;
  stopGame();
  const kept = Object.fromEntries(CARD_KEYS.map((key) => [key, state[key]]));
  Object.assign(state, DEFAULTS, kept, { lines: examples[state.source]?.lines ?? DEFAULTS.lines });
  save();
  saveSession(null);
  location.reload();
});

function saveActivity() {
  try {
    localStorage.setItem(ACTIVITY_KEY, Date.now());
  } catch {}
}

function wasIdle() {
  const [navigation] = performance.getEntriesByType('navigation');
  if (navigation?.type === 'navigate' && new URLSearchParams(location.search).has('ex')) return false;
  try {
    const last = Number(localStorage.getItem(ACTIVITY_KEY));
    return last > 0 && Date.now() - last > IDLE_LIMIT;
  } catch {
    return false;
  }
}

if (wasIdle()) {
  state.mode = 'study';
  selectSource('custom');
}
saveActivity();
for (const type of ['click', 'input', 'scrollend']) addEventListener(type, saveActivity, true);

if (state.source !== 'custom' || !state.slot) state.mode = 'study';
showSource();
showScrollSteps();
showTagGrid();
showBlurRule();
showSiteSize();
showTextSize();
showTheme();
showFont();
showMode();
resumeSession();

navigator.serviceWorker?.register('sw.js');
