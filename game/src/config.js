// Starforge Salvage — tuning constants. One place for every number that
// decides how the game feels, so balance passes touch only this file.
export const CONFIG = {
  // Arena (matches the 1280x720 canvas).
  W: 1280,
  H: 720,

  // Player skiff.
  playerRadius: 16,
  thrust: 980, // px/s^2 acceleration while a thrust key is held
  maxSpeed: 360, // px/s
  drag: 2.1, // velocity damping per second with no thrust
  bounce: 0.45, // wall bounce energy kept

  // Pulse bolt (left click / Space).
  boltSpeed: 640,
  boltLife: 0.55, // seconds of flight
  boltRadius: 5,
  fireCooldown: 0.16,
  boltDamage: 1,

  // Tractor beam (E / right click): yanks cores toward the skiff.
  tractorRange: 280,
  tractorPull: 900,

  // Salvage cores.
  coreRadius: 13,
  collectRadius: 30, // player pickup distance
  magnetRadius: 78, // gentle pull once this close
  coreBase: 100, // points before combo / graze
  coreDrift: 26, // max drift speed
  grazeRange: 90, // hazard within this range makes a pickup a graze
  grazeMult: 3,

  // Combo: each pickup within the window raises the multiplier by 1.
  comboWindow: 3.0, // seconds
  comboMax: 8, // multiplier caps at x8

  // Hazards.
  mineRadius: 17,
  mineDrift: 34,
  mineScore: 50, // destroying a mine with a bolt
  droneRadius: 15,
  droneHp: 2,
  droneScore: 150,
  droneStalkSpeed: 130,
  droneTelegraph: 0.55, // lock-on line before the lunge
  droneLungeSpeed: 540,
  droneLungeTime: 0.6,
  droneCooldown: 0.9,

  // Scrap Titan (every 5th wave).
  titanHp: 42,
  titanRadius: 64,
  titanCoreRadius: 26,
  titanScore: 2000,
  titanSpawnInterval: 4.5, // seconds between drone spawns
  titanMaxDrones: 3,

  // Waves.
  waveClearBase: 500, // + 100 per wave number
  waveBannerTime: 2.4,
  spawnInterval: 0.85, // seconds between queued spawns
  minesPerWave: (n) => 3 + n,
  dronesPerWave: (n) => (n >= 2 ? 1 + Math.floor(n / 2) : 0),
  waveSpeed: (n) => 1 + 0.07 * (n - 1), // hazard speed multiplier

  // Player damage.
  startHull: 3,
  invulnTime: 2.0,
  shakeTime: 0.45,
  flashTime: 0.3,

  // Scoring extras.
  creditsPerCore: 25, // salvage banked per core

  // First death should not arrive before ~10s of careless play: hazards
  // spawn at the edges, away from the player, and drift in slowly.
  spawnMargin: 90, // spawns keep this distance from the arena edge
  spawnClear: 220, // spawns keep this distance from the player
};
