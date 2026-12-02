# Testing Evidence

## Automated Unit Tests (Node.js Test Runner)

Command executed:
```bash
node --test tests/*.test.js
```

Result: **34 tests, 34 passed, 0 failed, 0 skipped.**

| Test File | Scope Verified | Cases | Status |
|---|---|---|---|
| `tests/arena.test.js` | Arena initialization, knife arc & contact combat, 25% damage per hit, pearl healing, 1v1 friendly mode, fish wandering, remote player sync | 8 | Pass |
| `tests/eventbus.test.js` | Pub/sub delivery, unsubscribe, multi-handler dispatch, no cross-firing | 5 | Pass |
| `tests/gamemodel.test.js` | Score/kill tracking for authenticated UIDs and ignoring remote/AI pearl collection | 2 | Pass |
| `tests/mapper.test.js` | `mapApiResponseToPuzzle` normalization (`solution` vs `fish`, `0` handling, string parsing, error on missing image) | 5 | Pass |
| `tests/mermaid.test.js` | Mermaid defaults, damage/death, power growth, attack & dash cooldowns | 5 | Pass |
| `tests/respawn.test.js` | Correct puzzle respawns keeping power; wrong answer triggers `GAME_OVER` and persists high score | 3 | Pass |
| `tests/statemachine.test.js` | Initial state, `onEnter`/`onExit` hooks, guards, timed transitions | 6 | Pass |

## Local Server Syntax Check
Command executed:
```bash
python -m py_compile dev_server.py
```
Result: Exit code `0` (valid Python syntax).
