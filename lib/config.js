// Single source of truth for tuning constants. Update coefficients here as
// better public data emerges — they are rough placeholders, not measurements.
(function (root) {
  const CONFIG = {
    // ml / Wh / g CO2 per 1,000 tokens (prompt + completion combined).
    COEFFICIENTS: {
      waterMlPer1kTokens: 0.4,
      energyWhPer1kTokens: 0.3,
      co2GPer1kTokens: 0.1
    },

    // characters -> tokens estimate
    CHARS_PER_TOKEN: 4,

    // ml of water needed to fully fill the watering can.
    // Tuned so a typical day of chatting fills the can roughly once.
    CAN_CAPACITY_ML: 15,

    SPECIES: {
      moss: { name: "Moss", costFraction: 0.2, growMs: 1000 * 60 * 30 },
      fern: { name: "Fern", costFraction: 0.4, growMs: 1000 * 60 * 60 * 3 },
      flower: { name: "Flower", costFraction: 0.55, growMs: 1000 * 60 * 60 * 8 },
      tree: { name: "Tree", costFraction: 0.9, growMs: 1000 * 60 * 60 * 24 }
    },

    GROWTH_STAGES: ["seed", "sprout", "growing", "mature"],

    MAX_PLANTS: 15,

    PLATFORMS: {
      "claude.ai": {
        containerSelector: "main",
        assistantSelector: "[data-testid='chat-message']",
        userSelector: "[data-testid='user-message']"
      }
    }
  };

  root.FootprintGardenConfig = CONFIG;
})(typeof self !== "undefined" ? self : globalThis);
