# Publishing Footprint Garden

Brave doesn't run its own extension store — it installs extensions straight
from the **Chrome Web Store** (CWS). So "release it for Brave" and "release
it for Chrome" are the same action: publish once to the Chrome Web Store,
and anyone on Brave, Chrome, Edge, or Opera can install it from the same
listing.

## 1. One-time developer setup

1. Go to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Sign in with a Google account and pay the one-time **$5 registration fee**
   (covers unlimited extensions forever).

## 2. Package the extension

From the repo root:

```bash
cd /path/to/water-print
zip -r footprint-garden.zip . \
  -x ".git/*" -x "*.md" -x ".gitignore"
```

Do not zip the parent folder — `manifest.json` must be at the zip's root.

## 3. Prepare store assets

The dashboard requires, beyond the code itself:

- **Icons**: already have `icons/icon16.png`, `icon48.png`, `icon128.png`.
  Consider commissioning a nicer 128×128 icon before a public launch —
  the current ones are flat placeholders.
- **Screenshots**: at least one, 1280×800 or 640×400. Screenshot the popup
  (Garden tab with a few plants, and the Analytics tab) and the floating
  pill on a chat page.
- **Store listing copy**: short description (≤132 chars) and a full
  description — the "why this, and why it's honest" section of the product
  spec works well verbatim.
- **Privacy practices**: the dashboard requires you to declare what data is
  collected. Answer honestly: none. See `PRIVACY.md` in this repo — link to
  it (hosted e.g. as a GitHub Pages page, or a gist) in the "Privacy policy
  URL" field. The store increasingly requires this URL even for extensions
  that collect nothing.
- **Permission justification**: the dashboard will ask you to justify each
  permission in `manifest.json`. Suggested text:
  - `storage` — save garden progress locally on the user's device.
  - `tabs` — broadcast a refresh signal to open tabs so the on-page pill
    and popup stay in sync without a manual reload.
  - `clipboardWrite` — let the user copy their shareable garden image.
  - Host permissions (claude.ai, chatgpt.com, gemini.google.com, grok.com,
    x.com) — read the visible chat text on these specific sites to estimate
    token counts. No other sites are touched, and no network requests are
    made from the content script.

## 4. Submit for review

1. In the dashboard, click **New Item**, upload `footprint-garden.zip`.
2. Fill in the listing fields above.
3. Submit for review. Typical review time is a few hours to a few days for
   a new extension with host permissions on multiple sites — expect extra
   scrutiny since it reads page content on major AI chat sites, even though
   it never transmits that content anywhere.

## 5. After approval

- The same listing works on Brave, Chrome, Edge, and Opera without any
  extra steps — Brave syncs from the Chrome Web Store directly.
- For **Firefox**, you'd need a separate submission to
  [addons.mozilla.org](https://addons.mozilla.org) with a Manifest V2/V3
  compatible build (Firefox's MV3 support has some gaps around
  `chrome.action` vs `browser.action` — test before submitting). Not done
  in this repo yet; Phase 5 in the product spec.

## Versioning

Bump `"version"` in `manifest.json` on every release the store dashboard
should treat as an update (the store rejects a re-upload with an unchanged
version number). Follow semver loosely: patch for bug fixes, minor for new
features like the ones in this repo's recent commits.

## Before you submit: a few things worth fixing first

- The Gemini and Grok selectors in `lib/config.js` are best-effort guesses,
  not verified against the live DOM — worth confirming they actually match
  before claiming 4-platform support in the store listing.
- Consider a real logo instead of the solid-color placeholder circle in
  `icons/`.
- Decide whether `x.com` should really be host-permissioned — it's a very
  broad, high-traffic domain to request access to just for Grok's chat UI;
  reviewers may push back and users may be wary. If most of your users only
  care about Claude/ChatGPT/Gemini, consider dropping grok.com/x.com from
  v1 and adding it in a follow-up update once the selectors are confirmed.
