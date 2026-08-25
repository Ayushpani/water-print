// Single source of truth for tuning constants. Update coefficients here as
// better public data emerges — they are rough placeholders based on public
// inference-cost studies, not measurements, and vary widely between models.
(function (root) {
  const CONFIG = {
    // Fallback coefficients (ml / Wh / g CO2 per 1,000 tokens) used when a
    // specific model can't be detected on the page.
    COEFFICIENTS: {
      waterMlPer1kTokens: 0.4,
      energyWhPer1kTokens: 0.3,
      co2GPer1kTokens: 0.1
    },

    // Per-model coefficients. Rough relative scaling by known model size
    // class (larger/"thinking" models cost more, small/fast models cost
    // less) — not vendor-published numbers. Keys are matched by substring
    // against whatever model label we scrape from the page.
    MODEL_COEFFICIENTS: {
      "claude-opus": { waterMlPer1kTokens: 0.9, energyWhPer1kTokens: 0.7, co2GPer1kTokens: 0.22 },
      "claude-sonnet": { waterMlPer1kTokens: 0.45, energyWhPer1kTokens: 0.35, co2GPer1kTokens: 0.11 },
      "claude-haiku": { waterMlPer1kTokens: 0.15, energyWhPer1kTokens: 0.12, co2GPer1kTokens: 0.04 },

      "gpt-5": { waterMlPer1kTokens: 0.6, energyWhPer1kTokens: 0.45, co2GPer1kTokens: 0.14 },
      "gpt-4o": { waterMlPer1kTokens: 0.5, energyWhPer1kTokens: 0.4, co2GPer1kTokens: 0.12 },
      "o3": { waterMlPer1kTokens: 0.85, energyWhPer1kTokens: 0.65, co2GPer1kTokens: 0.2 },
      "o1": { waterMlPer1kTokens: 0.85, energyWhPer1kTokens: 0.65, co2GPer1kTokens: 0.2 },
      "mini": { waterMlPer1kTokens: 0.18, energyWhPer1kTokens: 0.14, co2GPer1kTokens: 0.045 },

      "gemini-2.5-pro": { waterMlPer1kTokens: 0.55, energyWhPer1kTokens: 0.42, co2GPer1kTokens: 0.13 },
      "gemini-2.5-flash": { waterMlPer1kTokens: 0.2, energyWhPer1kTokens: 0.16, co2GPer1kTokens: 0.05 },
      "gemini-pro": { waterMlPer1kTokens: 0.55, energyWhPer1kTokens: 0.42, co2GPer1kTokens: 0.13 },
      "gemini-flash": { waterMlPer1kTokens: 0.2, energyWhPer1kTokens: 0.16, co2GPer1kTokens: 0.05 },

      "grok-4": { waterMlPer1kTokens: 0.65, energyWhPer1kTokens: 0.5, co2GPer1kTokens: 0.15 },
      "grok": { waterMlPer1kTokens: 0.5, energyWhPer1kTokens: 0.38, co2GPer1kTokens: 0.12 }
    },

    // characters -> tokens estimate
    CHARS_PER_TOKEN: 4,

    // ml of water needed to fully fill the watering can.
    // Tuned so the cheapest plant (moss) costs exactly 1ml, and a typical
    // day of chatting fills the can roughly once.
    CAN_CAPACITY_ML: 5,

    // Flat cost to top up one plant's health when re-watering it.
    RE_WATER_COST_ML: 0.5,

    SPECIES: {
      moss: { emoji: "🌿", name: "Moss", costFraction: 0.2, growMs: 1000 * 60 * 20 },
      cactus: { emoji: "🌵", name: "Cactus", costFraction: 0.3, growMs: 1000 * 60 * 60 },
      fern: { emoji: "🌾", name: "Fern", costFraction: 0.4, growMs: 1000 * 60 * 60 * 3 },
      mushroom: { emoji: "🍄", name: "Mushroom", costFraction: 0.45, growMs: 1000 * 60 * 60 * 4 },
      flower: { emoji: "🌸", name: "Flower", costFraction: 0.55, growMs: 1000 * 60 * 60 * 8 },
      tree: { emoji: "🌳", name: "Tree", costFraction: 0.9, growMs: 1000 * 60 * 60 * 24 }
    },

    GROWTH_STAGES: ["seed", "sprout", "growing", "mature"],

    MAX_PLANTS_PER_GARDEN: 12,
    MAX_GARDENS: 6,

    // Multiple candidate selectors per role — the first one that matches
    // anything on the page wins. Chat UIs change their markup often, so
    // this is deliberately redundant rather than a single brittle guess.
    PLATFORMS: {
      "claude.ai": {
        label: "Claude",
        containerSelectors: ["main", "body"],
        userSelectors: ["[data-testid='user-message']"],
        assistantSelectors: [
          ".font-claude-message",
          "[data-testid='conversation-turn'] .font-claude-message",
          "[data-is-streaming]"
        ],
        modelSelectors: [
          "[data-testid='model-selector-dropdown']",
          "button[aria-haspopup='menu']"
        ]
      },
      "chatgpt.com": {
        label: "ChatGPT",
        containerSelectors: ["main", "#thread", "body"],
        userSelectors: ["[data-message-author-role='user']"],
        assistantSelectors: ["[data-message-author-role='assistant']"],
        modelSelectors: [
          "[data-testid='model-switcher-dropdown-button']",
          "button[aria-label*='Model']"
        ]
      },
      "gemini.google.com": {
        label: "Gemini",
        containerSelectors: ["chat-window", "main", "body"],
        userSelectors: ["user-query .query-text", "user-query"],
        assistantSelectors: [
          "model-response .markdown",
          "message-content.model-response-text",
          "model-response"
        ],
        modelSelectors: [".model-switcher-button", "[data-test-id='bard-mode-menu-button']"]
      },
      "grok.com": {
        label: "Grok",
        containerSelectors: ["main", "body"],
        userSelectors: ["[data-testid='user-message']", ".message-row.user"],
        assistantSelectors: ["[data-testid='assistant-message']", ".message-row.assistant"],
        modelSelectors: ["button[aria-label*='Model']"]
      },
      "x.com": {
        label: "Grok",
        containerSelectors: ["main", "body"],
        userSelectors: ["[data-testid='user-message']", ".message-row.user"],
        assistantSelectors: ["[data-testid='assistant-message']", ".message-row.assistant"],
        modelSelectors: ["button[aria-label*='Model']"]
      }
    }
  };

  function platformConfigFor(hostname) {
    const key = Object.keys(CONFIG.PLATFORMS).find((h) => hostname.endsWith(h));
    return key ? { key, ...CONFIG.PLATFORMS[key] } : null;
  }

  function coefficientsForModel(modelLabel) {
    if (!modelLabel) return CONFIG.COEFFICIENTS;
    const normalized = modelLabel.toLowerCase();
    const match = Object.keys(CONFIG.MODEL_COEFFICIENTS).find((key) =>
      normalized.includes(key)
    );
    return match ? CONFIG.MODEL_COEFFICIENTS[match] : CONFIG.COEFFICIENTS;
  }

  CONFIG.platformConfigFor = platformConfigFor;
  CONFIG.coefficientsForModel = coefficientsForModel;

  root.FootprintGardenConfig = CONFIG;
})(typeof self !== "undefined" ? self : globalThis);
