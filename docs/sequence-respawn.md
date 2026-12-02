# Sequence Diagram — Fish API Respawn Flow

```mermaid
sequenceDiagram
    actor Player
    participant Arena as Arena
    participant Bus as EventBus
    participant RC as RespawnController
    participant FS as HttpFishService
    participant Server as dev_server / Fish API
    participant PV as PuzzleView
    participant PS as FirebasePlayerStore

    Arena->>Bus: emit(MERMAID_DEFEATED, isPlayer=true)
    Bus->>RC: notify defeat -> transition("player:defeated")
    RC->>Bus: emit(PUZZLE_REQUESTED)
    Bus->>PV: showLoading()
    RC->>FS: getPuzzle()
    FS->>Server: GET /api/fish (or marcconrad.com/uob/fish/api.php)
    Server-->>FS: JSON { question, fish }
    FS-->>RC: normalized puzzle { id, imageSrc, expectedCount }
    RC->>Bus: emit(PUZZLE_LOADED, puzzle)
    Bus->>PV: showPuzzle(puzzle)
    RC->>Bus: emit(TIMER_TICK, 10..0)

    alt Player answers correctly within 10s
        Player->>PV: submit count
        PV->>Bus: emit(ANSWER_SUBMITTED, guess)
        Bus->>RC: checkAnswer(puzzle, guess) -> true
        RC->>Arena: respawn player at safe position (keep power)
        RC->>Bus: emit(RESPAWN_SUCCEEDED)
        Bus->>PV: hide()
    else Wrong answer or 10s timeout
        RC->>PS: saveScore(uid, score, power, displayName)
        RC->>Bus: emit(GAME_OVER, finalScore, kills)
        Bus->>PV: hide()
    end
```
