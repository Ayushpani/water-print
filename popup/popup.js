const CONFIG = window.FootprintGardenConfig;
const STAGE_SCALE = { seed: 0.4, sprout: 0.6, growing: 0.8, mature: 1 };

function sendMessage(message) {
  return new Promise((resolve) => chrome.runtime.sendMessage(message, resolve));
}

function activeGarden(state) {
  return state.gardens.find((g) => g.id === state.activeGardenId) || state.gardens[0];
}

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// ---------- Tabs ----------
function setupTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab${btn.dataset.tab[0].toUpperCase()}${btn.dataset.tab.slice(1)}`).classList.add("active");
    });
  });
}

// ---------- Garden switcher ----------
function renderGardenSwitcher(state) {
  const el = document.getElementById("gardenSwitcher");
  el.innerHTML = "";
  for (const garden of state.gardens) {
    const chip = document.createElement("button");
    chip.className = "garden-chip" + (garden.id === state.activeGardenId ? " active" : "");
    chip.textContent = garden.name;
    chip.title = "Switch garden (long name? right-click not supported — rename via prompt)";
    chip.addEventListener("click", async () => {
      const result = await sendMessage({ type: "SWITCH_GARDEN", gardenId: garden.id });
      if (result.ok) render(result.state);
    });
    chip.addEventListener("dblclick", async () => {
      const name = prompt("Rename garden", garden.name);
      if (!name) return;
      const result = await sendMessage({ type: "RENAME_GARDEN", gardenId: garden.id, name });
      if (result.ok) render(result.state);
    });
    el.appendChild(chip);
  }
}

document.getElementById("newGardenBtn").addEventListener("click", async () => {
  const result = await sendMessage({ type: "CREATE_GARDEN", name: null });
  if (result.ok) render(result.state);
  else if (result.reason === "too_many_gardens") alert(`You can have up to ${CONFIG.MAX_GARDENS} gardens.`);
});

// ---------- Can ----------
function renderCan(state) {
  const pct = Math.min(100, (state.canMl / CONFIG.CAN_CAPACITY_ML) * 100);
  document.getElementById("canFill").style.height = `${pct}%`;
  document.getElementById("canMl").textContent = state.canMl.toFixed(1);
  document.getElementById("canCapacity").textContent = CONFIG.CAN_CAPACITY_ML;
}

// ---------- Species ----------
function renderSpecies(state) {
  const grid = document.getElementById("speciesGrid");
  grid.innerHTML = "";
  const garden = activeGarden(state);
  const gardenFull = garden.plants.length >= CONFIG.MAX_PLANTS_PER_GARDEN;
  for (const [id, species] of Object.entries(CONFIG.SPECIES)) {
    const cost = species.costFraction * CONFIG.CAN_CAPACITY_ML;
    const btn = document.createElement("button");
    btn.className = "species-btn";
    btn.disabled = state.canMl < cost || gardenFull;
    btn.innerHTML = `<span class="emoji">${species.emoji}</span>${species.name}<span class="cost">~${cost.toFixed(1)}ml</span>`;
    btn.addEventListener("click", async () => {
      const result = await sendMessage({ type: "PLANT_SPECIES", speciesId: id });
      if (result.ok) render(result.state);
    });
    grid.appendChild(btn);
  }
}

// ---------- Garden scene ----------
function plantSvg(plant, x) {
  const species = CONFIG.SPECIES[plant.species];
  const scale = STAGE_SCALE[plant.stage] || 0.4;
  const opacity = 0.45 + plant.health * 0.55;
  const fontSize = 16 + scale * 22;
  return `<text x="${x}" y="120" font-size="${fontSize}" opacity="${opacity}" text-anchor="middle" style="cursor:pointer" data-plant-id="${plant.id}">${species.emoji}</text>`;
}

function renderGarden(state) {
  const svg = document.getElementById("gardenScene");
  const emptyHint = document.getElementById("emptyHint");
  const garden = activeGarden(state);
  if (garden.plants.length === 0) {
    svg.innerHTML = "";
    emptyHint.style.display = "block";
    return;
  }
  emptyHint.style.display = "none";

  const spacing = 300 / Math.max(1, garden.plants.length);
  const markup = garden.plants
    .map((p, i) => plantSvg(p, 10 + spacing * i + spacing / 2))
    .join("");
  svg.innerHTML = `<line x1="0" y1="122" x2="320" y2="122" style="stroke:var(--border)" stroke-width="2"/>${markup}`;

  svg.querySelectorAll("[data-plant-id]").forEach((el) => {
    el.addEventListener("click", async () => {
      const plantId = el.getAttribute("data-plant-id");
      const result = await sendMessage({ type: "WATER_PLANT", plantId });
      if (result.ok) render(result.state);
    });
  });
}

// ---------- Stats + streak ----------
function renderStats(state) {
  document.getElementById("totalWater").textContent = state.totals.waterMl.toFixed(1);
  document.getElementById("totalEnergy").textContent = state.totals.energyWh.toFixed(2);
  document.getElementById("totalCo2").textContent = state.totals.co2G.toFixed(2);
  document.getElementById("streakCurrent").textContent = state.streak.current || 0;
  document.getElementById("streakBest").textContent = Math.max(
    state.streak.best || 0,
    state.streak.current || 0
  );
  document.getElementById("lastSeen").textContent = state.lastPlatform
    ? ` · last seen: ${state.lastPlatform}${state.lastModel ? ` (${state.lastModel})` : ""}`
    : "";
}

// ---------- Heatmap (GitHub-style) ----------
function renderHeatmap(state) {
  const svg = document.getElementById("heatmap");
  const weeks = 10;
  const days = weeks * 7;
  const cell = 10;
  const gap = 2;

  const values = [];
  let max = 0.0001;
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = todayKey(d);
    const ml = (state.dailyTotals[key] && state.dailyTotals[key].waterMl) || 0;
    values.push(ml);
    if (ml > max) max = ml;
  }

  function level(ml) {
    if (ml <= 0) return 0;
    const r = ml / max;
    if (r > 0.75) return 4;
    if (r > 0.5) return 3;
    if (r > 0.25) return 2;
    return 1;
  }

  const colors = ["var(--border)", "#bfe6c8", "#7fd196", "#45b567", "var(--accent)"];
  let markup = "";
  for (let i = 0; i < values.length; i++) {
    const col = Math.floor(i / 7);
    const row = i % 7;
    const x = col * (cell + gap);
    const y = row * (cell + gap);
    const lvl = level(values[i]);
    markup += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${colors[lvl]}"><title>${values[i].toFixed(2)}ml</title></rect>`;
  }
  svg.setAttribute("viewBox", `0 0 ${weeks * (cell + gap)} ${7 * (cell + gap)}`);
  svg.innerHTML = markup;
}

// ---------- Bar chart (last 14 days) ----------
function renderBarChart(state) {
  const svg = document.getElementById("barChart");
  const n = 14;
  const values = [];
  let max = 0.0001;
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = todayKey(d);
    const ml = (state.dailyTotals[key] && state.dailyTotals[key].waterMl) || 0;
    values.push(ml);
    if (ml > max) max = ml;
  }

  const width = 300;
  const height = 80;
  const barGap = 4;
  const barWidth = (width - barGap * (n - 1)) / n;

  let markup = "";
  values.forEach((ml, i) => {
    const barHeight = Math.max(2, (ml / max) * (height - 10));
    const x = i * (barWidth + barGap);
    const y = height - barHeight;
    const isToday = i === n - 1;
    markup += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="2" fill="${isToday ? "var(--accent)" : "var(--water)"}" opacity="${isToday ? 1 : 0.55}"><title>${ml.toFixed(2)}ml</title></rect>`;
  });
  svg.setAttribute("viewBox", `0 0 ${width} ${height + 10}`);
  svg.innerHTML = markup;
}

// ---------- Render ----------
function render(state) {
  renderGardenSwitcher(state);
  renderCan(state);
  renderSpecies(state);
  renderGarden(state);
  renderStats(state);
  renderHeatmap(state);
  renderBarChart(state);
}

setupTabs();

(async function init() {
  const result = await sendMessage({ type: "GET_STATE" });
  if (result.ok) render(result.state);
})();

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "STATE_UPDATED") {
    sendMessage({ type: "GET_STATE" }).then((result) => {
      if (result.ok) render(result.state);
    });
  }
});
