// Token -> water/energy/CO2 math. Deliberately approximate: platforms never
// expose hidden reasoning/system tokens, so this estimates from visible text.
(function (root) {
  const CONFIG = root.FootprintGardenConfig;

  function estimateTokens(text) {
    if (!text) return 0;
    return Math.ceil(text.trim().length / CONFIG.CHARS_PER_TOKEN);
  }

  function estimateFootprint(tokens) {
    const k = tokens / 1000;
    const c = CONFIG.COEFFICIENTS;
    return {
      waterMl: k * c.waterMlPer1kTokens,
      energyWh: k * c.energyWhPer1kTokens,
      co2G: k * c.co2GPer1kTokens
    };
  }

  function estimateFromExchange(userText, assistantText) {
    const tokens = estimateTokens(userText) + estimateTokens(assistantText);
    return { tokens, ...estimateFootprint(tokens) };
  }

  root.FootprintGardenEstimate = {
    estimateTokens,
    estimateFootprint,
    estimateFromExchange
  };
})(typeof self !== "undefined" ? self : globalThis);
