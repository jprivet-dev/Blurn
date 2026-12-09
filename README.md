# Blurn

Memorize texts by progressively blurring their words.

**Try it online: https://www.jprivet.dev/Blurn/**

Write or import a text in Markdown, then switch to study mode: a share of the words is blurred, and you raise it little
by little until you can recite the whole text by heart.

## Features

- **Blur level**: slider from 0 to 100 % of the words, with 0 / 50 / 100 % presets.
- **Blur order**: longest words first (default), random, shortest words first, from the start or from the end of each
  block.
- **First or last words**: blur 1 to 5 words of each block, starting from a chosen word counted from the start or
  from the end.
- **Alternate blur**: one word every 2 to 5, starting from a chosen word of each block, to review every word in turn.
- **Invert**: show the masked words and mask the others, in any blur mode.
- **One line = one block**: keep line breaks and apply the percentage to each line, handy for poems; with your own
  text, a notice in study mode recalls it is on, to turn it off or keep it in one click.
- **Masking**: blur or underline (fill-in-the-blank), and share of hidden letters in each masked word, the beginning
  of the word staying readable as a hint.
- **Reading aids**: toggle the eye button to see the text in clear, or show the words above a marker line in clear
  while scrolling, one after the other in reading order with a fade, with each block optionally shown 2 to 5 times in
  a row, blurred the same way, to recite it again and again.
- **Options preview**: a sample text with a heading, paragraphs and a table shows the current settings live in the
  options, with the settings of the chosen blur mode next to it.
- **Word marks**: click any word to see it in clear and mark it found (green, never blurred) or missed (red), and
  clear all marks at once; marks stay through option changes until the text changes.
- **Headings and code blocks**: blurred or not, as you choose.
- **Table of contents**: a side panel lists the headings of the text, always readable, to jump to any part of it.
- **Tables**: sort rows by any column or shuffle them as many times as needed, without changing which words are
  blurred, force or disable the blur of a whole column (kept through option changes until the text changes), and
  reset the whole table.
- **Code**: syntax coloring of code blocks with a language (PHP, HTML, JavaScript, CSS, SQL, ...), with the GitHub
  light or dark theme, each word staying blurrable and markable.
- **Full-page editor**: the text fills the page and grows with it, with the main buttons in a bar at the bottom and
  the buttons to jump to the start or the end of the text, as in study mode.
- **Import and export**: load a `.txt` or `.md` file, export the current text as `.md`, copy it to the clipboard or
  clear it.
- **Print**: print or save as PDF the blurred text, full page width, always in light theme.
- **Examples**: French poems and drama, chemical elements, English irregular verbs, multiplication tables, PHP and
  HTML code.
- **Comfort**: text size, light / dark / automatic theme, one button to restore the default settings, buttons
  to jump to the start or the end of the text while scrolling, device back button returns to the editor.

Everything runs in the browser, without account nor server: the text and settings are saved in the browser's
`localStorage`.

## Run locally

The app uses JavaScript modules, which browsers do not load from a file opened directly: serve the folder with any
static server. With [nvm](https://github.com/nvm-sh/nvm):

```bash
nvm install
npx serve
```

`nvm install` installs and selects the Node.js version from `.nvmrc`, then open the URL printed by `serve`.

## Tests

```bash
nvm use
node --test
```

## Dependencies

No build step and no package to install: the libraries are vendored in `vendor/`.

- [Bootstrap](https://getbootstrap.com/) and [Bootstrap Icons](https://icons.getbootstrap.com/)
- [marked](https://marked.js.org/) to render Markdown
- [DOMPurify](https://github.com/cure53/DOMPurify) to sanitize the rendered HTML
- [highlight.js](https://highlightjs.org/) to color code blocks

## License

[MIT](LICENSE)
