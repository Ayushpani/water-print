// Garden model: plants, growth stages, multiplying, wilting.
// Pure functions over plain-object state so it's easy to persist/test.
(function (root) {
  const CONFIG = root.FootprintGardenConfig;

  function createPlant(speciesId) {
    return {
      id: `${speciesId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      species: speciesId,
      stage: "seed",
      plantedAt: Date.now(),
      lastWateredAt: Date.now(),
      health: 1
    };
  }

  function canPlant(species, canMl) {
    const cost = species.costFraction * CONFIG.CAN_CAPACITY_ML;
    return canMl >= cost;
  }

  function costOf(speciesId) {
    const species = CONFIG.SPECIES[speciesId];
    return species.costFraction * CONFIG.CAN_CAPACITY_ML;
  }

  // Advance a single plant's stage based on elapsed grow time, and apply
  // gentle health decay if it hasn't been watered in a while.
  function tickPlant(plant, now) {
    const species = CONFIG.SPECIES[plant.species];
    const stages = CONFIG.GROWTH_STAGES;
    const elapsed = now - plant.plantedAt;
    const stageIdx = Math.min(
      stages.length - 1,
      Math.floor((elapsed / species.growMs) * (stages.length - 1))
    );
    const nextStage = stages[stageIdx];

    const sinceWatered = now - plant.lastWateredAt;
    const wiltAfterMs = species.growMs * 2;
    let health = plant.health;
    if (sinceWatered > wiltAfterMs) {
      health = Math.max(0, health - 0.1);
    }

    return { ...plant, stage: nextStage, health };
  }

  function tickGarden(plants, now) {
    return plants.map((p) => tickPlant(p, now));
  }

  // Mature, healthy plants may spawn a new seedling of the same species,
  // up to MAX_PLANTS.
  function maybeMultiply(plants, now) {
    if (plants.length >= CONFIG.MAX_PLANTS_PER_GARDEN) return plants;
    const matureHealthy = plants.filter(
      (p) => p.stage === "mature" && p.health > 0.7
    );
    if (matureHealthy.length === 0) return plants;

    const parent = matureHealthy[Math.floor(Math.random() * matureHealthy.length)];
    const daysSincePlanted = (now - parent.plantedAt) / (1000 * 60 * 60 * 24);
    // Small, slow chance so the garden expands over days/weeks, not minutes.
    const spawnChance = Math.min(0.3, daysSincePlanted * 0.02);
    if (Math.random() < spawnChance) {
      return [...plants, createPlant(parent.species)];
    }
    return plants;
  }

  function waterPlant(plant, now) {
    return { ...plant, lastWateredAt: now, health: Math.min(1, plant.health + 0.3) };
  }

  root.FootprintGardenModel = {
    createPlant,
    canPlant,
    costOf,
    tickPlant,
    tickGarden,
    maybeMultiply,
    waterPlant
  };
})(typeof self !== "undefined" ? self : globalThis);
