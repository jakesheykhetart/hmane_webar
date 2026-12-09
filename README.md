# HMANE Rosetta Stone — glyph cleanup (2026-12-09)

Copy `experiences/` over `HMANE_WEBAR/` (same paths), then push. Built on commit cd912fb.

## Images (same sizes and sign positions as before)
- **Ch 2**
  - `images/stela-zoomed.jpg`: cleaned signs. The stela sign has a true arch.
  - `images/stela-zoomed-overlay.jpg`: the same plate, with the stone photo re-fitted inside the new opening.
- **Ch 3**
  - `images/sacred-hieroglyph.jpg`, first appearance: cleaned, except the writing kit, which is left exactly as carved because it morphs into the animation.
  - `images/sacred-hieroglyph-clean.jpg` (NEW): everything cleaned, including the writing kit. Used from beat 11 on (the return from the animation) and by the Ch 4 intro.
- **Ch 4**: `chapter4/cartouche-{pt,lm,ii,s,eternal,ptah,beloved}-glyphs.jpg`, built from the Ch 5 cartouche signs and fitted into each sign's original box.
- **Ch 5**
  - `chapter5/name-hieroglyphic.jpg`: Jake's cleaned cartouche.
  - `name-greek.jpg` and `name-demotic.jpg`: edges smoothed only.

Fills follow the stone: solid signs are solid, and signs with openings keep them.

## Code
- `scripts/chapter3.js`: the plate switches to the clean version from beat 11. A replay from beat 8 goes back to the original-kit plate.
- `scripts/chapter4.js`: the intro shows the clean plate.
- `index.html` (CH2):
  - `detInterior` is now the new opening.
  - The determinative zone's right edge moves 375 → 362, so the hand sign no longer peeks into the sense-sign window on iPad.
  - `hintAnchor.y` 427 → 448.
- `scripts/chapter5.js` and `assets/chapter5/mapping.json`:
  - The finale's hieroglyphic highlight covers the whole top of the stela (`hieroglyphicFull`).
  - The heading reads "Hieroglyphic".
- **Cache:** the changed images carry `?v=20261209`. Scripts: `chapter3/4/5.js?v=20261209-glyphs`.

## Checked (headless Chrome, phone and iPad sizes)
- Ch 2: the sound-sign and sense-sign windows, the stone reveal, and HINT?.
- Ch 3: WRITING / DIVINE / WORDS / SACRED, and the charcoal strokes landing on the cleaned signs (fitted from scribal-animation.json).
- Ch 4: the complete cartouche.
- Ch 5: the cards and the finale.

Untouched: Ch 1, the Ch 3 animation, the Ch 4 guessing-game frames, `placed.png`, the empty cartouche outline and reveals, and the interstitial strips.
