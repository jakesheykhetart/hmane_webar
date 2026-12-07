# HMANE Rosetta Stone — bug fixes (2026-12-07)

Copy `experiences/` over `HMANE_WEBAR/` (same paths), then push. Built on commit 710beb7.
No glyph images were changed.

1. **Ch 1 zoom viewer**
   - Zoom out now goes all the way to the whole stone. The photo's own sage backdrop (#b6b5a1) fills around it, never black.
   - "− ZOOM" closes the viewer. It sits lower right, in the same style as "+ ZOOM". The + / − steppers moved to lower left. Esc also closes it.
   - Probable cause of getting stuck: iPhone Safari ignores the page's no-zoom setting, so a pinch over the stone zoomed the whole web page and pushed the buttons off screen. Page-level pinch and double-tap zoom are now blocked everywhere. The app's own pinch zoom (Ch 1 tour, viewer, Ch 5) is unaffected.
2. **AR fallback**
   - Ch 1 used to scan forever. Now, if the stone isn't found 20 s after the camera starts (`CFG.arFallback`), or the camera fails, it carries on with the flat image.
   - Ch 2's existing fallback is now 20 s too (was 10 s, `CH2.acquireTimeout`).
3. **Ch 1 three-scripts tour** runs 1.25x faster (all six tour timings ÷ 1.25).
4. **Ch 5 boxes** hug the word(s) only. The fill covers just the word; the outline sits just outside it. (Was: padded 60% of the word's height above and below, at least 26 px tall, which lit up the neighbouring lines.) The word positions in `mapping.json` are unchanged. Adjust them from screenshots if any box is still off.
5. **Ch 5 labels** read "hieroglyphic", not "hieroglyphs".

Cache version: `chapter5.js?v=20261207-fixes`.
