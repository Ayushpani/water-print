const CONFIG = window.FootprintGardenConfig;

const SPECIES_EMOJI = { moss: "🌿", fern: "🌾", flower: "🌸", tree: "🌳" };
const STAGE_SCALE = { seed: 0.4, sprout: 0.6, growing: 0.8, mature: 1 };

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}

function renderCan(state) {
  const pct = Math.min(100, (state.canMl / CONFIG.CAN_CAPACITY_ML) * 100);
  document.getElementById("canFill").style.width = `${pct}%`;
  document.getElementById("canMl").textContent = state.canMl.toFixed(1);
  document.getElementById("canCapacity").textContent = CONFIG.CAN_CAPACITY_ML;
  // ~0.05ml per raindrop, just a relatable comparison, not a real unit.
  document.getElementById("canRaindrops").textContent = Math.round(state.canMl / 0.05);
}

function renderStats(state) {
  document.getElementById("totalWater").textContent = state.totals.waterMl.toFixed(1);
  document.getElementById("totalEnergy").textContent = state.totals.energyWh.toFixed(2);
  document.getElementById("totalCo2").textContent = state.totals.co2G.toFixed(2);
  const streak = state.streak.current || 0;
  const streakText = streak > 0 ? `🔥 ${streak} day streak` : "Chat today to start a streak.";
  const modelText = state.lastPlatform
    ? ` · last seen: ${state.lastPlatform}${state.lastModel ? ` (${state.lastModel})` : ""}`
    : "";
  document.getElementById("streakLine").textContent = streakText + modelText;
}

function renderSpecies(state) {
  const grid = document.getElementById("speciesGrid");
  grid.innerHTML = "";
  for (const [id, species] of Object.entries(CONFIG.SPECIES)) {
    const cost = species.costFraction * CONFIG.CAN_CAPACITY_ML;
    const btn = document.createElement("button");
    btn.className = "species-btn";
    btn.disabled = state.canMl < cost;
    btn.innerHTML = `<span class="emoji">${SPECIES_EMOJI[id]}</span>${species.name}<br/>~${cost.toFixed(1)}ml`;
    btn.addEventListener("click", async () => {
      const result = await sendMessage({ type: "PLANT_SPECIES", speciesId: id });
      if (result.ok) render(result.state);
    });
    grid.appendChild(btn);
  }
}

function plantSvg(plant, x) {
  const scale = STAGE_SCALE[plant.stage] || 0.4;
  const emoji = SPECIES_EMOJI[plant.species] || "🌱";
  const opacity = 0.4 + plant.health * 0.6;
  const fontSize = 18 + scale * 22;
  return `<text x="${x}" y="130" font-size="${fontSize}" opacity="${opacity}" text-anchor="middle" style="cursor:pointer" data-plant-id="${plant.id}">${emoji}</text>`;
}

function renderGarden(state) {
  const svg = document.getElementById("gardenScene");
  const emptyHint = document.getElementById("emptyHint");
  if (state.plants.length === 0) {
    svg.innerHTML = "";
    emptyHint.style.display = "block";
    return;
  }
  emptyHint.style.display = "none";

  const spacing = 300 / Math.max(1, state.plants.length);
  const markup = state.plants
    .map((p, i) => plantSvg(p, 10 + spacing * i + spacing / 2))
    .join("");
  svg.innerHTML = `<line x1="0" y1="132" x2="320" y2="132" style="stroke:var(--border)" stroke-width="2"/>${markup}`;

  svg.querySelectorAll("[data-plant-id]").forEach((el) => {
    el.addEventListener("click", async () => {
      const plantId = el.getAttribute("data-plant-id");
      const result = await sendMessage({ type: "WATER_PLANT", plantId });
      if (result.ok) render(result.state);
    });
  });
}

function render(state) {
  renderCan(state);
  renderStats(state);
  renderSpecies(state);
  renderGarden(state);
}

(async function init() {
  const result = await sendMessage({ type: "GET_STATE" });
  if (result.ok) render(result.state);
})();
