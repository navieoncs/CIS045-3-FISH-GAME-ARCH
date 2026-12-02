/**
 * @fileoverview Central configuration constants and service credentials.
 * @references
 *  - External APIs: Marc Conrad Fish Game API (https://marcconrad.com/uob/fish/api.php); Firebase Project Config (Firebase Console).
 *  - AI Assistance (Claude Sonnet / Gemini): Initial frozen CONFIG schema and decoupling/interpolation tuning constants.
 *  - By Me: Configured Firebase project credentials (anrgymermaids, asia-southeast1 RTDB), USE_MOCKS=false, and gameplay tunables.
 */
export const CONFIG = Object.freeze({
  USE_MOCKS: false,
  FISH_API_URL: 'https://marcconrad.com/uob/fish/api.php',
  FIREBASE: Object.freeze({
    apiKey: "AIzaSyCuk2dJ9dkyMIDx522F8YnclJ5ETFN3zaM",
    authDomain: "anrgymermaids.firebaseapp.com",
    projectId: "anrgymermaids",
    storageBucket: "anrgymermaids.firebasestorage.app",
    messagingSenderId: "853825248967",
    appId: "1:853825248967:web:9a572c437553ba2e2628e2",
    databaseURL: "https://anrgymermaids-default-rtdb.asia-southeast1.firebasedatabase.app"
  }),
  ARENA_WIDTH: 1920,
  ARENA_HEIGHT: 1080,
  PLAYER_START_HEALTH: 100,
  PLAYER_START_POWER: 1,
  AI_COUNT: 5,
  KNIFE_BASE_DAMAGE: 25,
  KNIFE_RANGE: 80,
  KNIFE_ARC_DEGREES: 60,
  KNIFE_COOLDOWN_MS: 600,
  ATTACK_COOLDOWN_MS: 600,
  PEARL_COUNT: 15,
  PEARL_HEALTH_VALUE: 15,
  PEARL_SCORE_VALUE: 50,
  AI_CHASE_RANGE: 300,
  AI_FLEE_RANGE: 250,
  AI_ATTACK_RANGE: 80,
  FISH_TIMEOUT_MS: 4000,
  FISH_RETRY_COUNT: 1,
  RESPAWN_COUNTDOWN_S: 10,
  GROWTH_POWER_PER_KILL: 1,
  HEALTH_SCALE_PER_POWER: 0,
  DAMAGE_SCALE_PER_POWER: 0,
  NETWORK_SYNC_HZ: 60,
  NETWORK_SYNC_INTERVAL_MS: 1000 / 60,

  // --- Frame-rate decoupling (see GameController / ArenaView / Arena) ---
  // Fixed logic timestep (Hz): simulation runs at a steady rate independent of
  // the monitor refresh / render frame rate.
  LOGIC_TICK_HZ: 60,
  // Maximum fixed-tick catch-up iterations per frame (prevents spiral of death).
  MAX_LOGIC_SUB_STEPS: 5,
  // Maximum simulation dt passed to the renderer (clamps tab-switch spikes).
  RENDER_MAX_DT: 0.1,

  // Network publish interval (ms), decoupled from the render rate.
  NETWORK_SEND_INTERVAL_MS: 1000 / 60,

  // Remote entity interpolation: render remote snakes ~80ms behind live
  // snapshots, keeping a 200ms snapshot buffer for re-interpolation.
  REMOTE_INTERPOLATION_DELAY_MS: 80,
  REMOTE_SNAPSHOT_BUFFER_MS: 200,

  // Viewport culling margin (arena-space px) around the visible window.
  VIEW_CULL_MARGIN_PX: 140,
});
