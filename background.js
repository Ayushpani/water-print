// Service worker: single owner of garden state and running totals.
// Popup and content scripts talk to it via chrome.runtime messaging.
importScripts("lib/config.js", "lib/estimate.js", "lib/garden.js");

const CONFIG = self.FootprintGardenConfig;
const Model = self.FootprintGardenModel;

const STORAGE_KEY = "footprintGardenState";

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function makeGarden(name) {
  return { id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name, plants: [] };
}

function defaultState() {
  const garden = makeGarden("My Garden");
  return {
    canMl: 0,
    totals: { waterMl: 0, energyWh: 0, co2G: 0 },
    dailyTotals: {}, // { "YYYY-MM-DD": { waterMl, energyWh, co2G } }
    gardens: [garden],
    activeGardenId: garden.id,
    streak: { current: 0, lastActiveDay: null },
    lastModel: null,
    lastPlatform: null,
    updatedAt: Date.now()
  };
}

// Migrate pre-multi-garden state (a flat `plants` array) into `gardens`.
function migrate(state) {
  if (!state.gardens) {
    const garden = makeGarden("My Garden");
    garden.plants = state.plants || [];
    state.gardens = [garden];
    state.activeGardenId = garden.id;
    delete state.plants;
  }
  return state;
}

async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return migrate(stored[STORAGE_KEY] || defaultState());
}

async function setState(state) {
  state.updatedAt = Date.now();
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  return state;
}

function activeGarden(state) {
  return state.gardens.find((g) => g.id === state.activeGardenId) || state.gardens[0];
}

function applyTick(state) {
  const now = Date.now();
  for (const garden of state.gardens) {
    garden.plants = Model.tickGarden(garden.plants, now);
    garden.plants = Model.maybeMultiply(garden.plants, now);
  }
  return state;
}

function updateStreak(state) {
  const key = todayKey();
  if (state.streak.lastActiveDay === key) return state;
  const yesterday = todayKey(new Date(Date.now() - 86400000));
  state.streak.current =
    state.streak.lastActiveDay === yesterday ? state.streak.current + 1 : 1;
  state.streak.lastActiveDay = key;
  state.streak.best = Math.max(state.streak.best || 0, state.streak.current);
  return state;
}

async function broadcastStateUpdated() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id) chrome.tabs.sendMessage(tab.id, { type: "STATE_UPDATED" }, () => void chrome.runtime.lastError);
  }
}

async function handleFootprintIncrement(payload) {
  let state = await getState();
  const { waterMl, energyWh, co2G, model, platform } = payload;

  state.canMl = Math.min(CONFIG.CAN_CAPACITY_ML, state.canMl + waterMl);
  state.totals.waterMl += waterMl;
  state.totals.energyWh += energyWh;
  state.totals.co2G += co2G;
  state.lastModel = model || state.lastModel;
  state.lastPlatform = platform || state.lastPlatform;

  const key = todayKey();
  const bucket = state.dailyTotals[key] || { waterMl: 0, energyWh: 0, co2G: 0 };
  bucket.waterMl += waterMl;
  bucket.energyWh += energyWh;
  bucket.co2G += co2G;
  state.dailyTotals[key] = bucket;

  state = updateStreak(state);
  state = applyTick(state);
  state = await setState(state);
  broadcastStateUpdated();
  return state;
}

async function handlePlant(speciesId) {
  let state = await getState();
  const species = CONFIG.SPECIES[speciesId];
  if (!species) throw new Error(`Unknown species: ${speciesId}`);
  if (!Model.canPlant(species, state.canMl)) {
    return { ok: false, reason: "not_enough_water", state };
  }
  const garden = activeGarden(state);
  if (garden.plants.length >= CONFIG.MAX_PLANTS_PER_GARDEN) {
    return { ok: false, reason: "garden_full", state };
  }
  state.canMl -= Model.costOf(speciesId);
  garden.plants.push(Model.createPlant(speciesId));
  state = applyTick(state);
  await setState(state);
  return { ok: true, state };
}

async function handleWater(plantId) {
  let state = await getState();
  const garden = activeGarden(state);
  const idx = garden.plants.findIndex((p) => p.id === plantId);
  if (idx === -1) return { ok: false, reason: "not_found", state };
  const cost = CONFIG.RE_WATER_COST_ML;
  if (state.canMl < cost) return { ok: false, reason: "not_enough_water", state };
  state.canMl -= cost;
  garden.plants[idx] = Model.waterPlant(garden.plants[idx], Date.now());
  state = applyTick(state);
  await setState(state);
  return { ok: true, state };
}

async function handleCreateGarden(name) {
  let state = await getState();
  if (state.gardens.length >= CONFIG.MAX_GARDENS) {
    return { ok: false, reason: "too_many_gardens", state };
  }
  const garden = makeGarden(name || `Garden ${state.gardens.length + 1}`);
  state.gardens.push(garden);
  state.activeGardenId = garden.id;
  await setState(state);
  return { ok: true, state };
}

async function handleSwitchGarden(gardenId) {
  let state = await getState();
  if (!state.gardens.some((g) => g.id === gardenId)) {
    return { ok: false, reason: "not_found", state };
  }
  state.activeGardenId = gardenId;
  await setState(state);
  return { ok: true, state };
}

async function handleRenameGarden(gardenId, name) {
  let state = await getState();
  const garden = state.gardens.find((g) => g.id === gardenId);
  if (!garden) return { ok: false, reason: "not_found", state };
  garden.name = (name || garden.name).slice(0, 24);
  await setState(state);
  return { ok: true, state };
}

async function handleDeleteGarden(gardenId) {
  let state = await getState();
  if (state.gardens.length <= 1) return { ok: false, reason: "last_garden", state };
  state.gardens = state.gardens.filter((g) => g.id !== gardenId);
  if (state.activeGardenId === gardenId) state.activeGardenId = state.gardens[0].id;
  await setState(state);
  return { ok: true, state };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case "FOOTPRINT_INCREMENT": {
          const state = await handleFootprintIncrement(message.payload);
          sendResponse({ ok: true, state });
          break;
        }
        case "GET_STATE": {
          let state = await getState();
          state = applyTick(state);
          await setState(state);
          sendResponse({ ok: true, state });
          break;
        }
        case "PLANT_SPECIES": {
          sendResponse(await handlePlant(message.speciesId));
          break;
        }
        case "WATER_PLANT": {
          sendResponse(await handleWater(message.plantId));
          break;
        }
        case "CREATE_GARDEN": {
          sendResponse(await handleCreateGarden(message.name));
          break;
        }
        case "SWITCH_GARDEN": {
          sendResponse(await handleSwitchGarden(message.gardenId));
          break;
        }
        case "RENAME_GARDEN": {
          sendResponse(await handleRenameGarden(message.gardenId, message.name));
          break;
        }
        case "DELETE_GARDEN": {
          sendResponse(await handleDeleteGarden(message.gardenId));
          break;
        }
        case "OPEN_GARDEN_WINDOW": {
          await chrome.windows.create({
            url: chrome.runtime.getURL("popup/popup.html"),
            type: "popup",
            width: 380,
            height: 660
          });
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, reason: "unknown_message_type" });
      }
    } catch (err) {
      sendResponse({ ok: false, reason: String(err) });
    }
  })();
  return true; // keep the message channel open for the async response
});

chrome.runtime.onInstalled.addListener(async () => {
  const state = await getState();
  await setState(state);
});
