// Watches the current AI chat page for finished assistant responses,
// estimates their footprint from visible text only, and reports increments
// to the background worker. No conversation content is stored — text is
// read once then discarded.
(function () {
  const CONFIG = window.FootprintGardenConfig;
  const Estimate = window.FootprintGardenEstimate;

  const platform = CONFIG.platformConfigFor(location.hostname);
  if (!platform) return;

  function matchesAny(el, selectors) {
    for (const sel of selectors) {
      try {
        if (el.matches && el.matches(sel)) return true;
      } catch (e) {
        // ignore invalid selector
      }
    }
    return false;
  }

  function closestAny(el, selectors) {
    for (const sel of selectors) {
      try {
        const match = el.closest && el.closest(sel);
        if (match) return match;
      } catch (e) {
        // ignore invalid selector
      }
    }
    return null;
  }

  function findWithin(root, selectors) {
    for (const sel of selectors) {
      try {
        const els = root.querySelectorAll ? root.querySelectorAll(sel) : [];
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

  function textOf(el) {
    return el ? el.innerText || el.textContent || "" : "";
  }

  // Candidate assistant elements we've seen appear/change but haven't
  // finalized yet (still possibly streaming). Cheap Set keyed by element,
  // not a full-document rescan.
  const pending = new Set();
  const finalized = new WeakSet();
  let debounceTimer = null;

  function collectFromNode(node, out) {
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return;

    if (matchesAny(node, platform.assistantSelectors)) out.add(node);
    const ancestor = closestAny(node, platform.assistantSelectors);
    if (ancestor) out.add(ancestor);

    // A newly-added subtree may contain assistant nodes without being one.
    for (const el of findWithin(node, platform.assistantSelectors)) out.add(el);
  }

  function onMutations(mutations) {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach((n) => collectFromNode(n, pending));
      } else if (m.type === "characterData") {
        collectFromNode(m.target, pending);
      }
    }
    if (pending.size > 0) scheduleFinalize();
  }

  function scheduleFinalize() {
    clearTimeout(debounceTimer);
    // Waits for streaming text to settle before counting the response once.
    debounceTimer = setTimeout(finalizePending, 700);
  }

  function finalizePending() {
    if (pending.size === 0) return;
    const candidates = Array.from(pending);
    pending.clear();

    const userEls = findWithin(document, platform.userSelectors);
    const modelLabel = detectModelLabel();

    for (const el of candidates) {
      if (finalized.has(el) || !document.contains(el)) continue;
      const assistantText = textOf(el);
      if (!assistantText.trim()) continue;
      finalized.add(el);

      let userText = "";
      for (let i = userEls.length - 1; i >= 0; i--) {
        if (userEls[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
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

  function startObserving() {
    // Observe documentElement (never swapped out by SPA re-renders) rather
    // than a specific container node, which React/Angular can unmount and
    // replace — leaving a stale observer that silently stops firing until
    // the page is reloaded.
    const observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true
    });

    // Catch anything already on the page at load (e.g. a chat restored
    // from history).
    for (const el of findWithin(document, platform.assistantSelectors)) pending.add(el);
    if (pending.size > 0) scheduleFinalize();
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    startObserving();
  } else {
    window.addEventListener("DOMContentLoaded", startObserving);
  }
})();
