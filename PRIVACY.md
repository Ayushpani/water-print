# Privacy Policy — Footprint Garden

**Last updated: 2026-08-25**

Footprint Garden collects no personal data, sends no data off your device,
and has no servers, accounts, or analytics.

## What the extension reads

On supported AI chat sites (claude.ai, chatgpt.com, gemini.google.com,
grok.com, x.com), the extension's content script reads the visible text of
your messages and the assistant's replies **only to count characters** and
estimate an approximate token count. It also reads the on-page model-picker
label (e.g. "Claude Sonnet 4.5") to select the right estimate coefficients.

## What is stored

Only the resulting numbers — estimated water (ml), energy (Wh), and CO₂ (g)
totals, daily totals, streak counters, and your garden's plant state — are
saved, in `chrome.storage.local` on your own device. No conversation text,
prompts, or replies are ever stored, logged, or transmitted anywhere.

## What is never done

- No network requests are made by the content script or background worker.
- No API keys, cookies, or authentication tokens are read or touched.
- No account, sign-in, or identifier is created or required.
- No data is shared with, or sold to, any third party — there is no
  third party in this extension's architecture to share it with.

## Permissions

- `storage` — save your garden locally.
- `tabs` — send a "refresh" signal to your own open tabs so the popup and
  floating pill update immediately; no tab content is read via this
  permission.
- `clipboardWrite` — used only when you click "Copy image" on a shareable
  garden card you generated yourself.
- Host permissions on the five listed AI chat domains — used only to read
  visible chat text on those specific pages, as described above.

## Changes

If this policy changes, the "Last updated" date above will change and the
new version will ship with the extension update.

## Contact

Open an issue on the project's GitHub repository.
