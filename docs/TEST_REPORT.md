# Verification — Top-or-Bottom v0.2.0

## Executed in the preparation environment

- Independent Node.js suite: **25/25 passed**, zero failures.
- Node.js: v22.16.0.
- Chromium: Chromium 144.0.7559.96 built on Debian GNU/Linux 13 (trixie).
- Rendered the actual project's HTML/CSS/JavaScript with Playwright in Chromium. Extension APIs and audio are simulated; no live network was used.
- Verified site opt-in retention when changing modes, Arabic RTL, no horizontal overflow at the tested width, actual scroll to bottom and reduced-motion return to top on the local demo.
- Runtime source, icon and manifest bytes are unchanged from accepted v0.2.0.

## Prior owner acceptance (Windows)

The owner reported all seven manual acceptance checks passed for this extension on v0.2.0. Those results are historical evidence, not a new native browser test in this environment.

## Limitations / next gate

An attempt to load both unpacked extensions in this environment did not expose their service workers; installed-extension checks, real notification permission dialogs and physical audio output were therefore not re-tested here. Screenshots are real browser renderings with simulated extension APIs.
- Wider website compatibility and final distribution approval remain pending.
