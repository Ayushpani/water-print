// Watches the current AI chat page for finished assistant responses,
// estimates their footprint from visible text only, and reports increments
// to the background worker. No conversation content is stored — text is
// read once then discarded.
(function () {
  const CONFIG = window.FootprintGardenConfig;
  const Estimate = window.FootprintGardenEstimate;

  const platform = CONFIG.platformConfigFor(location.hostname);
  if (!platform) return;

  function firstMatching(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el) return sel;
      } catch (e) {
        // invalid selector for this browser/site, skip it
      }
    }
    return null;
  }

  function queryAll(selectors) {
    for (const sel of selectors) {
      try {
        const els = document.querySelectorAll(sel);
        if (els.length > 0) return Array.from(els);
      } catch (e) {
        // ignore
      }
    }
    return [];
  }

  function detectModelLabel() {
    for (const sel of platform.modelSelectors || []) {
      try {
        const el = document.querySelector(sel);
        const text = el && el.textContent && el.textContent.trim();
        if (text) return text.slice(0, 60);
      } catch (e) {
        // ignore
      }
    }
    return platform.label;
  }

  const seen = new WeakSet();
  let debounceTimer = null;

  function textOf(el) {
    return el ? el.innerText || el.textContent || "" : "";
  }

  function processNewExchanges() {
    const assistantEls = queryAll(platform.assistantSelectors);
    const userEls = queryAll(platform.userSelectors);
    const newAssistant = assistantEls.filter((el) => !seen.has(el));
    if (newAssistant.length === 0) return;

    const modelLabel = detectModelLabel();

    for (const el of newAssistant) {
      seen.add(el);
      const assistantText = textOf(el);
      if (!assistantText.trim()) continue;

      // Best-effort pairing: the nearest preceding user message in DOM order.
      let userText = "";
      for (let i = userEls.length - 1; i >= 0; i--) {
        const rel = userEls[i].compareDocumentPosition(el);
        if (rel & Node.DOCUMENT_POSITION_FOLLOWING) {
          userText = textOf(userEls[i]);
          break;
        }
      }

      const result = Estimate.estimateFromExchange(userText, assistantText, modelLabel);
      if (result.tokens === 0) continue;

      chrome.runtime.sendMessage({
        type: "FOOTPRINT_INCREMENT",
        payload: {
          waterMl: result.waterMl,
          energyWh: result.energyWh,
          co2G: result.co2G,
          model: result.model,
          platform: platform.key
        }
      });
    }
  }

  function debouncedProcess() {
    clearTimeout(debounceTimer);
    // Waits for streaming responses to finish before counting once.
    debounceTimer = setTimeout(processNewExchanges, 1500);
  }

  function startObserving() {
    const containerSelector = firstMatching(platform.containerSelectors) || "body";
    const container = document.querySelector(containerSelector) || document.body;
    const observer = new MutationObserver(debouncedProcess);
    observer.observe(container, { childList: true, subtree: true, characterData: true });
    debouncedProcess();
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    startObserving();
  } else {
    window.addEventListener("DOMContentLoaded", startObserving);
  }
})();
