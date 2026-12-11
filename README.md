# peng

A small penguin in a straw hat, filmed with an old phone. Four short 3D clips, an about page and a few pictures.

- `index.html` is the page; it is built from `index.src.html` by `tools/build.py` (which puts the seal glyph in).
- `js/` holds everything else: `peng.js` (the bird), `sets.js` (the four places and what happens in each),
  `director.js` (clips, camera angles, captions), `world.js`, `fx.js` (the phone-camera look), `audio.js`, `main.js`.
- Links are set at the top of `js/main.js` in `CONFIG` (contract address, X, buy).
- It is a static site: serve the folder as it is. three.js loads from jsdelivr.
- `tools/` are the scripts used to check it in a headless browser; `dev.html` is a test page for the bird alone.
