import { marked } from './vendor/marked.esm.js';
import DOMPurify from './vendor/purify.es.mjs';
import hljs from './vendor/highlight.min.js';
import { alternateMask, blurMask, blurOrders, rangeMask, randomSeed, shuffle } from './blur.js';
import { examples } from './examples.js';

const STORAGE_KEY = 'blurn';
const GENERAL_BLUR = false;

const source = document.getElementById('source');
const text = document.getElementById('text');
const sourceRef = document.getElementById('source-ref');
const importRow = document.getElementById('import-row');
const clearButton = document.getElementById('clear');
const copyButton = document.getElementById('copy');
const lettersInput = document.getElementById('letters');
const lettersValue = document.getElementById('letters-value');
const blurOrder = document.getElementById('blur-order');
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

const ALTERNATE_MAX = 5;
const RANGE_MAX = 5;
const isRangeValue = (v) => Number.isInteger(v) && v >= 1 && v <= RANGE_MAX;

const validators = {
  source: (v) => v === 'custom' || Object.hasOwn(examples, v),
  text: (v) => typeof v === 'string',
  level: (v) => Number.isInteger(v) && v >= 0 && v <= 100,
  order: (v) => blurOrders.includes(v) || v === 'alternate' || v === 'first' || v === 'last',
  mode: (v) => v === 'edit' || v === 'study',
  seed: (v) => Number.isInteger(v),
  revealAbove: (v) => typeof v === 'boolean',
  blockCount: (v) => Number.isInteger(v) && v >= 1 && v <= 5,
  theme: (v) => v === null || v === 'light' || v === 'dark',
  lines: (v) => typeof v === 'boolean',
  blurHeadings: (v) => typeof v === 'boolean',
  blurCode: (v) => typeof v === 'boolean',
  mask: (v) => v === 'blur' || v === 'underline',
  letters: (v) => Number.isInteger(v) && v >= 10 && v <= 100,
  alternateEvery: (v) => Number.isInteger(v) && v >= 2 && v <= ALTERNATE_MAX,
  alternateStart: (v) => Number.isInteger(v) && v >= 1 && v <= ALTERNATE_MAX,
  invert: (v) => typeof v === 'boolean',
  firstCount: isRangeValue,
  firstStart: isRangeValue,
  lastCount: isRangeValue,
  lastStart: isRangeValue,
  textSize: (v) => Number.isInteger(v) && v >= TEXT_SIZE_MIN && v <= TEXT_SIZE_MAX,
};

const DEFAULTS = { source: 'custom', text: '', level: 30, order: 'long', mode: 'edit', revealAbove: false, blockCount: 1, theme: null, lines: false, blurHeadings: false, blurCode: true, mask: 'blur', letters: 100, alternateEvery: 2, alternateStart: 2, firstCount: 1, firstStart: 1, lastCount: 1, lastStart: 1, invert: false, textSize: 100 };
const KEPT_ON_RESET = ['source', 'text', 'mode', 'theme'];

function load() {
  const defaults = { ...DEFAULTS, seed: randomSeed() };
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return defaults;
  }
  return Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [key, validators[key](saved?.[key]) ? saved[key] : value]),
  );
}

const state = load();
state.alternateStart = Math.min(state.alternateStart, state.alternateEvery);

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

function wrapWords(root, splitLines, blurHeadings) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const nodes = [];
  const brLines = new Map();
  const fixed = blurHeadings ? 'thead, .no-blur' : 'thead, .no-blur, h1, h2, h3, h4, h5, h6';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE && node.parentElement.closest('button')) continue;
    if (node.nodeType === Node.TEXT_NODE) {
      nodes.push({ node, line: brLines.get(node.parentElement.closest(BLOCK_SELECTOR) ?? root) ?? 0 });
    } else if (splitLines && node.tagName === 'BR') {
      const block = node.closest(BLOCK_SELECTOR) ?? root;
      brLines.set(block, (brLines.get(block) ?? 0) + 1);
    }
  }
  const blockIds = new Map();
  const blockId = (element) => blockIds.get(element) ?? blockIds.set(element, blockIds.size).get(element);
  const codeLines = new Map();
  let index = 0;
  for (const { node, line } of nodes) {
    const pre = node.parentElement.closest('pre');
    const className = node.parentElement.closest(fixed) ? 'word fixed' : 'word';
    const block = blockId(pre ?? node.parentElement.closest(BLOCK_SELECTOR) ?? root);
    const fragment = document.createDocumentFragment();
    for (const { segment, isWordLike } of segmenter.segment(node.data)) {
      if (!isWordLike) {
        if (pre) codeLines.set(pre, (codeLines.get(pre) ?? 0) + segment.split('\n').length - 1);
        fragment.append(segment);
        continue;
      }
      const span = document.createElement('span');
      span.className = className;
      span.dataset.index = index++;
      span.dataset.block = `${block}:${codeLines.get(pre) ?? line}`;
      span.textContent = segment;
      fragment.append(span);
    }
    node.replaceWith(fragment);
  }
}

let words = [];
const preview = document.getElementById('preview');
const previewText = preview.innerHTML;
let previewWords = [];

function showPreview() {
  preview.innerHTML = previewText;
  wrapWords(preview, state.lines, state.blurHeadings);
  previewWords = [...preview.querySelectorAll('.word:not(.fixed)')];
  blurWords(previewWords);
}

function applyBlur() {
  blurWords(words);
  blurWords(previewWords);
  for (const value of document.querySelectorAll('.level-value')) value.textContent = state.invert ? 100 - state.level : state.level;
  lettersValue.textContent = state.letters;
  showRepeats();
}

let repeatUnits = [];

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

function showRepeats() {
  for (const copy of output.querySelectorAll('.repeat')) {
    for (const word of copy.querySelectorAll('.word')) revealZone?.unobserve(word);
    copy.remove();
  }
  if (!GENERAL_BLUR || !state.revealAbove) return;
  for (const unit of repeatUnits) {
    let anchor = unit;
    for (let i = 1; i < state.blockCount; i++) {
      if (unit.classList.contains('line')) {
        anchor.after(Object.assign(document.createElement('br'), { className: 'repeat' }));
        anchor = anchor.nextSibling;
      }
      const copy = unit.cloneNode(true);
      copy.classList.add('repeat');
      anchor.after(copy);
      anchor = copy;
      for (const word of copy.querySelectorAll('.word')) revealZone?.observe(word);
    }
  }
}

function blurWords(list) {
  const items = list.map((word) => ({ length: [...word.textContent].length, block: word.dataset.block }));
  const masks = {
    alternate: () => alternateMask(items, state.alternateEvery, state.alternateStart),
    first: () => rangeMask(items, state.firstCount, state.firstStart, false),
    last: () => rangeMask(items, state.lastCount, state.lastStart, true),
  };
  const shown = GENERAL_BLUR
    ? (masks[state.order]?.() ?? blurMask(items, state.seed, state.level, state.order, state.lines)).map((blurred) => blurred !== state.invert)
    : list.map(() => false);
  const mask = shown.map((blurred, i) => {
    const column = columnBlur.get(list[i].closest('td')?.dataset.column);
    return (column ? column === 'blur' : blurred || !!list[i].closest('.blurred-block')) && !list[i].classList.contains('found');
  });
  list.forEach((word, i) => {
    word.classList.toggle('blurred', mask[i]);
    if (!mask[i]) {
      if (word.firstElementChild) word.textContent = word.textContent;
      word.removeAttribute('title');
      return;
    }
    const letters = [...word.textContent];
    const hidden = Math.max(1, Math.round((letters.length * (GENERAL_BLUR ? state.letters : 100)) / 100));
    const masked = Object.assign(document.createElement('span'), { className: 'masked', textContent: letters.slice(-hidden).join('') });
    word.replaceChildren(letters.slice(0, -hidden).join(''), masked);
    word.title = word.textContent;
  });
}

let revealZone;
let revealQueue = [];
let revealTimer;
const repeatsSelect = document.querySelector('[data-key="blockCount"]');

function revealNext() {
  while (revealQueue.length && (!revealQueue[0].isConnected || revealQueue[0].getBoundingClientRect().bottom < 0)) {
    revealQueue.shift().classList.add('revealed');
  }
  revealQueue.shift()?.classList.add('revealed');
  if (!revealQueue.length) stopRevealQueue();
}

function stopRevealQueue() {
  clearInterval(revealTimer);
  revealTimer = null;
}

function watchRevealZone() {
  revealZone?.disconnect();
  revealZone = null;
  revealQueue = [];
  stopRevealQueue();
  const active = GENERAL_BLUR && state.revealAbove;
  output.classList.toggle('reveal-above', active);
  repeatsSelect.disabled = !active;
  showRepeats();
  if (!active) {
    for (const word of words) word.classList.remove('revealed');
    return;
  }
  const fromBottom = parseFloat(getComputedStyle(output, '::before').bottom);
  const seen = new WeakSet();
  revealZone = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) {
      const first = !seen.has(target);
      seen.add(target);
      if (intersectionRatio < 0.99) {
        target.classList.remove('revealed');
        revealQueue = revealQueue.filter((word) => word !== target);
      } else if (first || !target.classList.contains('blurred')) target.classList.add('revealed');
      else revealQueue.push(target);
    }
    revealQueue.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (revealQueue.length && !revealTimer) revealTimer = setInterval(revealNext, 30);
  },{ rootMargin: `1000000px 0px ${-Math.round(fromBottom)}px 0px`, threshold: 0.99 });
  for (const word of output.querySelectorAll('.word')) revealZone.observe(word);
}

addEventListener('resize', () => state.mode === 'study' && watchRevealZone());

const collator = new Intl.Collator('fr', { numeric: true });
const SORT_ICONS = { none: 'arrow-down-up', asc: 'sort-alpha-down', desc: 'sort-alpha-up' };
const NEXT_DIRECTION = { none: 'asc', asc: 'desc', desc: 'none' };
const icon = (name, size = 16) =>
  `<svg width="${size}" height="${size}" fill="currentColor" class="bi" aria-hidden="true"><use href="vendor/bootstrap-icons.svg#${name}"/></svg>`;
const columnBlur = new Map();
const COLUMN_BLUR_STATES = [
  { value: undefined, icon: 'circle-half', label: 'selon les réglages' },
  { value: 'blur', icon: 'circle-fill', label: 'tous les mots floutés' },
  { value: 'clear', icon: 'circle', label: 'aucun mot flouté' },
];

function addBlockBlurButton(block) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'block-blur' });
  const show = () => {
    const blurred = block.classList.contains('blurred-block');
    const label = blurred ? 'Afficher le bloc en clair' : 'Flouter le bloc';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', blurred);
  };
  button.addEventListener('click', () => {
    block.classList.toggle('blurred-block');
    show();
    applyBlur();
  });
  show();
  if (block.tagName === 'PRE') block.before(button);
  else block.prepend(button);
}

function addColumnBlurButton(group, key, name) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-sm d-flex justify-content-center align-items-center py-1' });
  const show = () => {
    const current = COLUMN_BLUR_STATES.find((blurState) => blurState.value === columnBlur.get(key));
    const label = `Floutage de la colonne ${name} : ${current.label}`;
    button.innerHTML = icon(current.icon, 12);
    button.title = label;
    button.setAttribute('aria-label', label);
    button.classList.toggle('btn-outline-secondary', !current.value);
    button.classList.toggle('btn-primary', !!current.value);
  };
  button.addEventListener('click', () => {
    const index = COLUMN_BLUR_STATES.findIndex((blurState) => blurState.value === columnBlur.get(key));
    const next = COLUMN_BLUR_STATES[(index + 1) % COLUMN_BLUR_STATES.length].value;
    if (next) columnBlur.set(key, next);
    else columnBlur.delete(key);
    show();
    applyBlur();
  });
  show();
  group.append(button);
  return show;
}

function makeSortable(table, wrapper, tableIndex) {
  const body = table.tBodies[0];
  const headers = [...(table.tHead?.rows[0]?.cells ?? [])];
  if (!body || !headers.length) return;
  const original = [...body.rows];
  const sortButtons = [];
  const showColumnBlurs = [];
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
      button.classList.toggle('btn-outline-secondary', direction === 'none');
      button.classList.toggle('btn-primary', direction !== 'none');
      if (direction === 'none') th.removeAttribute('aria-sort');
      else th.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
    });
  };

  headers.forEach((th, column) => {
    const name = th.textContent.trim();
    const label = `Trier par ${name}`;
    const button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'btn btn-sm d-flex justify-content-center align-items-center flex-grow-1 py-1',
      title: label,
    });
    button.setAttribute('aria-label', label);
    button.insertAdjacentHTML('beforeend', icon(SORT_ICONS.none, 12));
    sortButtons.push(button);
    const group = Object.assign(document.createElement('div'), { className: 'btn-group btn-group-sm w-100 mt-1' });
    group.append(button);
    showColumnBlurs.push(addColumnBlurButton(group, `${tableIndex}:${column}`, name));
    th.append(group);
    button.addEventListener('click', () => {
      const direction = sorted.column === column ? NEXT_DIRECTION[sorted.direction] : 'asc';
      sorted = { column, direction };
      const cell = (row) => row.cells[column]?.textContent.trim() ?? '';
      const sign = direction === 'asc' ? 1 : -1;
      show(direction === 'none' ? original : [...original].sort((a, b) => sign * collator.compare(cell(a), cell(b))));
      showRepeats();
    });
  });

  const tableButton = (iconName, label, className = '') => {
    const button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: `btn btn-sm d-flex align-items-center gap-2 py-1 lh-1 ${className}`,
      innerHTML: icon(iconName, 12),
    });
    button.append(label);
    return button;
  };
  const shuffleButton = tableButton('shuffle', 'Mélanger le tableau');
  shuffleButton.addEventListener('click', () => {
    sorted = { column: -1, direction: 'none' };
    show(shuffle(original, randomSeed()), true);
    showRepeats();
  });
  const resetButton = tableButton('arrow-counterclockwise', 'Réinitialiser', 'btn-outline-secondary');
  resetButton.addEventListener('click', () => {
    sorted = { column: -1, direction: 'none' };
    show(original);
    headers.forEach((th, column) => columnBlur.delete(`${tableIndex}:${column}`));
    for (const showColumnBlur of showColumnBlurs) showColumnBlur();
    applyBlur();
  });
  const group = Object.assign(document.createElement('div'), { className: 'btn-group btn-group-sm' });
  group.setAttribute('role', 'group');
  group.append(shuffleButton, resetButton);
  const bar = Object.assign(document.createElement('div'), { className: 'd-flex justify-content-end mb-2' });
  bar.append(group);
  wrapper.before(bar);
  show(original);
}

function render() {
  output.innerHTML = DOMPurify.sanitize(marked.parse(currentText(), { breaks: state.lines }), { FORBID_TAGS: ['a'] });
  for (const code of output.querySelectorAll('pre code[class*="language-"]')) hljs.highlightElement(code);
  if (!state.blurCode) for (const pre of output.querySelectorAll('pre')) pre.classList.add('no-blur');
  if (marksText !== currentText()) {
    marks.clear();
    columnBlur.clear();
    marksText = currentText();
  }
  output.querySelectorAll('table').forEach((table, tableIndex) => {
    table.classList.add('table', 'table-striped');
    table.tBodies[0]?.classList.add('table-group-divider');
    for (const row of table.tBodies[0]?.rows ?? []) for (const cell of row.cells) cell.dataset.column = `${tableIndex}:${cell.cellIndex}`;
    const wrapper = Object.assign(document.createElement('div'), { className: 'table-responsive' });
    table.replaceWith(wrapper);
    wrapper.append(table);
    makeSortable(table, wrapper, tableIndex);
  });
  wrapWords(output, state.lines, state.blurHeadings);
  if (state.lines) wrapLines(output);
  const reference = sourceReference();
  if (reference.length) {
    const footer = Object.assign(document.createElement('footer'), { className: 'form-text border-top pt-2 mt-4' });
    footer.append(...reference);
    output.append(footer);
  }
  hideWordActions();
  const allWords = [...output.querySelectorAll('.word')];
  for (const word of allWords) showMark(word, marks.get(Number(word.dataset.index)));
  words = allWords.filter((word) => !word.classList.contains('fixed'));
  repeatUnits = [...new Set(words.map((word) => word.closest('.line, pre') ?? word.parentElement.closest(BLOCK_SELECTOR)))]
    .filter((unit) => unit && unit !== output);
  for (const unit of repeatUnits) if (!unit.closest('table')) addBlockBlurButton(unit);
  showMarks();
  applyBlur();
  watchRevealZone();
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

const wordActions = document.getElementById('word-actions');
const clearMarks = document.getElementById('clear-marks');
const marks = new Map();
let marksText;
let markedWord;

function showMark(word, mark) {
  word.classList.toggle('found', mark === 'found');
  word.classList.toggle('missed', mark === 'missed');
}

function setMark(word, mark) {
  if (mark) marks.set(Number(word.dataset.index), mark);
  else marks.delete(Number(word.dataset.index));
  showMark(word, mark);
}

function showMarks() {
  clearMarks.disabled = !marks.size;
  clearMarks.classList.toggle('btn-primary', marks.size > 0);
  clearMarks.classList.toggle('btn-outline-primary', !marks.size);
}

function hideWordActions() {
  wordActions.hidden = true;
  markedWord?.classList.remove('checking');
  markedWord = null;
}

output.addEventListener('click', (event) => {
  const word = event.target.closest('.word');
  if (!GENERAL_BLUR || !word || word.closest('.repeat')) return;
  hideWordActions();
  markedWord = word;
  word.classList.add('checking');
  wordActions.hidden = false;
  const rect = word.getBoundingClientRect();
  const left = Math.min(rect.left - 5, document.documentElement.clientWidth - wordActions.offsetWidth - 8);
  wordActions.style.left = `${Math.max(8, left) + scrollX}px`;
  wordActions.style.top = `${rect.bottom + scrollY + 10}px`;
});

wordActions.addEventListener('click', (event) => {
  const button = event.target.closest('[data-mark]');
  if (!button) return;
  setMark(markedWord, button.dataset.mark);
  hideWordActions();
  showMarks();
  applyBlur();
});

document.addEventListener('click', (event) => {
  if (!wordActions.hidden && !event.target.closest('#word-actions, #output .word')) hideWordActions();
});
document.addEventListener('keydown', (event) => event.key === 'Escape' && hideWordActions());

clearMarks.addEventListener('click', () => {
  for (const word of output.querySelectorAll('.found, .missed')) setMark(word, '');
  showMarks();
  applyBlur();
});

function showMode() {
  editSection.hidden = state.mode !== 'edit';
  studySection.hidden = state.mode !== 'study';
  setPeek(false);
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

source.addEventListener('change', () => {
  state.source = source.value;
  state.seed = randomSeed();
  if (examples[state.source]) state.lines = examples[state.source].lines;
  lines.checked = state.lines;
  save();
  showSource();
  showPreview();
});

lines.addEventListener('change', () => {
  state.lines = lines.checked;
  save();
  render();
  showPreview();
});

const blurHeadings = document.getElementById('blur-headings');
blurHeadings.addEventListener('change', () => {
  state.blurHeadings = blurHeadings.checked;
  save();
  render();
  showPreview();
});


const blurCode = document.getElementById('blur-code');
blurCode.addEventListener('change', () => {
  state.blurCode = blurCode.checked;
  save();
  render();
});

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
  state.seed = randomSeed();
  save();
  showSource();
});

document.getElementById('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([currentText()], { type: 'text/markdown' }));
  Object.assign(document.createElement('a'), { href: url, download: `${source.selectedOptions[0].text}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url));
});

clearButton.addEventListener('click', () => {
  if (!confirm('Vider « Mon texte » ? Le texte sera perdu.')) return;
  state.text = '';
  state.seed = randomSeed();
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

text.addEventListener('input', () => {
  fitText();
  state.text = text.value;
  state.seed = randomSeed();
  clearButton.disabled = !state.text;
  save();
});

function showSettings() {
  for (const select of document.querySelectorAll('[data-key="alternateStart"]')) {
    select.replaceChildren(...Array.from({ length: state.alternateEvery }, (_, i) => new Option(i + 1)));
  }
  for (const control of document.querySelectorAll('[data-key]')) control.value = state[control.dataset.key];
}

function setSetting(key, value) {
  state[key] = value;
  if (key === 'alternateEvery') state.alternateStart = value;
  save();
  showSettings();
  applyBlur();
}

document.addEventListener('input', (event) => {
  const { key } = event.target.dataset;
  if (key) setSetting(key, Number(event.target.value));
});
document.addEventListener('click', (event) => {
  const step = event.target.closest('[data-step]');
  if (!step) return;
  const range = step.parentElement.querySelector('[data-key="level"]');
  range.stepUp(Number(step.dataset.step));
  setSetting('level', Number(range.value));
});
document.getElementById('level-presets').addEventListener('click', (event) => {
  const preset = event.target.closest('[data-level]');
  if (preset) setSetting('level', Number(preset.dataset.level));
});

const blurOrderLabel = document.getElementById('blur-order-label');

const showBlurOrder = () => {
  blurOrderLabel.textContent = blurOrder.querySelector('input:checked + label').title;
  const group = ['alternate', 'first', 'last'].includes(state.order) ? state.order : 'level';
  for (const element of document.querySelectorAll('[data-show-for]')) element.hidden = element.dataset.showFor !== group;
};

const invert = document.getElementById('invert');
const invertBadge = document.getElementById('invert-badge');

function setInvert(inverted) {
  state.invert = inverted;
  invert.checked = inverted;
  showInvert();
  save();
  applyBlur();
}

function showInvert() {
  invertBadge.classList.toggle('active', state.invert);
  invertBadge.setAttribute('aria-pressed', state.invert);
}

invert.addEventListener('change', () => setInvert(invert.checked));
invertBadge.addEventListener('click', () => setInvert(!state.invert));

blurOrder.addEventListener('change', (event) => {
  state.order = event.target.value;
  save();
  showBlurOrder();
  applyBlur();
});

const maskChoice = document.getElementById('mask');
const showMask = () => {
  for (const element of [output, preview]) element.classList.toggle('mask-underline', GENERAL_BLUR && state.mask === 'underline');
};

maskChoice.addEventListener('change', (event) => {
  state.mask = event.target.value;
  save();
  showMask();
});

lettersInput.addEventListener('input', () => {
  state.letters = Number(lettersInput.value);
  save();
  applyBlur();
});

const revealAbove = document.getElementById('reveal-above');
revealAbove.addEventListener('change', () => {
  state.revealAbove = revealAbove.checked;
  save();
  watchRevealZone();
});

const peek = document.getElementById('peek');
const setPeek = (active) => {
  output.classList.toggle('peek', active);
  peek.classList.toggle('active', active);
  peek.setAttribute('aria-pressed', active);
};

peek.addEventListener('click', () => setPeek(!output.classList.contains('peek')));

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

document.getElementById('learn').addEventListener('click', () => {
  history.pushState({ study: true }, '');
  setMode('study');
});
document.getElementById('back').addEventListener('click', () => history.back());
addEventListener('popstate', () => {
  bootstrap.Modal.getInstance('#options')?.hide();
  setMode(history.state?.study ? 'study' : 'edit');
});
if (state.mode === 'study' && !history.state?.study) history.pushState({ study: true }, '');

const groups = Map.groupBy(Object.entries(examples), ([, example]) => example.category);
for (const [category, entries] of groups) {
  const group = Object.assign(document.createElement('optgroup'), { label: category });
  for (const [key, example] of entries) group.append(new Option(example.label, key));
  source.append(group);
}
function showOptions() {
  showSettings();
  state.level = Number(document.querySelector('[data-key="level"]').value);
  blurOrder.querySelector(`input[value="${state.order}"]`).checked = true;
  showBlurOrder();
  invert.checked = state.invert;
  showInvert();
  maskChoice.querySelector(`input[value="${state.mask}"]`).checked = true;
  showMask();
  lettersInput.value = state.letters;
  revealAbove.checked = state.revealAbove;
  lines.checked = state.lines;
  blurHeadings.checked = state.blurHeadings;
  blurCode.checked = state.blurCode;
  showPreview();
}

document.getElementById('reset-options').addEventListener('click', () => {
  if (!confirm('Restaurer les paramètres par défaut ?')) return;
  for (const [key, value] of Object.entries(DEFAULTS)) if (!KEPT_ON_RESET.includes(key)) state[key] = value;
  if (examples[state.source]) state.lines = examples[state.source].lines;
  save();
  showOptions();
  showTextSize();
  render();
});

source.value = state.source;
showSource();
showOptions();
showTextSize();
showTheme();
showMode();
