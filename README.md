# HMANE revisions — 2026-11-30

Copy the `portal/` and `experiences/` folders over `HMANE_WEBAR/` (same paths), then push.
Built on the live repo (commit 965f401, "central portal update 26119").

## Changes
1. **Portal button asks first (all in-portal experiences).** Tapping "← Portal" opens a card:
   "Leave this experience and return to the gallery?" with **YES** / **NO**.
   NO is the gold default; tapping outside the card or pressing Esc also counts as NO.
   Analytics: `leave_asked`, `leave_cancelled`. Copy lives in `portal/config.js` (`leaveTitle`, `leaveYes`, `leaveNo`).
2. **Start screen: no menu callout.** The "MENU · Start over or jump to a chapter" label is gone.
   The ☰ no longer pulses on the splash; it gives a short pulse for 4.5 s after the visitor taps in.
3. **START OVER removed from the menu.** Chapter 1 now does that job: it restarts from the splash
   and clears the saved resume chapter (`sessionStorage` `hmane:rosetta:chapter`).

Cache versions: portal `?v=20261130`; Rosetta `navigation.js` / `chapter3.css` `?v=20261130-menu`.

## Files
- portal/index.html, portal/config.js, portal/portal.css, portal/portal.js
- experiences/rosetta-stone/index.html, scripts/navigation.js, styles/chapter3.css
