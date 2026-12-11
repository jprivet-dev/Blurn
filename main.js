import { marked } from './vendor/marked.esm.js';
import DOMPurify from './vendor/purify.es.mjs';
import hljs from './vendor/highlight.min.js';
import confetti from './vendor/confetti.module.mjs';
import { canInvert, masked, randomSeed, shuffle } from './blur.js';
import { examples } from './examples.js';

const STORAGE_KEY = 'blurn';

const sourceLabel = document.getElementById('source-label');
const library = document.getElementById('library');
const libraryList = document.getElementById('library-list');
const preview = document.getElementById('preview-pane');
const text = document.getElementById('text');
const sourceRef = document.getElementById('source-ref');
const importRow = document.getElementById('import-row');
const clearButton = document.getElementById('clear');
const copyButton = document.getElementById('copy');
const output = document.getElementById('output');
const editSection = document.getElementById('edit');
const studySection = document.getElementById('study');
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const BLOCK_SELECTOR = [
  'p', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'dt', 'dd', 'caption', 'figcaption', 'summary', 'legend',
  'blockquote', 'div', 'section', 'article', 'aside', 'details', 'figure', 'address',
].join(', ');

const TEXT_SIZE_MIN = 80;
const TEXT_SIZE_MAX = 200;
const TEXT_SIZE_STEP = 10;
const TAG_COUNTS = [6, 8, 10, 12];
const TAG_FREE_MAX = 3;
const TAG_FONT_MIN = 0.6;
const TAG_FADE = 400;
const TAG_ZOOM = 0.6;
const TAGS_SLIDE = 250;
const TAGS_SNAP = 48;
const TAGS_STEP = 40;
const TAGS_GAP = 8;
const TAGS_AHEAD = 3;
const BLUR_RULE_MAX = 10;
const isRuleNumber = (min) => (v) => Number.isInteger(v) && v >= min && v <= BLUR_RULE_MAX;

const validators = {
  source: (v) => v === 'custom' || Object.hasOwn(examples, v),
  text: (v) => typeof v === 'string',
  mode: (v) => v === 'edit' || v === 'study',
  theme: (v) => v === null || v === 'light' || v === 'dark',
  lines: (v) => typeof v === 'boolean',
  excludeComments: (v) => typeof v === 'boolean',
  textSize: (v) => Number.isInteger(v) && v >= TEXT_SIZE_MIN && v <= TEXT_SIZE_MAX,
  tagCount: (v) => TAG_COUNTS.includes(v),
  tagFree: (v) => Number.isInteger(v) && v >= 1 && v <= TAG_FREE_MAX,
  blurAll: (v) => typeof v === 'boolean',
  blurStart: isRuleNumber(0),
  blurEnd: isRuleNumber(0),
  blurFirst: isRuleNumber(0),
  blurLast: isRuleNumber(0),
  blurEvery: isRuleNumber(0),
  blurFrom: isRuleNumber(1),
  blurInvert: (v) => typeof v === 'boolean',
  blurMinLetters: isRuleNumber(1),
  blurMaxLetters: isRuleNumber(0),
  blurMinDigits: isRuleNumber(1),
  blurMaxDigits: isRuleNumber(0),
};

const DEFAULTS = {
  source: 'custom', text: '', mode: 'edit', theme: null, lines: false, excludeComments: true, textSize: 100, tagCount: 8, tagFree: 1,
  blurAll: true, blurStart: 0, blurEnd: 0, blurFirst: 0, blurLast: 0, blurEvery: 0, blurFrom: 1, blurInvert: false, blurMinLetters: 1, blurMaxLetters: 0, blurMinDigits: 1, blurMaxDigits: 0,
};
const KEPT_ON_RESET = ['source', 'text', 'mode', 'theme'];

function load() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return { ...DEFAULTS };
  }
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, value]) => [key, validators[key](saved?.[key]) ? saved[key] : value]),
  );
}

const state = load();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Blurn: unable to save to localStorage', error);
  }
}

function currentText() {
  return state.source === 'custom' ? state.text : examples[state.source].text;
}

function fitText() {
  const top = scrollY;
  text.style.height = 'auto';
  text.style.height = `${text.scrollHeight + text.offsetHeight - text.clientHeight}px`;
  scrollTo({ top, behavior: 'instant' });
}

function showSource() {
  text.value = currentText();
  fitText();
  text.readOnly = state.source !== 'custom';
  importRow.hidden = state.source !== 'custom';
  clearButton.hidden = state.source !== 'custom';
  clearButton.disabled = !state.text;
  sourceRef.replaceChildren(...sourceReference());
  sourceLabel.textContent = sourceName();
  if (preview.classList.contains('active')) showPreview();
  for (const item of libraryList.querySelectorAll('[data-source]')) {
    const active = item.dataset.source === state.source;
    item.classList.toggle('border-primary', active);
    item.toggleAttribute('aria-current', active);
  }
}

function sourceName() {
  return examples[state.source]?.label ?? 'Mon texte';
}

function sourceReference() {
  const example = examples[state.source];
  if (!example?.source) return [];
  const { title, author, work, edition, site, url } = example.source;
  const cite = Object.assign(document.createElement('i'), { textContent: title });
  const link = Object.assign(document.createElement('a'), { href: url, textContent: site, target: '_blank', rel: 'noopener' });
  const details = [work, edition].filter(Boolean).join(', ');
  return [cite, author ? `, ${author}` : '', details ? ` — ${details}` : '', ' — ', link];
}

function wrapWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('button, select')) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    for (const { segment, isWordLike } of segmenter.segment(node.data)) {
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
let blurButtons = [];
let blockEntries = [];
let entryOf = new Map();
let lastEntry = null;

function inBlur(word) {
  const cell = word.closest('td');
  const table = cell?.closest('table');
  const column = table?.tHead?.rows[0]?.cells[cell.cellIndex];
  const row = cell?.parentElement.sectionRowIndex + 1;
  const inRange = row >= Number(table?.dataset.blurFrom) && row <= Number(table?.dataset.blurTo);
  return Boolean((column?.classList.contains('blurred-column') && inRange) || word.closest('.blurred-block'));
}

function blurredWords() {
  const zoned = [...output.querySelectorAll('.word')].filter((word) => wordSet.has(word) && inBlur(word));
  const blocks = Map.groupBy(zoned, (word) => word.closest('td') ?? blockOf.get(word));
  const hidden = new Set([...blocks.values()].flatMap((block) => {
    const flags = masked(block.map((word) => word.textContent), state);
    return block.filter((_, index) => flags[index]);
  }));
  return zoned.filter((word) => hidden.has(word));
}

function applyBlur(blurred = blurredWords()) {
  const hidden = new Set(blurred);
  const current = blurred.find((word) => !isFound(word));
  for (const word of words) {
    word.classList.toggle('blurred', hidden.has(word) && !word.closest('.peek-block') && !isFound(word));
    word.classList.toggle('current', word === current);
  }
  placeUnderline();
}

function placeUnderline(instant = false) {
  const line = output.querySelector(':scope > .word-underline')
    ?? output.appendChild(Object.assign(document.createElement('div'), { className: 'word-underline' }));
  const rect = output.querySelector('.word.current')?.getClientRects()[0];
  const wasHidden = !line.classList.contains('shown');
  if (!rect) return line.classList.remove('shown');
  const box = output.getBoundingClientRect();
  const x = rect.left - box.left;
  const y = rect.bottom - box.top;
  const jump = instant || wasHidden || Math.abs(y - Number(line.dataset.y)) > 1;
  line.dataset.y = y;
  if (jump) line.style.transition = 'none';
  line.style.transform = `translate(${x}px, ${y}px)`;
  line.style.width = `${rect.width}px`;
  if (jump) {
    line.offsetWidth;
    line.style.transition = '';
  }
  line.classList.add('shown');
}

const collator = new Intl.Collator('fr', { numeric: true });
const SORT_ICONS = { none: 'arrow-down-up', asc: 'sort-alpha-down', desc: 'sort-alpha-up' };
const NEXT_DIRECTION = { none: 'asc', asc: 'desc', desc: 'none' };
const icon = (name, size = 16) =>
  `<svg width="${size}" height="${size}" fill="currentColor" class="bi" aria-hidden="true"><use href="vendor/bootstrap-icons.svg#${name}"/></svg>`;

function roundButton(iconName, label) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-sm btn-outline-primary btn-round', title: label, innerHTML: icon(iconName) });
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
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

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
const setTag = (tag, text) => {
  for (const animation of tag.getAnimations()) animation.cancel();
  tag.textContent = text;
  tag.disabled = !text;
  fitTag(tag);
  if (text) fadeTag(tag, [0, 1]);
};

const below = (bottom) => bottom + scrollY + TAGS_GAP;
const zoneOf = (word) => {
  const block = blockOf.get(word);
  return block && block !== output ? block : word;
};

function keepInView(word, upcoming = [], force = false) {
  if (!word) return;
  const zone = zoneOf([word, ...upcoming].at(-1));
  const passed = word.getBoundingClientRect().bottom > studyBar.getBoundingClientRect().top;
  if ((force || (studyBar.classList.contains('floating') && passed))
    && slideTags(() => placeTags(below(zone.getBoundingClientRect().bottom)))) return;
  const floating = studyBar.classList.contains('floating');
  const { top, bottom } = word.getBoundingClientRect();
  const limit = floating ? innerHeight : studyBar.getBoundingClientRect().top;
  if (top >= 0 && bottom <= limit) return;
  scrollBy({ top: top - limit / 2, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function addWordTags(target, getWords) {
  const tags = Object.assign(document.createElement('div'), { className: 'word-tags', hidden: true });
  const list = Object.assign(document.createElement('div'), { className: 'word-list' });
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Mots à cliquer dans l\'ordre du texte');
  let cells = [];
  new ResizeObserver(() => cells.forEach(fitTag)).observe(list);
  const tagShown = () => state.tagCount - Math.min(state.tagFree, state.tagCount - 2);
  const fading = (cell) => cell.classList.contains('right');
  const clearCell = (cell) => {
    cell.classList.remove('right');
    setTag(cell, '');
  };
  const take = (items) => items.splice(Math.floor(Math.random() * items.length), 1)[0];
  const free = () => cells.filter((cell) => !cell.textContent && !fading(cell));
  const occupied = () => cells.filter((cell) => cell.textContent && !fading(cell)).length;
  const pending = (words) => words.filter((word) => !isFound(word));
  let started = false;
  const showTags = (words, avoid) => {
    for (const cell of cells) cell.classList.remove('wrong');
    const left = pending(words);
    const wanted = left.slice(0, tagShown()).map((word) => word.textContent);
    const found = new Set(words.filter(isFound).map((word) => word.textContent));
    const shown = new Set([avoid]);
    const decoys = [];
    for (const cell of cells) {
      const text = cell.textContent;
      if (!text || fading(cell)) continue;
      const index = wanted.indexOf(text);
      if (index !== -1) wanted.splice(index, 1);
      else if (found.has(text) && !shown.has(text)) decoys.push(cell);
      else clearCell(cell);
      shown.add(text);
    }
    for (const text of wanted) {
      if (!free().length) clearCell(decoys.length ? take(decoys) : cells.find(fading));
      setTag(take(free()), text);
      shown.add(text);
    }
    while ((occupied() > tagShown() || (!left.length && !free().length && !cells.some(fading))) && decoys.length) clearCell(take(decoys));
    const extra = left.length ? [...found].filter((text) => !shown.has(text)) : [];
    while (occupied() < tagShown() && extra.length && free().length) setTag(take(free()), take(extra));
    for (const cell of cells) cell.inert = !left.length || !started;
  };
  const undoButton = roundButton('arrow-return-left', 'Reflouter le mot précédent');
  const peekButton = roundButton('eye', 'Voir le texte flouté en clair');
  const resetButton = roundButton('arrow-counterclockwise', 'Tout recommencer');
  const clearBlur = roundButton('x-lg', 'Tout afficher en clair');
  const focusButton = roundButton('crosshair', 'Centrer le mot à trouver');
  const skipButton = roundButton('arrow-return-right', 'Passer au mot suivant');
  const goButton = Object.assign(document.createElement('button'), { type: 'button', className: 'btn word-go', textContent: 'Go !' });
  const stepGroup = Object.assign(document.createElement('div'), { className: 'btn-group tag-action' });
  stepGroup.append(undoButton, skipButton);
  const setPeek = (active) => {
    target.classList.toggle('peek-block', active);
    peekButton.setAttribute('aria-pressed', active);
    peekButton.classList.toggle('btn-primary', active);
    peekButton.classList.toggle('btn-outline-primary', !active);
  };
  let mistakes = 0;
  let peeks = 0;
  let undos = 0;
  let complete = false;
  const flawless = () => !mistakes && !peeks && !undos;
  const result = Object.assign(document.createElement('span'), { className: 'word-result' });
  const retryButton = Object.assign(document.createElement('button'), { type: 'button', className: 'word-retry', innerHTML: `${icon('arrow-counterclockwise')} Relancer !` });
  retryButton.addEventListener('click', () => restart(true));
  result.setAttribute('role', 'status');
  let resultCell = null;
  const hideResult = () => {
    result.remove();
    if (resultCell) resultCell.hidden = false;
    resultCell = null;
  };
  const placeResult = () => {
    if (result.isConnected) return;
    resultCell = free()[0] ?? cells.find(fading);
    resultCell.before(result);
    resultCell.hidden = true;
    fadeTag(result, [0, 1]);
  };
  let goCell = null;
  const hideGo = () => {
    for (const animation of goButton.getAnimations()) animation.cancel();
    goButton.remove();
    if (goCell) goCell.hidden = false;
    goCell = null;
  };
  const placeGo = () => {
    const wasShown = goButton.isConnected;
    hideGo();
    goCell = free()[0];
    if (!goCell) return;
    goCell.before(goButton);
    goCell.hidden = true;
    if (!wasShown) fadeTag(goButton, [0, 1]);
  };
  const progress = Object.assign(document.createElement('div'), { className: 'progress tags-progress' });
  const progressBar = Object.assign(document.createElement('div'), { className: 'progress-bar' });
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Avancement');
  progress.setAttribute('aria-valuemin', 0);
  progress.setAttribute('aria-valuemax', 100);
  progress.append(progressBar);
  const clearScore = () => {
    mistakes = 0;
    peeks = 0;
    undos = 0;
    setPeek(false);
  };
  const showStatus = (words) => {
    const anyFound = words.some(isFound);
    if (!started) words.length ? placeGo() : hideGo();
    undoButton.disabled = !started || !anyFound;
    focusButton.disabled = !started || words.every(isFound);
    skipButton.disabled = focusButton.disabled;
    peekButton.disabled = !started;
    list.classList.toggle('locked', !started || words.every(isFound));
    resetButton.disabled = flawless() && !anyFound;
    resetButton.classList.toggle('btn-orange', !flawless());
    resetButton.classList.toggle('btn-outline-primary', flawless());
    const percent = words.length ? Math.round(words.filter(isFound).length / words.length * 100) : 0;
    progressBar.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', percent);
    progress.classList.toggle('failed', !flawless());
    if (!complete || !started) return hideResult();
    result.classList.toggle('failed', !flawless());
    result.innerHTML = flawless() ? `<span>${icon('check-circle-fill')} Parfait !</span>` : '';
    if (!flawless()) result.append(retryButton);
    placeResult();
  };
  undoButton.addEventListener('click', () => {
    const words = getWords();
    const last = words.filter(isFound).at(-1);
    if (!last) return;
    last.classList.remove('found');
    undos++;
    complete = false;
    showTags(words);
    showStatus(words);
    applyBlur(words);
    if (!target.classList.contains('peek-block')) keepInView(last, pending(words).slice(1, TAGS_AHEAD + 1));
  });
  peekButton.addEventListener('click', () => {
    const active = !target.classList.contains('peek-block');
    if (active && !complete) peeks++;
    setPeek(active);
    const words = getWords();
    showStatus(words);
    applyBlur(words);
  });
  const restart = (force = false) => {
    const words = getWords();
    for (const word of words) word.classList.remove('found', 'missed');
    hideResult();
    cells = Array.from({ length: state.tagCount }, tagButton);
    list.replaceChildren(...cells);
    list.style.setProperty('--tag-columns', state.tagCount / 2);
    clearScore();
    complete = false;
    refresh();
    applyBlur(words);
    keepInView(words[0], words.slice(1, TAGS_AHEAD + 1), force);
  };
  const refresh = () => {
    const words = getWords();
    if (complete && !words.every(isFound)) return restart();
    const current = new Set(words);
    for (const word of output.querySelectorAll('.found, .missed')) if (!current.has(word)) word.classList.remove('found', 'missed');
    tags.hidden = !words.length;
    if (tags.hidden) {
      clearScore();
      dockTags();
    }
    showTags(words);
    showStatus(words);
  };
  resetButton.addEventListener('click', () => restart(true));
  skipButton.addEventListener('click', () => {
    const words = getWords();
    const next = words.find((word) => !isFound(word));
    if (!next) return;
    next.classList.add('found');
    peeks++;
    complete = words.every(isFound);
    showTags(words);
    showStatus(words);
    applyBlur(words);
    const ahead = pending(words);
    if (!target.classList.contains('peek-block')) keepInView(ahead[0], ahead.slice(1, TAGS_AHEAD + 1));
  });
  focusButton.addEventListener('click', () => {
    getWords().find((word) => !isFound(word))?.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  });
  clearBlur.addEventListener('click', () => {
    for (const element of output.querySelectorAll('.blurred-block, .blurred-column')) element.classList.remove('blurred-block', 'blurred-column');
    for (const th of output.querySelectorAll('.hidden-column')) setColumnHidden(th, false);
    for (const show of blurButtons) show();
    refresh();
    applyBlur();
  });
  list.addEventListener('click', (event) => {
    const tag = event.target.closest('button');
    if (!cells.includes(tag)) return;
    const words = getWords();
    const next = words.find((word) => !isFound(word));
    if (tag.textContent !== next?.textContent) {
      mistakes++;
      next?.classList.add('missed');
      showStatus(words);
      tag.classList.add('wrong');
      return;
    }
    next.classList.add('found');
    tag.disabled = true;
    tag.classList.add('right');
    fadeTag(tag, [1, 0]).finished.then(() => clearCell(tag), () => {});
    showTags(words, tag.textContent);
    complete = words.every(isFound);
    showStatus(words);
    applyBlur(words);
    const ahead = pending(words);
    if (!target.classList.contains('peek-block')) keepInView(ahead[0], ahead.slice(1, TAGS_AHEAD + 1));
    if (flawless() && complete) celebrate(tags);
  });
  goButton.addEventListener('click', () => {
    started = true;
    fadeTag(goButton, [1, 0]).finished.then(() => started && hideGo(), () => {});
    const words = getWords();
    showTags(words);
    showStatus(words);
    const ahead = pending(words);
    keepInView(ahead[0], ahead.slice(1, TAGS_AHEAD + 1), true);
  });
  const prepare = () => {
    started = false;
  };
  for (const button of [clearBlur, resetButton, focusButton, undoButton, peekButton]) button.classList.add('tag-action');
  tags.append(list);
  setPeek(false);
  return { tags, progress, refresh, restart, prepare, left: [clearBlur, resetButton, focusButton], right: [stepGroup, peekButton] };
}

const wordTags = addWordTags(output, blurredWords);
const studyBar = studySection.querySelector('.fixed-bottom');
const controls = document.getElementById('controls');
const tagsHandle = Object.assign(document.createElement('button'), { type: 'button', className: 'tags-handle', title: 'Déplacer la barre (double-clic : en bas)', innerHTML: icon('grip-horizontal') });
tagsHandle.setAttribute('aria-label', 'Déplacer la barre : flèches haut et bas, Fin pour la remettre en bas');
const moveButton = (iconName, label) => {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tags-move', title: label, innerHTML: icon(iconName) });
  button.setAttribute('aria-label', label);
  return button;
};
const tagsPrevious = moveButton('chevron-up', 'Placer la barre sous le bloc flouté précédent');
const tagsNext = moveButton('chevron-down', 'Placer la barre sous le bloc flouté suivant');
const tagsDown = moveButton('chevron-bar-down', 'Coller la barre en bas');
tagsDown.classList.add('tags-dock');
const tagsBar = Object.assign(document.createElement('div'), { className: 'tags-bar' });
tagsBar.append(tagsPrevious, tagsNext, tagsHandle, tagsDown, wordTags.progress);
studyBar.append(tagsBar);
document.getElementById('back').after(...wordTags.left);
document.getElementById('print').before(...wordTags.right);
controls.before(wordTags.tags);

let tagsTop = null;

function maxTagsTop() {
  return innerHeight - studyBar.offsetHeight;
}

function showTagsPanel() {
  const max = maxTagsTop();
  studyBar.style.top = tagsTop === null ? '' : `${Math.max(0, Math.min(max, tagsTop - scrollY))}px`;
  studyBar.style.bottom = tagsTop === null ? '' : 'auto';
  const floating = tagsTop !== null && tagsTop - scrollY <= max + 1;
  studyBar.classList.toggle('floating', floating);
  tagsDown.disabled = !floating;
  if (wordTags.tags.hidden) return;
  tagsPrevious.disabled = previousStop() === undefined;
  tagsNext.disabled = nextStop() === undefined;
}

function blurStops() {
  const zones = new Set(blurredWords().map(zoneOf));
  return [...new Set([...zones].map((zone) => below(zone.getBoundingClientRect().bottom)))].sort((a, b) => a - b);
}

const barPageTop = () => studyBar.getBoundingClientRect().top + scrollY;
const aheadStop = () => {
  const ahead = blurredWords().filter((word) => !isFound(word)).slice(0, TAGS_AHEAD + 1);
  return ahead.length ? below(zoneOf(ahead.at(-1)).getBoundingClientRect().bottom) : undefined;
};
const previousStop = () => (studyBar.classList.contains('floating')
  ? blurStops().findLast((stop) => stop < barPageTop() - 1)
  : aheadStop());
const nextStop = () => blurStops().find((stop) => stop > barPageTop() + 1);

function moveTags(screenTop) {
  tagsTop = Math.min(maxTagsTop(), Math.max(0, screenTop)) + scrollY;
  showTagsPanel();
}

function dockTags() {
  tagsTop = null;
  showTagsPanel();
}

function dropTags() {
  if (tagsTop !== null && maxTagsTop() - (tagsTop - scrollY) < TAGS_SNAP) dockTags();
}

function placeTags(pageTop) {
  tagsTop = pageTop;
  showTagsPanel();
  const max = maxTagsTop();
  const screenTop = tagsTop - scrollY;
  if (screenTop >= 0 && screenTop <= max) return false;
  scrollTo({ top: tagsTop - max, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  return true;
}

tagsHandle.addEventListener('pointerdown', (event) => {
  tagsHandle.setPointerCapture(event.pointerId);
  const startY = event.clientY;
  const start = studyBar.getBoundingClientRect().top;
  const move = ({ clientY }) => moveTags(start + clientY - startY);
  tagsHandle.addEventListener('pointermove', move);
  tagsHandle.addEventListener('lostpointercapture', () => {
    tagsHandle.removeEventListener('pointermove', move);
    dropTags();
  }, { once: true });
});
function slideTags(move) {
  const from = studyBar.getBoundingClientRect().top;
  const result = move();
  const to = studyBar.getBoundingClientRect().top;
  if (from !== to && !reducedMotion.matches) {
    studyBar.animate({ top: [`${from}px`, `${to}px`], bottom: ['auto', 'auto'] }, { duration: TAGS_SLIDE, easing: 'ease-out' });
  }
  return result;
}

tagsHandle.addEventListener('dblclick', dockTags);
tagsPrevious.addEventListener('click', () => slideTags(() => placeTags(previousStop())));
tagsNext.addEventListener('click', () => slideTags(() => placeTags(nextStop())));
tagsDown.addEventListener('click', () => slideTags(dockTags));
tagsHandle.addEventListener('keydown', (event) => {
  const top = studyBar.getBoundingClientRect().top;
  const moves = { ArrowUp: top - TAGS_STEP, ArrowDown: top + TAGS_STEP, Home: 0 };
  if (event.key === 'End') {
    event.preventDefault();
    dockTags();
  }
  if (!(event.key in moves)) return;
  event.preventDefault();
  moveTags(moves[event.key]);
  dropTags();
});

new ResizeObserver(() => {
  document.documentElement.style.setProperty('--bar-height', `${studyBar.offsetHeight}px`);
  showTagsPanel();
}).observe(studyBar);
addEventListener('resize', showTagsPanel);
addEventListener('scroll', showTagsPanel, { passive: true });

function setBlockBlur(entry, blurred) {
  if (entry.block.classList.contains('blurred-block') === blurred) return;
  entry.block.classList.toggle('blurred-block', blurred);
  entry.show();
  applyBlur();
}

function blockBlurDone() {
  wordTags.prepare();
  wordTags.refresh();
  applyBlur();
  dockTags();
}

function entryAt(x, y) {
  let element = document.elementFromPoint(x, y);
  while (element && !entryOf.has(element)) element = element.parentElement;
  return entryOf.get(element);
}

function addBlockBlurButton(block) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'block-blur me-1' });
  const show = () => {
    const blurred = block.classList.contains('blurred-block');
    const label = blurred ? 'Afficher le bloc en clair' : 'Flouter le bloc';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', blurred);
  };
  const entry = { block, show };
  button.addEventListener('click', (event) => {
    if (event.detail) return;
    setBlockBlur(entry, !block.classList.contains('blurred-block'));
    lastEntry = entry;
    blockBlurDone();
  });
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (event.shiftKey && lastEntry) {
      const [from, to] = [blockEntries.indexOf(lastEntry), blockEntries.indexOf(entry)].sort((a, b) => a - b);
      const blurred = lastEntry.block.classList.contains('blurred-block');
      for (const other of blockEntries.slice(from, to + 1)) setBlockBlur(other, blurred);
      lastEntry = entry;
      blockBlurDone();
      return;
    }
    const blurred = !block.classList.contains('blurred-block');
    setBlockBlur(entry, blurred);
    lastEntry = entry;
    const { left, width } = button.getBoundingClientRect();
    const move = ({ clientY }) => {
      const other = entryAt(left + width / 2, clientY);
      if (other) setBlockBlur(other, blurred);
    };
    button.setPointerCapture(event.pointerId);
    button.addEventListener('pointermove', move);
    button.addEventListener('lostpointercapture', () => {
      button.removeEventListener('pointermove', move);
      blockBlurDone();
    }, { once: true });
  });
  show();
  blurButtons.push(show);
  blockEntries.push(entry);
  entryOf.set(block, entry).set(button, entry);
  if (block.tagName === 'PRE') block.before(button);
  else block.prepend(button);
}

function setColumnHidden(th, hidden) {
  const isHidden = th.classList.toggle('hidden-column', hidden);
  for (const row of th.closest('table').tBodies[0].rows) row.cells[th.cellIndex]?.classList.toggle('hidden-cell', isHidden);
}

function addColumnButton(group, onToggle, { icons, label, active, locked, toggle }) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'column-action flex-fill' });
  const show = () => {
    const on = active();
    button.innerHTML = icon(icons[Number(on)], 12);
    button.title = label(on);
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', on);
    button.classList.toggle('text-bg-primary', on);
    button.disabled = locked();
  };
  button.addEventListener('click', () => {
    toggle();
    onToggle();
  });
  show();
  blurButtons.push(show);
  group.append(button);
  return show;
}

function makeSortable(table, wrapper) {
  const body = table.tBodies[0];
  const headers = [...(table.tHead?.rows[0]?.cells ?? [])];
  if (!body || !headers.length) return;
  const original = [...body.rows];
  const sortButtons = [];
  const showColumnButtons = [];
  const showColumns = () => {
    for (const showColumnButton of showColumnButtons) showColumnButton();
  };
  let sorted = { column: -1, direction: 'none' };
  let shuffled = false;

  const show = (rows, isShuffled = false) => {
    body.append(...rows);
    shuffled = isShuffled;
    shuffleButton.classList.toggle('btn-outline-secondary', !shuffled);
    shuffleButton.classList.toggle('btn-primary', shuffled);
    headers.forEach((th, column) => {
      const direction = sorted.column === column ? sorted.direction : 'none';
      const button = sortButtons[column];
      button.querySelector('use').setAttribute('href', `vendor/bootstrap-icons.svg#${SORT_ICONS[direction]}`);
      button.classList.toggle('text-bg-primary', direction !== 'none');
      if (direction === 'none') th.removeAttribute('aria-sort');
      else th.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
    });
  };

  headers.forEach((th, column) => {
    const name = th.textContent.trim();
    const label = `Trier par ${name}`;
    const button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'column-action flex-fill rounded-start-pill',
      title: label,
    });
    button.setAttribute('aria-label', label);
    button.insertAdjacentHTML('beforeend', icon(SORT_ICONS.none, 12));
    sortButtons.push(button);
    const group = Object.assign(document.createElement('div'), { className: 'column-actions d-flex w-100 mt-1' });
    group.append(button);
    const has = (className) => () => th.classList.contains(className);
    showColumnButtons.push(
      addColumnButton(group, showColumns, {
        icons: ['circle', 'circle-fill'],
        label: (on) => `Floutage de la colonne ${name} : ${on ? 'tous les mots floutés' : 'en clair'}`,
        active: has('blurred-column'),
        locked: has('hidden-column'),
        toggle: () => {
          th.classList.toggle('blurred-column');
          blockBlurDone();
        },
      }),
      addColumnButton(group, showColumns, {
        icons: ['eye', 'eye-slash'],
        label: (on) => `${on ? 'Afficher' : 'Masquer'} la colonne ${name}`,
        active: has('hidden-column'),
        locked: has('blurred-column'),
        toggle: () => setColumnHidden(th),
      }),
    );
    group.lastElementChild.classList.add('rounded-end-pill');
    th.append(group);
    button.addEventListener('click', () => {
      const direction = sorted.column === column ? NEXT_DIRECTION[sorted.direction] : 'asc';
      sorted = { column, direction };
      const cell = (row) => row.cells[column]?.textContent.trim() ?? '';
      const sign = direction === 'asc' ? 1 : -1;
      show(direction === 'none' ? original : withinRange((rows) => rows.sort((a, b) => sign * collator.compare(cell(a), cell(b)))));
      reblur();
    });
  });

  const withinRange = (reorder) => {
    const [from, to] = [fromSelect.value - 1, Number(toSelect.value)];
    return [...original.slice(0, from), ...reorder(original.slice(from, to)), ...original.slice(to)];
  };
  const reblur = () => {
    wordTags.refresh();
    applyBlur();
  };
  const tableButton = (iconName, label, className = '') => {
    const button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: `btn d-flex align-items-center ${className}`,
      title: label,
      innerHTML: icon(iconName),
    });
    button.setAttribute('aria-label', label);
    return button;
  };
  const rowSelect = (label) => {
    const select = Object.assign(document.createElement('select'), { className: 'form-select w-auto flex-grow-0', title: label });
    select.setAttribute('aria-label', label);
    select.append(...original.map((_, index) => new Option(index + 1)));
    return select;
  };
  const fromSelect = rowSelect('Première ligne floutée');
  const toSelect = rowSelect('Dernière ligne floutée');
  const setRange = (from, to) => {
    table.dataset.blurFrom = fromSelect.value = from;
    table.dataset.blurTo = toSelect.value = to;
  };
  fromSelect.addEventListener('change', () => {
    setRange(fromSelect.value, Math.max(fromSelect.value, toSelect.value));
    reblur();
  });
  toSelect.addEventListener('change', () => {
    setRange(Math.min(fromSelect.value, toSelect.value), toSelect.value);
    reblur();
  });
  const numberButton = tableButton('hash', 'Numéroter les lignes', 'btn-outline-secondary rounded-start-pill');
  numberButton.setAttribute('aria-pressed', false);
  numberButton.addEventListener('click', () => {
    const numbered = table.classList.toggle('numbered');
    numberButton.classList.toggle('btn-outline-secondary', !numbered);
    numberButton.classList.toggle('btn-primary', numbered);
    numberButton.setAttribute('aria-pressed', numbered);
  });
  const shuffleButton = tableButton('shuffle', 'Mélanger le tableau', 'rounded-start-pill');
  shuffleButton.addEventListener('click', () => {
    sorted = { column: -1, direction: 'none' };
    show(withinRange((rows) => shuffle(rows, randomSeed())), true);
    reblur();
  });
  const resetButton = tableButton('arrow-counterclockwise', 'Réinitialiser', 'btn-outline-secondary rounded-end-pill');
  resetButton.addEventListener('click', () => {
    sorted = { column: -1, direction: 'none' };
    show(original);
    setRange(1, original.length);
    for (const th of headers) {
      th.classList.remove('blurred-column');
      setColumnHidden(th, false);
    }
    showColumns();
    reblur();
  });
  const inputGroup = (...items) => {
    const group = Object.assign(document.createElement('div'), { className: 'input-group input-group-sm w-auto' });
    group.setAttribute('role', 'group');
    group.append(...items);
    return group;
  };
  const bar = Object.assign(document.createElement('div'), { className: 'd-flex justify-content-end gap-2 mb-2' });
  bar.append(inputGroup(numberButton, fromSelect, toSelect), inputGroup(shuffleButton, resetButton));
  wrapper.before(bar);
  setRange(1, original.length);
  blurButtons.push(() => setRange(1, original.length));
  show(original);
}

function renderMarkdown(target) {
  target.innerHTML = DOMPurify.sanitize(marked.parse(currentText(), { breaks: state.lines }), { FORBID_TAGS: ['a'] });
  for (const code of target.querySelectorAll('pre code[class*="language-"]')) hljs.highlightElement(code);
  for (const table of target.querySelectorAll('table')) {
    table.classList.add('table', 'table-striped');
    table.tBodies[0]?.classList.add('table-group-divider');
    const wrapper = Object.assign(document.createElement('div'), { className: 'table-responsive' });
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
}

function showPreview() {
  if (currentText().trim()) return renderMarkdown(preview);
  preview.replaceChildren(Object.assign(document.createElement('p'), {
    className: 'text-body-secondary',
    textContent: 'Aucun texte pour l\'instant. L\'écrire dans l\'onglet Markdown, importer un fichier ou choisir un texte de la bibliothèque.',
  }));
}

function render() {
  renderMarkdown(output);
  blurButtons = [];
  blockEntries = [];
  entryOf = new Map();
  lastEntry = null;
  for (const table of output.querySelectorAll('table')) makeSortable(table, table.parentElement);
  wrapWords(output);
  if (state.lines) wrapLines(output);
  const reference = sourceReference();
  if (reference.length) {
    const footer = Object.assign(document.createElement('footer'), { className: 'form-text border-top pt-2 mt-4' });
    footer.append(...reference);
    output.append(footer);
  }
  words = [...output.querySelectorAll('.word')].filter((word) => !state.excludeComments || !word.closest('.hljs-comment'));
  wordSet = new Set(words);
  blockOf = new Map(words.map((word) => [word, word.closest('.line, pre') ?? word.parentElement.closest(BLOCK_SELECTOR)]));
  for (const block of new Set(blockOf.values())) {
    if (block && block !== output && !block.closest('table')) addBlockBlurButton(block);
  }
  wordTags.prepare();
  wordTags.restart();
  showToc();
  showLinesNotice();
}

const linesNotice = document.getElementById('lines-notice');
let linesKeptText;

function showLinesNotice() {
  linesNotice.hidden = state.source !== 'custom' || !state.lines || linesKeptText === currentText();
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
  tocButton.disabled = headings.length < 2;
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
  editSection.hidden = state.mode !== 'edit';
  studySection.hidden = state.mode !== 'study';
  studySection.parentElement.classList.toggle('pe-0', state.mode === 'study');
  scrollTo({ top: 0, behavior: 'instant' });
  if (state.mode === 'study') render();
  else fitText();
}

function setMode(mode) {
  state.mode = mode;
  save();
  showMode();
}

const lines = document.getElementById('lines');

function selectSource(key) {
  state.source = key;
  if (examples[state.source]) state.lines = examples[state.source].lines;
  lines.checked = state.lines;
  save();
  showSource();
  bootstrap.Offcanvas.getInstance(library)?.hide();
}

lines.addEventListener('change', () => {
  state.lines = lines.checked;
  save();
  render();
});

const tagCount = document.getElementById('tag-count');
const tagFree = document.getElementById('tag-free');
tagCount.append(...TAG_COUNTS.map((count) => new Option(`${count} cases`, count)));

function showTagGrid() {
  tagCount.value = state.tagCount;
  const max = Math.min(TAG_FREE_MAX, state.tagCount - 2);
  tagFree.replaceChildren(...Array.from({ length: max }, (_, index) => new Option(index + 1)));
  tagFree.value = Math.min(state.tagFree, max);
}

for (const select of [tagCount, tagFree]) {
  select.addEventListener('change', () => {
    state.tagCount = Number(tagCount.value);
    state.tagFree = Number(tagFree.value);
    showTagGrid();
    save();
    wordTags.restart();
  });
}

const excludeComments = document.getElementById('exclude-comments');
excludeComments.addEventListener('change', () => {
  state.excludeComments = excludeComments.checked;
  save();
  render();
});

const blurNumbers = {
  blurStart: document.getElementById('blur-start'),
  blurEnd: document.getElementById('blur-end'),
  blurFirst: document.getElementById('blur-first'),
  blurLast: document.getElementById('blur-last'),
  blurEvery: document.getElementById('blur-every'),
  blurFrom: document.getElementById('blur-from'),
};
const blurLetters = {
  blurMinLetters: document.getElementById('blur-min-letters'),
  blurMaxLetters: document.getElementById('blur-max-letters'),
  blurMinDigits: document.getElementById('blur-min-digits'),
  blurMaxDigits: document.getElementById('blur-max-digits'),
};
const blurSelects = { ...blurNumbers, ...blurLetters };
const blurInvert = document.getElementById('blur-invert');
const blurAll = document.getElementById('blur-all');
const blurPreview = document.getElementById('blur-preview');
const PREVIEW_SEGMENTS = [...segmenter.segment(
  'Le vieux chat gris dort 14 heures par jour sur le canapé du salon : depuis 2019, il ne chasse plus ! Et la souris ? Elle grignote ses 3 miettes… « Tranquille », dit-elle.',
)];
const PREVIEW_WORDS = PREVIEW_SEGMENTS.filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
for (const [key, select] of Object.entries(blurSelects)) {
  for (let value = validators[key](0) ? 0 : 1; value <= BLUR_RULE_MAX; value++) {
    select.append(new Option((key === 'blurMaxLetters' || key === 'blurMaxDigits') && !value ? 'Sans limite' : value, value));
  }
}

function showBlurRule() {
  for (const [key, input] of Object.entries(blurSelects)) input.value = state[key];
  blurInvert.checked = state.blurInvert;
  blurAll.checked = state.blurAll;
  for (const input of Object.values(blurNumbers)) input.disabled = state.blurAll;
  blurNumbers.blurFrom.disabled ||= !state.blurEvery;
  blurInvert.disabled = !canInvert(state);
  const flags = masked(PREVIEW_WORDS, state);
  let index = 0;
  blurPreview.replaceChildren(...PREVIEW_SEGMENTS.map(({ segment, isWordLike }) => (isWordLike
    ? Object.assign(document.createElement('span'), { className: flags[index++] ? 'blurred' : '', textContent: segment })
    : segment)));
}

for (const input of [...Object.values(blurSelects), blurInvert, blurAll]) {
  input.addEventListener('change', () => {
    for (const [key, field] of Object.entries(blurSelects)) if (validators[key](Number(field.value))) state[key] = Number(field.value);
    state.blurInvert = blurInvert.checked;
    state.blurAll = blurAll.checked;
    save();
    showBlurRule();
    wordTags.restart();
  });
}

const IMPORT_MAX_SIZE = 1024 * 1024;
const importFile = document.getElementById('import-file');
document.getElementById('import').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const [file] = importFile.files;
  importFile.value = '';
  if (!file) return;
  if (file.size > IMPORT_MAX_SIZE) {
    alert('Fichier trop volumineux : 1 Mo maximum.');
    return;
  }
  if (state.text.trim() && !confirm('Remplacer « Mon texte » par le contenu du fichier ?')) return;
  state.text = await file.text();
  save();
  showSource();
});

document.getElementById('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([currentText()], { type: 'text/markdown' }));
  Object.assign(document.createElement('a'), { href: url, download: `${sourceName()}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url));
});

clearButton.addEventListener('click', () => {
  if (!confirm('Vider « Mon texte » ? Le texte sera perdu.')) return;
  state.text = '';
  save();
  showSource();
});

const copyIcon = copyButton.querySelector('use');
let copyDone;
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(currentText());
  } catch {
    alert('Impossible de copier le texte.');
    return;
  }
  copyIcon.setAttribute('href', 'vendor/bootstrap-icons.svg#check2');
  clearTimeout(copyDone);
  copyDone = setTimeout(() => copyIcon.setAttribute('href', 'vendor/bootstrap-icons.svg#clipboard'), 1500);
});

addEventListener('resize', () => state.mode === 'edit' && fitText());
addEventListener('resize', () => placeUnderline(true));
output.addEventListener('scroll', () => placeUnderline(true), true);

document.getElementById('preview-tab').addEventListener('show.bs.tab', showPreview);
document.getElementById('markdown-tab').addEventListener('shown.bs.tab', fitText);
text.addEventListener('input', () => {
  fitText();
  state.text = text.value;
  clearButton.disabled = !state.text;
  save();
});

const THEMES = [null, 'dark', 'light'];
const THEME_LABELS = { auto: 'Thème : automatique', dark: 'Thème : sombre', light: 'Thème : clair' };
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const themeButtons = document.querySelectorAll('.theme-toggle');
const codeDark = document.getElementById('code-dark');

function setColorTheme(theme) {
  document.documentElement.dataset.bsTheme = theme;
  codeDark.disabled = theme !== 'dark';
}

function showTheme() {
  const mode = state.theme ?? 'auto';
  document.documentElement.dataset.theme = mode;
  setColorTheme(state.theme ?? (systemDark.matches ? 'dark' : 'light'));
  for (const button of themeButtons) {
    button.title = THEME_LABELS[mode];
    button.setAttribute('aria-label', THEME_LABELS[mode]);
  }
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

const textSmaller = document.getElementById('text-smaller');
const textLarger = document.getElementById('text-larger');
const textReset = document.getElementById('text-reset');

function showTextSize() {
  output.style.setProperty('--text-zoom', state.textSize / 100);
  placeUnderline(true);
  textSmaller.disabled = state.textSize <= TEXT_SIZE_MIN;
  textLarger.disabled = state.textSize >= TEXT_SIZE_MAX;
  textReset.disabled = state.textSize === 100;
}

function setTextSize(size) {
  state.textSize = Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, size));
  save();
  showTextSize();
}

textSmaller.addEventListener('click', () => setTextSize(state.textSize - TEXT_SIZE_STEP));
textLarger.addEventListener('click', () => setTextSize(state.textSize + TEXT_SIZE_STEP));
textReset.addEventListener('click', () => setTextSize(100));
const scrollTops = document.querySelectorAll('.scroll-top');
const scrollBottoms = document.querySelectorAll('.scroll-bottom');
let lastScrollY = scrollY;
let scrollIdle;

function showScrollJumps(top, bottom) {
  for (const button of scrollTops) button.classList.toggle('visible', top);
  for (const button of scrollBottoms) button.classList.toggle('visible', bottom);
}

addEventListener('scroll', () => {
  const down = scrollY > lastScrollY;
  lastScrollY = scrollY;
  const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
  showScrollJumps(!down && scrollY > 0, down && !atBottom);
  clearTimeout(scrollIdle);
  scrollIdle = setTimeout(() => showScrollJumps(false, false), 2000);
});

for (const button of scrollTops) button.addEventListener('click', () => scrollTo({ top: 0 }));
for (const button of scrollBottoms) button.addEventListener('click', () => scrollTo({ top: document.documentElement.scrollHeight }));

for (const id of ['learn', 'learn-shortcut']) {
  document.getElementById(id).addEventListener('click', () => {
    history.pushState({ study: true }, '');
    setMode('study');
  });
}
document.getElementById('back').addEventListener('click', () => history.back());
addEventListener('popstate', () => {
  bootstrap.Modal.getInstance('#options')?.hide();
  setMode(history.state?.study ? 'study' : 'edit');
});
if (state.mode === 'study' && !history.state?.study) history.pushState({ study: true }, '');

const CATEGORY_COLORS = { Poésie: 'info', Théâtre: 'warning', Révisions: 'success' };
const libraryItem = (key, label, { work, author } = {}, category) => {
  const color = CATEGORY_COLORS[category] ?? 'secondary';
  const item = Object.assign(document.createElement('button'), { type: 'button', className: 'card card-body w-100 mb-2 text-start' });
  item.append(Object.assign(document.createElement('div'), { className: 'fw-semibold', textContent: label }));
  for (const line of [work, author].filter(Boolean)) item.append(Object.assign(document.createElement('div'), { className: 'small text-body-secondary', textContent: line }));
  if (category) item.append(Object.assign(document.createElement('span'), { className: `badge rounded-pill bg-${color}-subtle text-${color}-emphasis align-self-end`, textContent: category }));
  item.dataset.source = key;
  item.addEventListener('click', () => selectSource(key));
  return item;
};
const customItem = libraryItem('custom', 'Mon texte');
customItem.firstElementChild.insertAdjacentHTML('afterbegin', icon('pencil-square'));
customItem.firstElementChild.classList.add('d-flex', 'align-items-center', 'gap-2');
libraryList.append(customItem);
for (const [key, example] of [...Map.groupBy(Object.entries(examples), ([, entry]) => entry.category).values()].flat()) {
  libraryList.append(libraryItem(key, example.label, example.source, example.category));
}

document.getElementById('reset-options').addEventListener('click', () => {
  if (!confirm('Restaurer les paramètres par défaut ?')) return;
  const { lines: oldLines, excludeComments: oldComments } = state;
  for (const [key, value] of Object.entries(DEFAULTS)) if (!KEPT_ON_RESET.includes(key)) state[key] = value;
  if (examples[state.source]) state.lines = examples[state.source].lines;
  save();
  lines.checked = state.lines;
  excludeComments.checked = state.excludeComments;
  showTagGrid();
  showBlurRule();
  showTextSize();
  if (state.lines !== oldLines || state.excludeComments !== oldComments) render();
  else wordTags.restart();
});

showSource();
lines.checked = state.lines;
excludeComments.checked = state.excludeComments;
showTagGrid();
showBlurRule();
showTextSize();
showTheme();
showMode();
