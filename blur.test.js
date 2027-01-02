import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, autoScope, blurRate, canInvert, cardBody, cardInfo, cardPrompt, effectiveRule, firstLine, fitsLength, joinsBackslash, leftLabel, masked, nextLevel, pairGroups, readingTime, scoreRate, sentenceGroups, sessionTime, shuffle, splitElision, unwrapMarkdown, usefulLevels, webUrl, wordCount, wordSegments } from './blur.js';

test('sessionTime gives the time left and stays within the session', () => {
  const duration = 5 * 60000;
  assert.deepEqual(sessionTime(duration, duration, 0), { minutes: 5, seconds: 300, rate: 100 });
  assert.deepEqual(sessionTime(duration, duration, 150000), { minutes: 3, seconds: 150, rate: 50 });
  assert.equal(sessionTime(duration, duration, duration - 1).minutes, 1);
  assert.deepEqual(sessionTime(duration, duration, duration * 2), { minutes: 0, seconds: 0, rate: 0 });
  assert.deepEqual(sessionTime(duration, duration, -duration), { minutes: 5, seconds: 300, rate: 100 });
});

test('sessionTime counts the same second when a tick comes slightly early or late', () => {
  const duration = 5 * 60000;
  assert.equal(sessionTime(duration, duration, duration - 10020).seconds, 10);
  assert.equal(sessionTime(duration, duration, duration - 9980).seconds, 10);
});

test('leftLabel shows minutes, then steps of 10 seconds, then each of the last 10 seconds', () => {
  const label = (seconds) => leftLabel(sessionTime(seconds * 1000, 5 * 60000, 0));
  assert.deepEqual([61, 60, 51].map(label), ['2 min', '1 min', '1 min']);
  assert.deepEqual([50, 41, 40, 11].map(label), ['50 s', '50 s', '40 s', '20 s']);
  assert.deepEqual([10, 9, 1].map(label), ['10 s', '9 s', '1 s']);
});

test('wordCount counts the words without the Markdown marks', () => {
  assert.equal(wordCount('# Le mot\n\n**Braves** gens, prenez garde'), 6);
  assert.equal(wordCount('| be | was |\n|---|:---:|\n| l’arbre | peut-être |'), 4);
  assert.equal(wordCount('1. Premier point\n2) Second'), 3);
  assert.equal(wordCount('| 7 × 8 | 56 |'), 2);
  assert.equal(wordCount(' \n'), 0);
});

test('cardInfo reads the leading comment and cardBody removes it', () => {
  const body = '\n\n# La Cigale et la Fourmi\n\nLa cigale <!-- note: reste -->';
  const text = `<!--\nauteur: Jean de La Fontaine\nSource : Fables : livre I\nlien: https://fr.wikisource.org/wiki/Fables\ninconnu: x\nsans valeur\n-->${body}`;
  assert.deepEqual(cardInfo(text), { author: 'Jean de La Fontaine', source: 'Fables : livre I', url: 'https://fr.wikisource.org/wiki/Fables' });
  assert.equal(cardBody(text), body);
  assert.equal(wordCount(text), wordCount(body));
  assert.equal(firstLine(text), 'La Cigale et la Fourmi');
  assert.deepEqual(cardInfo('<!-- auteur: Hugo -->\r\n<!-- lien: javascript:alert(1) -->\r\n# Titre'), { author: 'Hugo' });
  for (const plain of ['# Titre\n<!-- auteur: Hugo -->', '<!-- auteur: Hugo', '---\nauteur: Hugo\n---', '']) {
    assert.deepEqual(cardInfo(plain), {});
    assert.equal(cardBody(plain), plain);
  }
});

test('webUrl accepts web pages only, with or without the scheme', () => {
  assert.equal(webUrl(' https://fr.wikipedia.org/wiki/Atome '), 'https://fr.wikipedia.org/wiki/Atome');
  assert.equal(webUrl('fr.wikipedia.org/wiki/Atome'), 'https://fr.wikipedia.org/wiki/Atome');
  for (const text of ['', 'atome', 'https://', 'deux mots.fr', 'javascript:alert(1)', 'file:///etc/hosts.txt', 'data:text/html,a.b']) assert.equal(webUrl(text), '', text);
});

test('cardPrompt includes the subject, the rules of the kind, and the document only when asked', () => {
  const lesson = cardPrompt({ subject: ' La photosynthèse ', kind: 'lesson', document: false });
  assert.match(lesson, /^Crée une fiche à mémoriser sur : La photosynthèse\n\n/);
  assert.doesNotMatch(lesson, /ci-joint|un vers par ligne|Niveau/);
  assert.match(lesson, /reste sur l’essentiel[\s\S]*en gras[\s\S]*Ne répète pas[\s\S]*Définis chaque notion[\s\S]*une seule information par case[\s\S]*sans LaTeX/);
  assert.match(cardPrompt({ subject: 'Les animaux', kind: 'vocabulary', document: false }), /reste sur l’essentiel/);
  assert.doesNotMatch(cardPrompt({ subject: 'Le Lac', kind: 'poem', document: false }), /essentiel|en gras/);
  assert.match(cardPrompt({ subject: 'Les volcans', kind: 'lesson', level: '4e', document: false }), /Les volcans\nNiveau : 4e, en France\.[\s\S]*« # Titre \(4e\) »/);
  assert.match(lesson, /un titre « # »\.\n/);
  assert.match(cardPrompt({ subject: 'Le Lac', kind: 'poem', document: true }), /uniquement sur le document ci-joint[\s\S]*un vers par ligne/);
  assert.equal(cardPrompt({ subject: '  ', kind: 'lesson', document: false }), '');
  const url = 'https://fr.wikipedia.org/wiki/Atome';
  assert.equal(cardPrompt({ subject: '  ', kind: 'lesson', document: true, url }), '');
  assert.match(cardPrompt({ subject: 'L’atome', kind: 'lesson', url }), /^Crée une fiche à mémoriser sur : L’atome\nVérifie les dates, les chiffres et les termes avec cette page : https:\/\/fr\.wikipedia\.org\/wiki\/Atome\nEn cas de différence/);
  assert.match(cardPrompt({ subject: 'L’atome', kind: 'lesson', document: true, url }), /uniquement sur le document ci-joint \(texte ou photo\)\.\nVérifie les dates/);
  assert.match(cardPrompt({ subject: 'Le Lac', kind: 'poem', url }), /mot pour mot depuis cette page : https[^\n]*\n[^\n]*ne crée pas la fiche/);
  assert.match(cardPrompt({ subject: 'Le Lac', kind: 'poem', document: true, url }), /ci-joint \(texte ou photo\)\.\nVérifie/);
  assert.doesNotMatch(cardPrompt({ subject: 'L’atome', kind: 'lesson', url: 'atome' }), /page/);
  assert.match(cardPrompt({ subject: 'Le Lac', kind: 'poem', url }), /<!--\nauteur: …\nsource: …\nlien: https:\/\/fr\.wikipedia\.org\/wiki\/Atome\n-->$/);
  assert.match(cardPrompt({ subject: 'L’atome', kind: 'lesson', url }), /ni d’autre commentaire[\s\S]*:\n<!--\nlien: [^\n]*\n-->$/);
  assert.doesNotMatch(lesson, /<!--|mets le commentaire|autre commentaire/);
});

test('unwrapMarkdown removes the Markdown code block around a whole text, and nothing else', () => {
  assert.equal(unwrapMarkdown('```markdown\n# Titre\n\nTexte\n```\n'), '# Titre\n\nTexte');
  assert.equal(unwrapMarkdown('````md\n```js\na\n```\n````'), '```js\na\n```');
  assert.equal(unwrapMarkdown('```js\nconst a = 1;\n```'), '```js\nconst a = 1;\n```');
  assert.equal(unwrapMarkdown('# Titre\n\n```md\na\n```'), '# Titre\n\n```md\na\n```');
});

test('wordSegments keeps a minus sign with its number or its letter when math is enabled outside code, text unchanged', () => {
  const words = (text, math = true, code = false) => wordSegments(text, math, code).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  assert.deepEqual(words('de charge -e et (-e)'), ['de', 'charge', '-e', 'et', '-e']);
  assert.deepEqual(words('x = -b'), ['x', '=', '-b']);
  assert.deepEqual(words('-5 °C, -2x, -x²'), ['-5', 'C', '-2x', '-x²']);
  assert.deepEqual(words('-5 + 3'), ['-5 + 3']);
  assert.deepEqual(words('N = A - Z'), ['N', '=', 'A', '-', 'Z']);
  assert.deepEqual(words("- oui -non -l'eau"), ['oui', 'non', "l'eau"]);
  assert.deepEqual(words('peut-être a-b 2-3'), ['peut-être', 'a-b', '2-3']);
  assert.deepEqual(words('charge -e', false), ['charge', 'e']);
  assert.deepEqual(words('ls -l', true, true), ['ls', '-l']);
  for (const text of ['de charge -e et (-e)', '-5 + 3', 'x = -b', '-x²', "-l'eau"]) {
    assert.equal(wordSegments(text, true).map(({ segment }) => segment).join(''), text);
  }
});

test('readingTime rounds to the minute, and says when it is shorter', () => {
  assert.equal(readingTime(771, 250), '3 min');
  assert.equal(readingTime(771, 100), '8 min');
  assert.equal(readingTime(78, 250), '< 1 min');
});

test('firstLine returns the first meaningful line without its Markdown marks, or an empty string', () => {
  assert.equal(firstLine('\n\nComme je descendais des Fleuves impassibles,\nJe ne me sentis plus'), 'Comme je descendais des Fleuves impassibles,');
  assert.equal(firstLine('# Le Bateau ivre\n\nComme je descendais'), 'Le Bateau ivre');
  assert.equal(firstLine('### Partie 1 ##\n# Titre'), 'Partie 1');
  assert.equal(firstLine('> - **Acte I**, scène 2'), 'Acte I, scène 2');
  assert.equal(firstLine('---\n1. Premier point'), 'Premier point');
  assert.equal(firstLine('```js\nconst a = 1;\n```'), 'const a = 1;');
  assert.equal(firstLine('| Base verbale | Prétérit | Participe passé |\n|---|:---:|---|\n| be | was | been |'), 'Base verbale · Prétérit · Participe passé');
  assert.equal(firstLine('|  |  |\n|---|---|\n| be | was |'), 'be · was');
  assert.equal(firstLine(''), '');
});

test('canInvert needs some words left in clear: no blur all, a margin or an exclusion', () => {
  const rule = { blurAll: true, blurStart: 0, blurEnd: 0, blurShortLetters: 0, blurLongLetters: 0, blurShortDigits: 0, blurLongDigits: 0 };
  assert.equal(canInvert(rule), false);
  assert.equal(canInvert({ ...rule, blurAll: false }), true);
  assert.equal(canInvert({ ...rule, blurStart: 1 }), true);
  assert.equal(canInvert({ ...rule, blurEnd: 1 }), true);
  assert.equal(canInvert({ ...rule, blurShortLetters: 1 }), true);
  assert.equal(canInvert({ ...rule, blurLongLetters: 5 }), true);
  assert.equal(canInvert({ ...rule, blurShortDigits: 1 }), true);
  assert.equal(canInvert({ ...rule, blurLongDigits: 3 }), true);
});

test('effectiveRule drops the settings without effect: selection under blur all, impossible invert', () => {
  const rule = {
    blurAll: false, blurStart: 0, blurEnd: 0, blurFirst: 2, blurLast: 1, blurEvery: 3, blurInvert: true,
    blurShortLetters: 0, blurLongLetters: 0, blurShortDigits: 0, blurLongDigits: 0,
  };
  assert.deepEqual(effectiveRule(rule), rule);
  assert.deepEqual(effectiveRule({ ...rule, blurAll: true }), { ...rule, blurAll: true, blurFirst: 0, blurLast: 0, blurEvery: 0, blurInvert: false });
  assert.deepEqual(effectiveRule({ ...rule, blurAll: true, blurStart: 1 }), { ...rule, blurAll: true, blurStart: 1, blurFirst: 0, blurLast: 0, blurEvery: 0 });
});

test('fitsLength excludes the words and numbers up to N or from M characters, each limit off when 0', () => {
  const texts = ['à', 'le', 'chat', 'élève', 'paisiblement', '7', '42', '1789'];
  const none = { blurShortLetters: 0, blurLongLetters: 0, blurShortDigits: 0, blurLongDigits: 0 };
  const fits = (changes) => texts.filter((text) => fitsLength(text, { ...none, ...changes }));
  assert.deepEqual(fits({}), texts);
  assert.deepEqual(fits({ blurShortLetters: 2 }), ['chat', 'élève', 'paisiblement', '7', '42', '1789']);
  assert.deepEqual(fits({ blurShortLetters: 1, blurLongLetters: 6 }), ['le', 'chat', 'élève', '7', '42', '1789']);
  assert.deepEqual(fits({ blurShortDigits: 1, blurLongDigits: 4 }), ['à', 'le', 'chat', 'élève', 'paisiblement', '42']);
  assert.deepEqual(fits({ blurShortLetters: 5, blurLongLetters: 6, blurShortDigits: 4 }), []);
});

test('masked picks the blurred words of a block between its margins, rules adding up, or the others when inverted', () => {
  const rule = {
    blurAll: false, blurStart: 1, blurEnd: 1, blurFirst: 0, blurLast: 0, blurEvery: 0, blurInvert: false,
    blurShortLetters: 0, blurLongLetters: 0, blurShortDigits: 0, blurLongDigits: 0,
  };
  const show = (count, changes) => masked(Array(count).fill('x'), { ...rule, ...changes }).map(Number).join('');
  assert.equal(show(8, { blurAll: true }), '01111110');
  assert.equal(show(8, { blurAll: true, blurFirst: 2, blurInvert: true }), '10000001');
  assert.equal(show(8, { blurAll: true, blurStart: 0, blurEnd: 0, blurInvert: true }), '11111111');
  assert.equal(show(8), '00000000');
  assert.equal(show(8, { blurInvert: true }), '11111111');
  assert.equal(show(8, { blurFirst: 2 }), '01100000');
  assert.equal(show(8, { blurLast: 1 }), '00000010');
  assert.equal(show(8, { blurFirst: 2, blurLast: 1 }), '01100010');
  assert.equal(show(8, { blurEvery: 2 }), '01010100');
  assert.equal(show(8, { blurEvery: 3 }), '01001000');
  assert.equal(show(8, { blurEvery: 3, blurInvert: true }), '10110111');
  assert.equal(show(2, { blurFirst: 2 }), '00');
  assert.equal(show(1, { blurFirst: 2, blurStart: 3 }), '0');
  assert.equal(show(0, { blurAll: true }), '');
  const bold = [true, false, true, true];
  const showBold = (changes) => masked(Array(4).fill('x'), { ...rule, blurStart: 0, blurEnd: 0, ...changes }, bold).map(Number).join('');
  assert.equal(showBold({ blurBold: true }), '1011');
  assert.equal(showBold({ blurBold: false }), '0000');
  assert.equal(show(4, { blurBold: true }), '0000');
  const texts = ['le', 'chat', 'dort', '14', 'heures'];
  const filtered = (changes) => masked(texts, { ...rule, blurAll: true, blurStart: 0, blurEnd: 0, ...changes }).map(Number).join('');
  assert.equal(filtered({ blurShortLetters: 3 }), '01111');
  assert.equal(filtered({ blurShortLetters: 3, blurInvert: true }), '10000');
  assert.equal(filtered({ blurLongDigits: 2, blurInvert: true }), '00010');
  assert.equal(filtered({ blurFirst: 1, blurShortLetters: 3 }), '01111');
  assert.equal(masked(texts, { ...rule, blurFirst: 2, blurShortLetters: 2, blurInvert: true }).map(Number).join(''), '10011');
});

test('wordSegments keeps $, @, # and ? before a word, hyphenated words and percentages together, text unchanged', () => {
  const words = (text) => wordSegments(text).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const join = (text) => wordSegments(text).map(({ segment }) => segment).join('');
  const samples = ['$name = $user->id;', '@Override #main # titre', 'peut-être c\'est-à-dire - fin', '50% de 3 % et x%', 'git --oneline -n', '?Xxx et a?.b, vraiment ?', '($$) : $$b et $b = \'a\''];
  assert.deepEqual(words(samples[0]), ['$name', '$user', 'id']);
  assert.deepEqual(words(samples[1]), ['@Override', '#main', 'titre']);
  assert.deepEqual(words(samples[2]), ['peut-être', 'c\'est-à-dire', 'fin']);
  assert.deepEqual(words(samples[3]), ['50%', 'de', '3 %', 'et', 'x']);
  assert.deepEqual(words(samples[4]), ['git', 'oneline', 'n']);
  assert.deepEqual(words(samples[5]), ['?Xxx', 'et', 'a', 'b', 'vraiment']);
  assert.deepEqual(words(samples[6]), ['$$', '$$b', 'et', '$b', 'a']);
  for (const text of samples) assert.equal(join(text), text);
});

test('wordSegments keeps an elision with its word, whatever the apostrophe or a stray space, outside code, text unchanged', () => {
  const words = (text, code = false) => wordSegments(text, true, code).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const samples = {
    'l\'imparfait et l’imparfait': ['l\'imparfait', 'et', 'l’imparfait'],
    'l‘imparfait, l´imparfait, l`imparfait, l′imparfait': ['l‘imparfait', 'l´imparfait', 'l`imparfait', 'l′imparfait'],
    'l\' imparfait, l’ imparfait, l’\u00a0imparfait': ['l\' imparfait', 'l’ imparfait', 'l’\u00a0imparfait'],
    'L´Imparfait, QU´IL': ['L´Imparfait', 'QU´IL'],
    'jusqu´à aujourd´hui, quelqu´un': ['jusqu´à', 'aujourd´hui', 'quelqu´un'],
    'c´est-à-dire l´arc-en-ciel': ['c´est-à-dire', 'l´arc-en-ciel'],
    'la lettre \'l\' est là': ['la', 'lettre', 'l', 'est', 'là'],
    'le \'mot\' cité': ['le', 'mot', 'cité'],
    'l\'\nimparfait': ['l', 'imparfait'],
    'l\' et \'c\'': ['l\' et', 'c'],
    'l\'': ['l'],
  };
  for (const [text, expected] of Object.entries(samples)) {
    assert.deepEqual(words(text), expected, text);
    assert.equal(wordSegments(text, true).map(({ segment }) => segment).join(''), text);
  }
  assert.deepEqual(words('l´x n\' b', true), ['l', 'x', 'n', 'b']);
});

test('splitElision returns the elision ending a text when the next text completes the word', () => {
  assert.equal(splitElision('Conjuguer à l\'', 'imparfait'), 'l\'');
  assert.equal(splitElision('l’', 'imparfait'), 'l’');
  assert.equal(splitElision('Avec l\' ', 'imparfait'), 'l\' ');
  assert.equal(splitElision('Avec l\'', ' imparfait'), 'l\'');
  assert.equal(splitElision('Avec l', '\'imparfait'), 'l');
  assert.equal(splitElision('Jusqu’', 'ici'), 'Jusqu’');
  assert.equal(splitElision('Avec l', 'imparfait'), '');
  assert.equal(splitElision('Avec l\'', ', puis'), '');
  assert.equal(splitElision('la lettre \'l\' ', 'est'), '');
  assert.equal(splitElision('le bol\'', 'imparfait'), '');
  assert.equal(splitElision('', 'imparfait'), '');
});

test('wordSegments joins math expressions into blocks only when math is enabled, text unchanged', () => {
  const words = (text, math = true) => wordSegments(text, math).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const join = (text) => wordSegments(text, true).map(({ segment }) => segment).join('');
  const samples = {
    'x²+1=y et x² + 1': ['x²+1', 'y', 'et', 'x²', '+', '1'],
    'Si a = b alors': ['Si', 'a', '=', 'b', 'alors'],
    'f(x)=√x': ['f', 'x', '√x'],
    '(a+b)², ∞': ['a+b', '²', '∞'],
    '½+¼ et ½ litre': ['½+¼', 'et', '½', 'litre'],
    'x - 1, 10-20, x² - 1, a − b': ['x', '-', '1', '10-20', 'x²', '-', '1', 'a', '−', 'b'],
    'Paris - Lyon, c\'est-à-dire - fin': ['Paris', 'Lyon', 'c\'est-à-dire', 'fin'],
    'm(X) - m(Y), 2x - (a+b)': ['m', 'X', '-', 'm', 'Y', '2x', '-', 'a+b'],
    'Hugo (1802) - (1885), - a, plan A - Paris': ['Hugo', '1802', '1885', 'a', 'plan', 'A', 'Paris'],
    'x → ∞': ['x', '∞'],
    'x =\ny': ['x', '=', 'y'],
    'a == b, ===': ['a', 'b'],
    '$c = &$a; $c++ (&)': ['$c', '=', '&$a', '$c++', '&'],
    '<html>...</html>, a < b, c>d, a=b': ['html', 'html', 'a', 'b', 'c', 'd', 'a', 'b'],
    'a || b, x|y': ['a', 'b', 'x', 'y'],
  };
  for (const [text, expected] of Object.entries(samples)) {
    assert.deepEqual(words(text), expected, text);
    assert.equal(join(text), text);
  }
  assert.deepEqual(words('x² + 1', false), ['x', '1']);
  const code = (text) => wordSegments(text, true, true).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  assert.deepEqual(code('$c--; $a - $b; Paris - Lyon'), ['$c--', '$a', '-', '$b', 'Paris', '-', 'Lyon']);
  assert.deepEqual(code('$this->headers->get(\'a\')'), ['$this', 'headers', 'get', 'a']);
  assert.deepEqual(code('->headers->'), ['headers']);
  assert.deepEqual(code('$a?->b, [\'k\' => 1, $x=>$y]'), ['$a', 'b', 'k', '1', '$x', '$y']);
  assert.deepEqual(code('$a = 1'), ['$a', '1']);
  assert.deepEqual(code('$a <=> $b; $a >= 2'), ['$a', '$b', '$a', '2']);
  assert.deepEqual(words('x => x² -> y'), ['x', 'x²', 'y']);
  for (const text of ['$this->headers->get(\'a\')', '$a?->b => $c <=> $d-->']) {
    assert.equal(wordSegments(text, true, true).map(({ segment }) => segment).join(''), text);
  }
});

test('wordSegments joins operations made only of numbers and basic operators, spaces included, when math is enabled outside code', () => {
  const words = (text, math = true, code = false) => wordSegments(text, math, code).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const samples = {
    '7 × 8': ['7 × 8'],
    '7×8': ['7×8'],
    '7 × 8 = 56': ['7 × 8', '=', '56'],
    'Soit 12 + 3 - 5 pommes': ['Soit', '12 + 3 - 5', 'pommes'],
    '16 ÷ 4, 8 / 2, 3 * 2, 9 − 1': ['16 ÷ 4', '8 / 2', '3 * 2', '9 − 1'],
    '2,5 + 50 %, 10% × 3, 10 % × 3': ['2,5 + 50 %', '10% × 3', '10 % × 3'],
    '97 % et 3\u202f%, 4\u00a0%, x%, en %': ['97 %', 'et', '3\u202f%', '4\u00a0%', 'x', 'en', '%'],
    '2,5 % de 10 000 %, 5\n%': ['2,5 %', 'de', '10 000 %', '5', '%'],
    '2020 - 2024 et 12/05/2026': ['2020 - 2024', 'et', '12/05/2026'],
    '(2 + 3) × 4': ['2 + 3', '×', '4'],
    '7 x 8': ['7', 'x', '8'],
    '5 × 3 + y': ['5 × 3', '+', 'y'],
    'y + 5 × 3': ['y', '+', '5 × 3'],
    '12 + 3x': ['12', '+', '3x'],
    '1 000 + 5 = 1 005': ['1 000 + 5', '=', '1 005'],
    '10 000 000 × 2,5': ['10 000 000 × 2,5'],
    '1\u202f000 + 5': ['1\u202f000 + 5'],
    'En 2020 300 personnes': ['En', '2020', '300', 'personnes'],
    '7 ×\n8': ['7', '×', '8'],
    'Exercice - 7 × 8': ['Exercice', '7 × 8'],
  };
  for (const [text, expected] of Object.entries(samples)) {
    assert.deepEqual(words(text), expected, text);
    assert.equal(wordSegments(text, true).map(({ segment }) => segment).join(''), text);
  }
  assert.deepEqual(words('7 × 8 = 56', false), ['7', '8', '56']);
  assert.deepEqual(words('5 + 3', true, true), ['5', '+', '3']);
  assert.deepEqual(words('97 %', false), ['97 %']);
  assert.deepEqual(words('5 % 2', true, true), ['5', '2']);
  assert.deepEqual(words('$a % 2', true, true), ['$a', '2']);
});

test('wordSegments keeps a slash with the word on its left, and asks for a lone slash when math is enabled outside code, text unchanged', () => {
  const words = (text, math = true, code = false) => wordSegments(text, math, code).filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const samples = {
    'var/cache/prod': ['var/', 'cache/', 'prod'],
    '/var/www/ et ./bin/console': ['var/', 'www/', 'et', 'bin/', 'console'],
    'https://blurn.fr/app': ['https', 'blurn.fr/', 'app'],
    'km/h, et/ou': ['km/', 'h', 'et/', 'ou'],
    'Sons /t/ ou (/ɪd/, /tʃ/)': ['Sons', 't', 'ou', 'ɪd', 'tʃ'],
    'a / b': ['a', '/', 'b'],
    'x / 2 + 1': ['x', '/', '2 + 1'],
    '6 / 2, 6/2, 12/05/2024': ['6 / 2', '6/2', '12/05/2024'],
  };
  for (const [text, expected] of Object.entries(samples)) {
    assert.deepEqual(words(text), expected, text);
    assert.equal(wordSegments(text, true).map(({ segment }) => segment).join(''), text);
  }
  assert.deepEqual(words('var/cache a / b', false), ['var/', 'cache', 'a', 'b']);
  assert.deepEqual(words('cd var/cache; $a / $b', true, true), ['cd', 'var/', 'cache', '$a', '$b']);
});

test('joinsBackslash needs a word before, and a word of at least two characters after', () => {
  assert.equal(joinsBackslash('use Symfony', 'My'), true);
  assert.equal(joinsBackslash('Été', 'Éa'), true);
  assert.equal(joinsBackslash('String', 'u;'), false);
  assert.equal(joinsBackslash('App', '{User}'), false);
  assert.equal(joinsBackslash('new ', 'App'), false);
  assert.equal(joinsBackslash('', 'App'), false);
});

test('wordSegments keeps a backslash with the word on its left, except before a single letter, inside and outside code, text unchanged', () => {
  const samples = {
    'Symfony\\My\\Current\\Component': ['Symfony\\', 'My\\', 'Current\\', 'Component'],
    '\\App\\Entity': ['App\\', 'Entity'],
    'Symfony\\': ['Symfony\\'],
    'C:\\Users\\Jean': ['C', 'Users\\', 'Jean'],
    '"Hello\\n"': ['Hello', 'n'],
    'App\\{Foo}': ['App', 'Foo'],
  };
  for (const [text, expected] of Object.entries(samples)) {
    for (const code of [false, true]) {
      const segments = wordSegments(text, true, code);
      assert.deepEqual(segments.filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment), expected, text);
      assert.equal(segments.map(({ segment }) => segment).join(''), text);
    }
  }
});

test('scoreRate rounds down, so that 100 means no failed word', () => {
  assert.equal(scoreRate(20, 0), 100);
  assert.equal(scoreRate(20, 2), 90);
  assert.equal(scoreRate(319, 1), 99);
  assert.equal(scoreRate(7, 7), 0);
});

test('blurRate keeps 0 for no blurred word and 100 for all of them', () => {
  assert.equal(blurRate(12, 0), 0);
  assert.equal(blurRate(319, 1), 1);
  assert.equal(blurRate(12, 6), 50);
  assert.equal(blurRate(319, 318), 99);
  assert.equal(blurRate(12, 12), 100);
});

test('usefulLevels keeps the order whatever the number of blurred words, and drops the empty levels but the first', () => {
  assert.deepEqual(usefulLevels([[], ['a', 'b'], ['b', 'c', 'd'], ['a'], ['a', 'b', 'c', 'd']]), [0, 1, 2, 3, 4]);
  assert.deepEqual(usefulLevels([[], [], ['b'], ['a'], ['a', 'b']]), [0, 2, 3, 4]);
});

test('usefulLevels drops a level blurring the same words as a higher one, but keeps the first and the last', () => {
  assert.deepEqual(usefulLevels([[], ['a'], ['b'], ['a'], ['a', 'b']]), [0, 2, 3, 4]);
  assert.deepEqual(usefulLevels([[], ['a'], [], ['a'], ['a']]), [0, 4]);
});

test('nextLevel without a mistake jumps from the first to the last, then goes up one by one, and ends after the last', () => {
  assert.equal(nextLevel([0, 1, 2, 3], 0, 0), 3);
  assert.equal(nextLevel([0, 1, 2, 3], 1, 0), 2);
  assert.equal(nextLevel([0, 1, 2, 3], 2, 0), 3);
  assert.equal(nextLevel([0, 1, 2, 3], 3, 0), undefined);
  assert.equal(nextLevel([0, 3], 0, 0), 3);
  assert.equal(nextLevel([0], 0, 0), undefined);
});

test('nextLevel stays with one mistake, goes down one level from two, and never below the first', () => {
  for (const level of [0, 1, 2, 3]) assert.equal(nextLevel([0, 1, 2, 3], level, 1), level);
  assert.equal(nextLevel([0, 1, 2, 3], 3, 2), 2);
  assert.equal(nextLevel([0, 1, 2, 3], 2, 5), 1);
  assert.equal(nextLevel([0, 1, 2, 3], 1, 2), 0);
  assert.equal(nextLevel([0, 1, 2, 3], 0, 2), 0);
  assert.equal(nextLevel([0, 3], 3, 2), 0);
});

test('LEVELS go straight from reading to reciting, a struggling group climbing back through the halves, which a single word skips', () => {
  const levelsOf = (...words) => usefulLevels(LEVELS.map(({ rule }) => words.filter((_, index) => masked(words, rule)[index])));
  const climb = (levels, ...mistakes) => {
    const path = [];
    for (let level = levels[0]; level !== undefined; level = nextLevel(levels, level, mistakes.shift() ?? 0)) path.push(LEVELS[level].name);
    return path;
  };
  const levels = levelsOf('le', 'vieux', 'chat', 'gris', 'dort', 'sur', 'le', 'canapé');
  assert.deepEqual(levels.map((level) => LEVELS[level].name), ['Lire', 'Moitié 1', 'Moitié 2', 'Tout flou']);
  assert.deepEqual(climb(levels), ['Lire', 'Tout flou']);
  assert.deepEqual(climb(levels, 0, 1), ['Lire', 'Tout flou', 'Tout flou']);
  assert.deepEqual(climb(levels, 0, 2, 2), ['Lire', 'Tout flou', 'Moitié 2', 'Moitié 1', 'Moitié 2', 'Tout flou']);
  assert.deepEqual(climb(levelsOf('chat')), ['Lire', 'Tout flou']);
  assert.deepEqual(climb(levels.slice(0, 3)), ['Lire', 'Moitié 2']);
  assert.deepEqual(climb(levels.slice(0, 3), 0, 2), ['Lire', 'Moitié 2', 'Moitié 1', 'Moitié 2']);
  assert.deepEqual(climb(levels.slice(0, 1)), ['Lire']);
});

test('sentenceGroups joins sentences until a group reaches the minimum, a short last group going to the previous one', () => {
  assert.deepEqual(sentenceGroups([], 7), []);
  assert.deepEqual(sentenceGroups([3], 7), [0]);
  assert.deepEqual(sentenceGroups([7, 7, 7], 7), [0, 1, 2]);
  assert.deepEqual(sentenceGroups([2, 12, 3, 4], 7), [0, 0, 1, 1]);
  assert.deepEqual(sentenceGroups([8, 2], 7), [0, 0]);
  assert.deepEqual(sentenceGroups([1, 1, 9, 2, 3], 7), [0, 0, 0, 0, 0]);
});

test('autoScope blurs a single column as a column, and several ones by cell, or by row as soon as a cell has more than 7 words', () => {
  assert.equal(autoScope(1, [1, 1, 1]), 'column');
  assert.equal(autoScope(1, [12, 3]), 'column');
  assert.equal(autoScope(2, [1, 7, 2, 7]), 'cell');
  assert.equal(autoScope(2, [1, 7, 2, 8]), 'row');
  assert.equal(autoScope(5, [3, 3, 3, 3, 3]), 'cell');
  assert.equal(autoScope(2, []), 'cell');
});

test('pairGroups joins items two by two, a last one alone going to the previous pair', () => {
  assert.deepEqual(pairGroups(0), []);
  assert.deepEqual(pairGroups(1), [0]);
  assert.deepEqual(pairGroups(3), [0, 0, 0]);
  assert.deepEqual(pairGroups(4), [0, 0, 1, 1]);
  assert.deepEqual(pairGroups(5), [0, 0, 1, 1, 1]);
});

test('shuffle keeps every item and leaves the input untouched', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = shuffle(items);
  assert.deepEqual([...result].sort((a, b) => a - b), items);
  assert.deepEqual(items, Array.from({ length: 20 }, (_, i) => i));
});
