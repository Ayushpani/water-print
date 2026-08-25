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
      `all:initial; position:fixed; right:${pos.right}px; bottom:${pos.bottom}px; z-index:2147483647;
       display:flex; align-items:center; gap:9px; padding:7px 14px 7px 10px;
       background:linear-gradient(135deg, #1c2b1ee6, #14251ae6); color:#eaf2e7;
       font:600 12px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
       border-radius:999px; border:1px solid #3a5a3f80;
       box-shadow:0 6px 20px rgba(0,0,0,0.28), 0 1px 2px rgba(0,0,0,0.2);
       cursor:grab; backdrop-filter:blur(10px); user-select:none;
       transition:box-shadow 0.2s ease, transform 0.2s ease;`
    );
    pill.addEventListener("mouseenter", () => {
      pill.style.boxShadow = "0 8px 26px rgba(0,0,0,0.35), 0 1px 2px rgba(0,0,0,0.2)";
      pill.style.transform = "translateY(-1px)";
    });
    pill.addEventListener("mouseleave", () => {
      pill.style.boxShadow = "0 6px 20px rgba(0,0,0,0.28), 0 1px 2px rgba(0,0,0,0.2)";
      pill.style.transform = "none";
    });

    const leaf = el("span", { textContent: "🌱", style: "font-size:15px; line-height:1;" });

    const canWrap = el("div", {
      style: "width:36px; height:15px; border-radius:8px; background:#1b2c3899; overflow:hidden; position:relative; border:1px solid #ffffff1a;"
    });
    const canFill = el("div", {
      id: "fg-pill-fill",
      style: "position:absolute; left:0; bottom:0; right:0; height:0%; background:linear-gradient(180deg,#7fc6ee,#3f86bd); transition:height 0.6s cubic-bezier(0.22,1,0.36,1);"
    });
    canWrap.appendChild(canFill);

    const label = el("span", { id: "fg-pill-label", textContent: "0.0 ml", style: "letter-spacing:0.2px;" });
    const streakBadge = el("span", {
      id: "fg-pill-streak",
      style: "font-size:11px; opacity:0.85; display:none; align-items:center; gap:2px;"
    });

    const dismissBtn = el("button", {
      textContent: "×",
      title: "Hide Footprint Garden pill",
      style: "all:initial; cursor:pointer; color:#9db097; font:14px/1 sans-serif; padding:0 0 0 2px;"
    });
    dismissBtn.addEventListener("mouseenter", () => (dismissBtn.style.color = "#eaf2e7"));
    dismissBtn.addEventListener("mouseleave", () => (dismissBtn.style.color = "#9db097"));

    pill.appendChild(leaf);
    pill.appendChild(canWrap);
    pill.appendChild(label);
    pill.appendChild(streakBadge);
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
        const streakEl = document.getElementById("fg-pill-streak");
        if (fillEl) fillEl.style.height = `${pct}%`;
        if (labelEl) labelEl.textContent = `${state.canMl.toFixed(1)} ml`;
        if (streakEl) {
          const streak = (state.streak && state.streak.current) || 0;
          if (streak > 0) {
            streakEl.style.display = "inline-flex";
            streakEl.textContent = `🔥${streak}`;
          } else {
            streakEl.style.display = "none";
          }
        }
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
