// Watches the Claude chat page for finished assistant responses, estimates
// their footprint from visible text only, and reports increments to the
// background worker. No conversation content is stored — text is read once
// then discarded.
(function () {
  const CONFIG = window.FootprintGardenConfig;
  const Estimate = window.FootprintGardenEstimate;
  const platform = CONFIG.PLATFORMS["claude.ai"];

  const seen = new WeakSet();
  let debounceTimer = null;

  function textOf(el) {
    return el ? el.innerText || "" : "";
  }

  function findExchangePairs() {
    const assistantEls = Array.from(
      document.querySelectorAll(platform.assistantSelector)
    );
    const userEls = Array.from(document.querySelectorAll(platform.userSelector));
    return { assistantEls, userEls };
  }

  function processNewExchanges() {
    const { assistantEls, userEls } = findExchangePairs();
    const newAssistant = assistantEls.filter((el) => !seen.has(el));
    if (newAssistant.length === 0) return;

    for (const el of newAssistant) {
      seen.add(el);
      const assistantText = textOf(el);
      if (!assistantText.trim()) continue;

      // Best-effort pairing: the nearest preceding user message.
      let userText = "";
      const idx = Array.from(document.querySelectorAll("*")).indexOf(el);
      for (let i = userEls.length - 1; i >= 0; i--) {
        if (userEls[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
          userText = textOf(userEls[i]);
          break;
        }
      }

      const result = Estimate.estimateFromExchange(userText, assistantText);
      if (result.tokens === 0) continue;

      chrome.runtime.sendMessage({
        type: "FOOTPRINT_INCREMENT",
        payload: {
          waterMl: result.waterMl,
          energyWh: result.energyWh,
          co2G: result.co2G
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
    const container = document.querySelector(platform.containerSelector) || document.body;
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
