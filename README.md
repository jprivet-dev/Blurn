# Blurn

Memorize texts by blurring their words.

**Try it online: https://www.jprivet.dev/Blurn/**

Write or import a text in Markdown, switch to study mode, blur blocks or table columns, then rebuild them word by
word by clicking their tags in order. Everything runs in the browser, without account nor server.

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
