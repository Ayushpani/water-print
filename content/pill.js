// Floating on-page pill: shows today's collected water and a mini can fill.
// Auto-detects which supported AI site it's running on via manifest matches
// (this script only loads on those hosts). Draggable, dismissible, position
// remembered per device via chrome.storage.local.
(function () {
  const CONFIG = window.FootprintGardenConfig;
  const platform = CONFIG.platformConfigFor(location.hostname);
  if (!platform) return;

  const PILL_ID = "footprint-garden-pill";
  if (document.getElementById(PILL_ID)) return;

  const POS_KEY = "footprintGardenPillPos";
  const DISMISSED_KEY = "footprintGardenPillDismissed";

  function el(tag, props) {
    return Object.assign(document.createElement(tag), props || {});
  }

  async function init() {
    const dismissed = (await chrome.storage.local.get(DISMISSED_KEY))[DISMISSED_KEY];
    if (dismissed) return;

    const pos = (await chrome.storage.local.get(POS_KEY))[POS_KEY] || { right: 20, bottom: 20 };

    const pill = el("div", { id: PILL_ID });
    pill.setAttribute(
      "style",
      `position:fixed; right:${pos.right}px; bottom:${pos.bottom}px; z-index:2147483647;
       display:flex; align-items:center; gap:8px; padding:8px 12px;
       background:#1c221bcc; color:#eaf2e7; font:12px -apple-system,sans-serif;
       border-radius:20px; box-shadow:0 4px 16px rgba(0,0,0,0.25); cursor:grab;
       backdrop-filter:blur(6px); user-select:none;`
    );

    const canWrap = el("div", {
      style: "width:34px; height:14px; border-radius:7px; background:#1f3a4d; overflow:hidden; position:relative;"
    });
    const canFill = el("div", {
      id: "fg-pill-fill",
      style: "height:100%; width:0%; background:#6fb3e0; transition:width 0.5s ease;"
    });
    canWrap.appendChild(canFill);

    const label = el("span", { id: "fg-pill-label", textContent: "0.0 ml" });
    const dismissBtn = el("button", {
      textContent: "×",
      title: "Hide Footprint Garden pill",
      style: "background:none; border:none; color:#9db097; font-size:14px; cursor:pointer; padding:0 0 0 4px; line-height:1;"
    });

    pill.appendChild(canWrap);
    pill.appendChild(label);
    pill.appendChild(dismissBtn);
    document.documentElement.appendChild(pill);

    dismissBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await chrome.storage.local.set({ [DISMISSED_KEY]: true });
      pill.remove();
    });

    pill.addEventListener("click", () => {
      if (didDrag) return;
      chrome.runtime.sendMessage({ type: "OPEN_GARDEN_WINDOW" });
    });

    // Dragging
    let dragging = false;
    let didDrag = false;
    let startX, startY, startRight, startBottom;

    pill.addEventListener("mousedown", (e) => {
      if (e.target === dismissBtn) return;
      dragging = true;
      didDrag = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = pill.getBoundingClientRect();
      startRight = window.innerWidth - rect.right;
      startBottom = window.innerHeight - rect.bottom;
      pill.style.cursor = "grabbing";
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDrag = true;
      const right = Math.max(4, startRight - dx);
      const bottom = Math.max(4, startBottom - dy);
      pill.style.right = `${right}px`;
      pill.style.bottom = `${bottom}px`;
    });

    window.addEventListener("mouseup", async () => {
      if (!dragging) return;
      dragging = false;
      pill.style.cursor = "grab";
      if (didDrag) {
        const right = parseFloat(pill.style.right);
        const bottom = parseFloat(pill.style.bottom);
        await chrome.storage.local.set({ [POS_KEY]: { right, bottom } });
      }
    });

    async function refresh() {
      chrome.runtime.sendMessage({ type: "GET_STATE" }, (result) => {
        if (!result || !result.ok) return;
        const state = result.state;
        const pct = Math.min(100, (state.canMl / CONFIG.CAN_CAPACITY_ML) * 100);
        const fillEl = document.getElementById("fg-pill-fill");
        const labelEl = document.getElementById("fg-pill-label");
        if (fillEl) fillEl.style.width = `${pct}%`;
        if (labelEl) labelEl.textContent = `${state.canMl.toFixed(1)} ml`;
      });
    }

    refresh();
    setInterval(refresh, 5000);
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "STATE_UPDATED") refresh();
    });
  }

  init();
})();
