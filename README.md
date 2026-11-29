<div align="center">
  <img src="icons/icon128.png" width="88" alt="Application icon" />

<h1>Top or Bottom · v0.2.0</h1>

**Jump anywhere. Scroll with a little character.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-64748b?style=flat-square) ![Version](https://img.shields.io/badge/Version-0.2.0-7c3aed?style=flat-square) ![Local first](https://img.shields.io/badge/Local-first-334155?style=flat-square)

[Privacy](PRIVACY.md) · [Changes](CHANGELOG.md) · [Tests](docs/TEST_REPORT.md)

</div>

A playful browser extension for jumping to either end of a long page. The new design uses warm paper, amber and lavender, bold outlines, and tactile shadows. Your original black-arrow icon is preserved.

## AI-generated development

**This extension was built entirely with AI (100% AI-generated implementation), using ChatGPT Plus.** I supplied the original idea, requirements, prompts, design direction, feedback, hands-on testing, and release management. I did not hand-code the extension. The purpose was to turn a simple idea into a practical tool through prompt-driven development.

## الشفافية في التطوير

**تم بناء هذه الإضافة بالكامل (100%) بواسطة الذكاء الاصطناعي باستخدام ChatGPT Plus.** الفكرة وتحديد المتطلبات وتوجيه الـPrompts واختيار التصميم واختبار الإضافة ونشرها هي مسؤوليتي بصفتي صاحب المشروع. لم أكتب الكود يدويًا؛ كان الهدف بناء أداة بسيطة وعملية من خلال التطوير الموجّه بالأوامر.

## What changed

- Entirely new cartoon interface, clearly distinct from Adhkari.
- Animated entrance, exit, hover and press states for the floating arrows.
- Finite eased scrolling, with immediate cancellation when you scroll, touch the page or use a navigation key.
- Respect for the system's **Reduce motion** preference; navigation then happens instantly.
- Top, Bottom or Both; left or right edge; three button sizes; Arabic and English.
- Buttons appear as a short page gains content, and disappear at the corresponding page boundary.
- A preference update no longer overwrites the websites you enabled. Worker writes are serialized.
- Manual permission revocation clears the saved opt-in and removes existing controls.

## Screenshots

<p align="center">
  <img src="docs/screenshots/popup.png" width="300" alt="Top or Bottom English settings" />
  <img src="docs/screenshots/popup-ar.png" width="300" alt="Top or Bottom Arabic settings" />
</p>

<sub>Actual Chromium rendering of the popup UI, with simulated extension APIs. Site approval is not simulated as a real browser permission prompt.</sub>

## Releases

Version **0.2.0** passed the owner's local acceptance checks. The independent repository and installable ZIP are prepared for a private GitHub release. Build locally using `python scripts/package_release.py`. Public release is pending broader compatibility testing and approval of the [publication rights checklist](ASSET_RIGHTS.md).

## Load locally

1. Extract the ZIP completely into a permanent folder.
2. Open `chrome://extensions`, `edge://extensions` or `brave://extensions`.
3. Enable **Developer mode**, click **Load unpacked**, and select this **Top-or-Bottom** folder.
4. Open a regular website with a long article. Click the extension icon and choose **Enable on this site**.
5. Approve access for that site; the arrows appear at the chosen edge of the page.

If updating an existing unpacked installation, replace its files in the same folder, click **Reload** on the extension card, and refresh the websites where it was already active.

## Site access and privacy

No website is enabled initially. Host access is optional and requested only after you click **Enable on this site**. Disabling a website removes its saved preference and content-script registration. Host grants are revoked when no other enabled origin uses the same hostname and scheme. Chrome's permission patterns cover all ports, so the content script additionally checks the **exact origin** before showing controls.

The controls use a closed Shadow DOM and local code. The extension reads scrolling dimensions and positions, not page text, cookies or form data. There are no network requests, analytics, remote libraries or accounts. Preferences and the explicitly enabled origins are saved in `chrome.storage.local`.

## Scope

Normal document scrolling and common nested scrolling panels are supported. Browser-internal pages, extension stores and other protected pages cannot accept the controls. Cross-origin frames, closed Shadow DOM scrollers and complex custom scrolling engines are outside this version's scope. Infinite feeds may load more content when you reach their current end; each animation has a finite duration, and another click can navigate to the new end.

## Tests

From this folder:

```powershell
npm test
```

Node.js 20 or later is required; no dependency installation is needed for the Node tests. They cover normalization, exact-origin permissions, worker write races, permission cleanup, scroll progress and interruption, reduced motion, dynamic page growth, nested panels and re-enabling during the exit animation. The content-script tests use a behavioral DOM simulator; they do not verify real browser layout.

The independent UI runtime suite executes the actual popup scripts against parsed HTML, with DOM and Chrome APIs simulated. See [the verification report](docs/TEST_REPORT.md) for Chromium rendering checks and remaining native-browser tests.

All icons remain byte-for-byte unchanged from the supplied v0.1.1 package.
