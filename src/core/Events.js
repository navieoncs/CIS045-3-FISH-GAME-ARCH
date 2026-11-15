/**
 * Events.js
 * Purpose: Central registry of all event type constants used by the EventBus.
 * Themes: Event-driven programming — all event names in one place prevents typos.
 * Generated with Claude Sonnet and reviewed by the student.
 */
export const Events = Object.freeze({
  INPUT_MOVE:            'input:move',
  INPUT_ATTACK:          'input:attack',
  INPUT_DASH:            'input:dash',
  MERMAID_DAMAGED:       'mermaid:damaged',
  MERMAID_DEFEATED:      'mermaid:defeated',
  MERMAID_GREW:          'mermaid:grew',
  PEARL_COLLECTED:       'pearl:collected',
  PUZZLE_REQUESTED:      'puzzle:requested',
  PUZZLE_LOADED:         'puzzle:loaded',
  PUZZLE_FAILED_TO_LOAD: 'puzzle:failedToLoad',
  ANSWER_SUBMITTED:      'answer:submitted',
  TIMER_TICK:            'timer:tick',
  RESPAWN_SUCCEEDED:     'respawn:succeeded',
  GAME_OVER:             'game:over',
  AUTH_CHANGED:          'auth:changed',
  ROOM_REMOTE_STATE:     'room:remoteState',
});
