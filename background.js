// Service worker: single owner of garden state and running totals.
// Popup and content scripts talk to it via chrome.runtime messaging.
importScripts("lib/config.js", "lib/estimate.js", "lib/garden.js");

const CONFIG = self.FootprintGardenConfig;
const Model = self.FootprintGardenModel;

const STORAGE_KEY = "footprintGardenState";

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function defaultState() {
  return {
    canMl: 0,
    totals: { waterMl: 0, energyWh: 0, co2G: 0 },
    dailyTotals: {}, // { "YYYY-MM-DD": { waterMl, energyWh, co2G } }
    plants: [],
    streak: { current: 0, lastActiveDay: null },
    lastModel: null,
    lastPlatform: null,
    updatedAt: Date.now()
  };
}

async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return stored[STORAGE_KEY] || defaultState();
}

async function setState(state) {
  state.updatedAt = Date.now();
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  return state;
}

function applyTick(state) {
  const now = Date.now();
  state.plants = Model.tickGarden(state.plants, now);
  state.plants = Model.maybeMultiply(state.plants, now);
  return state;
}

function updateStreak(state) {
  const key = todayKey();
  if (state.streak.lastActiveDay === key) return state;
  const yesterday = todayKey(new Date(Date.now() - 86400000));
  state.streak.current =
    state.streak.lastActiveDay === yesterday ? state.streak.current + 1 : 1;
  state.streak.lastActiveDay = key;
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
  state.canMl -= Model.costOf(speciesId);
  state.plants.push(Model.createPlant(speciesId));
  state = applyTick(state);
  await setState(state);
  return { ok: true, state };
}

async function handleWater(plantId) {
  let state = await getState();
  const idx = state.plants.findIndex((p) => p.id === plantId);
  if (idx === -1) return { ok: false, reason: "not_found", state };
  const cost = CONFIG.CAN_CAPACITY_ML * 0.1;
  if (state.canMl < cost) return { ok: false, reason: "not_enough_water", state };
  state.canMl -= cost;
  state.plants[idx] = Model.waterPlant(state.plants[idx], Date.now());
  state = applyTick(state);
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
          const result = await handlePlant(message.speciesId);
          sendResponse(result);
          break;
        }
        case "WATER_PLANT": {
          const result = await handleWater(message.plantId);
          sendResponse(result);
          break;
        }
        case "OPEN_GARDEN_WINDOW": {
          await chrome.windows.create({
            url: chrome.runtime.getURL("popup/popup.html"),
            type: "popup",
            width: 360,
            height: 640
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
