# Blurn

Memorize texts by blurring their words.

**Try it online: https://www.jprivet.dev/Blurn/**

Write or import a text in Markdown, then switch to study mode to read it and blur whole blocks or table columns to
recite them.

## Features

- **Blocks**: blur a whole heading, paragraph, list item, quote or code block with the button on its right, or each
  line of a poem when line breaks are kept; drag along these buttons, with the mouse or a finger, to blur or unblur
  several blocks at once, or shift-click a second button to do it for all the blocks in between; every block is back in clear when the text is displayed again, and a
  cross in the bottom bar shows the whole page in clear at once.
- **Rebuild the blurred text**: blur the blocks and table columns you want, and the bottom bar gathers all their words
  as tags (while learning, the bar scrolls with the text and sticks to the bottom or the top when it would go out of
  the window; drag the handle in the middle of its top edge to move it up or down, it snaps back to the bottom when
  dropped near it; on that edge, two buttons on the left move it below the previous or next blurred block, and one on
  the right sticks it to the bottom; below them, a thin bar fills up as the words are found, green while flawless and orange after a
  mistake, a peek or a step back; when it is moved out of sight, the page scrolls to bring it back at the bottom), one
  tag per word still to find, repeated words included, shuffled or in alphabetical order with numbers last, as chosen in the
  options; blurring or unblurring something updates it on the fly. All the words are shown at once, or, if set in the
  options, only the next 2 to 30 of them. Click the tags in the order of the text to reveal the words one by one, in
  orange if a wrong tag was clicked before it: the tag flashes red when wrong, and when right it turns green and fades
  away while the next word of the text fades in and the other tags slide, in its place when shuffled or in its
  alphabetical place. The tags are centered; below them, the back and table of contents buttons give way to a cross
  that shows the whole page in clear, one button that starts it all again, orange after a mistake, a peek or a step
  back, and a crosshair that scrolls the word to find to the middle of the screen, and on the right one button blurs the previous word again and one shows all the blurred text in clear,
  next to the print and options buttons; once the text is rebuilt, the tags give way to « Parfait ! » with confetti,
  or to the number of mistakes, peeks and steps back, and the word just revealed always stays in sight: once the next word to find
  goes below the top of a floating bar, the bar moves below it and the two words after it, so the sentence to rebuild stays
  readable, and when the bar sticks to the bottom, the page scrolls the word to the middle of the screen once it goes
  behind the bar or off screen.
- **Blur rule**: in the options, blur all the words of each blurred block or table cell, or only some of them: a
  number of first words, a number of last words, one word out of N from word K, adding up; leave a number of first
  and last words out of these rules, invert it all to blur what was clear and the other way round, and blur only the
  words from N to M letters and the numbers from N to M digits; the tags follow the words actually blurred.
- **Keep line breaks**: keep the line breaks of the text, handy for poems; with your own text, a notice in study mode
  asks whether to keep them, to turn them off or keep them in one click.
- **Table of contents**: as soon as the text has two headings, a side panel lists them, always readable, to jump to
  any part of it.
- **Tables**: blur a whole column with the button of its header, sort rows by any column or shuffle them as many times
  as needed, and reset the whole table; like blocks, every column is back in clear when the text is displayed again.
  Blurred columns join the tags, row by row as displayed.
- **Code**: syntax coloring of code blocks with a language (PHP, HTML, JavaScript, CSS, SQL, ...), with the GitHub
  light or dark theme; their comments are excluded from the blur and have no tags, unless an option includes them.
- **Full-page editor**: the text fills the page and grows with it, with the main buttons in a bar at the bottom, as
  in study mode.
- **Import and export**: load a `.txt` or `.md` file, export the current text as `.md`, copy it to the clipboard or
  clear it.
- **Print**: print or save as PDF the text with its blurred blocks and columns, full page width, always in light theme.
- **Examples**: French poems and drama, chemical elements, English irregular verbs, multiplication tables, PHP and
  HTML code.
- **Comfort**: text size, light / dark / automatic theme, one button to restore the default settings, buttons
  to jump to the start or the end of the text while scrolling, in the editor as in study mode, device back button
  returns to the editor.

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
- [AutoAnimate](https://auto-animate.formkit.com/) to animate the tags as they come and go
- [canvas-confetti](https://github.com/catdad/canvas-confetti) to celebrate a block rebuilt without mistake

## License

[MIT](LICENSE)
