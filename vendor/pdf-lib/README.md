# pdf-lib and fontkit

The takeaway PDF (`src/takeaway.js`) is made in the browser with these, so play makes no network request.

- `pdf-lib.esm.min.js`: pdf-lib 1.17.1, MIT (LICENSE-pdf-lib.md), from the npm package's `dist/`.
- `fontkit.umd.min.js`: @pdf-lib/fontkit 1.1.1, MIT, from the npm package's `dist/`. Loaded as a module, it sets
  `self.fontkit`. It reads TTF, not WOFF2, so the PDF embeds Inter from `vendor/fonts/inter/*.ttf` (the 18pt
  Regular and Bold cuts from Google Fonts' static set, SIL OFL; `OFL.txt` is beside them).
