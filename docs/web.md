# Type on the web

**Use WOFF2 for a modern website.** Keep the OpenType file for desktop installation and professional tools. Add WOFF as a fallback if an older browser on your support list needs it. Both web formats can carry the static CFF or variable CFF2 output of Runery. See [web.dev’s format guidance](https://web.dev/learn/performance/optimize-web-fonts) and [MDN’s @font-face reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40font-face).

## Serve one font

Start in a design project with Runery installed. Follow the [compiler setup](../README.md#ship-a-font) before exporting.

Here `type.mjs` is your own design and `Portico` stands for its name. For letters drawn in a folder, use `npx runery family myfont --out fonts` to get the font files.

```sh
npx runery font type.mjs --strict --out Portico.woff2 --css fonts.css
```

Place both files beside this page.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Portico</title>
<link rel="stylesheet" href="fonts.css">
<style>
  h1 { font: 400 clamp(4rem, 18vw, 16rem)/1.1 "Portico", serif }
</style>
<h1>OHIO</h1>
</html>
```

The CLI computes the URL relative to the stylesheet, even if you put the font in a different folder. Create those directories first. Each `--css` writes one stylesheet and replaces any previous file of that name. Use a different filename per cut or combine rules with `fontFace`.

For a variable family, try `npx runery variable examples/variable.mjs --out Signal.woff2 --css signal.css`. The generated descriptors include the actual weight and width ranges. This example has the letters H, I, O and T. Try `font-weight: 675` and `font-stretch: 91%` on the word HOT. See [variable fonts](variable.md) for the drawing program and compatibility checks.

## Compile once and write several formats

```js
import { writeFileSync } from 'node:fs'
import { compile } from 'runery-lang/export'
import { saveFont, fontFace } from 'runery-lang/web'
import design from './type.mjs'

const { font, policy } = design

const result = compile(font, { policy, strict: true })
saveFont('Portico.otf', result)
const { web } = saveFont('Portico.woff2', result)
saveFont('Portico.woff', result)
const css = fontFace(web, './Portico.woff2', {
  display: 'swap',
  fallback: './Portico.woff'
})
writeFileSync('fonts.css', css)
```

For an in-memory build, `webfont(result, 'woff2')` returns `{ bytes, web }`. The same functions accept the result of `compileVariable`. `web` records compressed and source size, CSS descriptors, table tags and a checksum. The web encoder reopens the compressed font and compares decoded tables with the verified OpenType source, accounting for header checksum and compression flags. A web wrapper cannot add coverage missing from the source.

## Use a foundation on a site

Draw one of the six [foundations](start.md#choose-a-starting-point), then export it with a stylesheet. Use `--out Signage.otf` without `--css` for a desktop font.

```sh
npx runery foundation signage geometric
npx runery font signage --out Signage.woff2 --css signage.css
```

The foundation designs use the [SIL Open Font License](../OFL.txt). Include the notice when you redistribute a font file.

## Deployment checks

- Serve the files over HTTP with `font/woff2` and `font/woff`. For a different font origin, allow the site to load those resources via [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).
- Check the actual download and the browser’s rendered fonts. Test words from the intended language and look for silent fallback on accents or punctuation.
- Preload only faces used immediately. Match the URL in CSS and set `crossorigin` on the font preload. See [web.dev on font discovery](https://web.dev/learn/performance/optimize-web-fonts).
