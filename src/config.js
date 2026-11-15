/**
 * config.js
 * Purpose: Central configuration — all tunable game numbers live here.
 * Themes: Software design principles (single source of truth for constants).
 * Generated with Claude Sonnet and reviewed by the student.
 */
export const CONFIG = Object.freeze({
  USE_MOCKS: false, // Set to false to use Firebase Auth and Realtime Database; true for offline mock
  FISH_API_URL: 'https://marcconrad.com/uob/fish/api.php',
  FIREBASE: Object.freeze({
    apiKey: "AIzaSyCuk2dJ9dkyMIDx522F8YnclJ5ETFN3zaM",
    authDomain: "anrgymermaids.firebaseapp.com",
    projectId: "anrgymermaids",
    storageBucket: "anrgymermaids.firebasestorage.app",
    messagingSenderId: "853825248967",
    appId: "1:853825248967:web:9a572c437553ba2e2628e2",
    databaseURL: "https://anrgymermaids-default-rtdb.firebaseio.com"
  }),
  ARENA_WIDTH: 1920,
  ARENA_HEIGHT: 1080,
  PLAYER_START_HEALTH: 100,
  PLAYER_START_POWER: 1,
  AI_COUNT: 5,
  KNIFE_BASE_DAMAGE: 25, // 25% of 100 HP: exactly 4 hits to kill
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
  NETWORK_SYNC_INTERVAL_MS: 1000 / 60, // 60Hz (~16.67ms) refresh rate for multiplayer network sync
});
