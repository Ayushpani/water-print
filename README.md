# Footprint Garden

A browser extension that turns your AI chat usage into a living garden.
Full product spec is in `Product_Spec.md` (paste of the original doc, if kept)
— summary below.

## Try it in Brave (or any Chromium browser)

1. Open `brave://extensions`.
2. Enable **Developer mode** (top right toggle).
3. Click **Load unpacked** and select this repo's folder (`water-print/`).
4. Open [claude.ai](https://claude.ai) and start a conversation.
5. Click the Footprint Garden icon in the toolbar to open the garden popup.

Every finished assistant reply adds a small amount of estimated water to your
watering can. Once you have enough, plant a species from the popup. Plants
grow through seed → sprout → growing → mature over real time, and mature,
healthy plants occasionally spawn a new seedling.

## Status

**Phase 2 (installable v1)**: Manifest V3 scaffold, background worker with
`chrome.storage.local` persistence, text-estimation tracking on Claude only,
and a garden popup wired to real stored state.

Not yet implemented: ChatGPT/Gemini/Grok selectors, the floating on-page
pill, milestones/streaks-as-weather/seasons/levels, re-watering UI beyond a
click-to-water interaction.

## Project layout

```
manifest.json          Manifest V3 config, permissions, host list
background.js           Service worker: owns garden state, storage, totals
content/observer.js      Watches the Claude chat page, estimates tokens per exchange
popup/                   The garden UI (popup.html/js/css)
lib/config.js            Coefficients, species definitions, tuning constants
lib/estimate.js          Token -> water/energy/CO2 math
lib/garden.js             Garden model: plants, growth, multiply, wilt
icons/                    Toolbar icons
```

## Privacy

100% local. No accounts, no servers, no analytics. No conversation content is
stored — only character counts are read, then discarded; only the resulting
numbers persist in `chrome.storage.local`.

## Tuning

All coefficients (water/energy/CO2 per 1k tokens, can capacity, species
costs and grow times) live in `lib/config.js`. They are explicitly labeled as
rough estimates — adjust freely as you playtest the economy.
