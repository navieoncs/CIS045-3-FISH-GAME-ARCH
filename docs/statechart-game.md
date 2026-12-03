# Statechart — Respawn & AI Finite State Machines

## 1. Respawn FSM (`src/controller/RespawnController.js`)

```mermaid
stateDiagram-v2
    [*] --> playing
    playing --> counting : player:defeated / #onRequestPuzzle()
    counting --> playing : answer:submitted [isCorrect == true] / #onRespawnSuccess()
    counting --> gameover : answer:submitted [isCorrect == false] / #onGameOver()
    counting --> gameover : timer:timeout / #onGameOver()
    counting --> playing : game:restart
    gameover --> playing : game:restart
    gameover --> counting : player:defeated / #onRequestPuzzle()
```

## 2. AI Opponent FSM (`src/model/AiBrain.js`)

```mermaid
stateDiagram-v2
    [*] --> wander
    wander --> chase : enemy within AI_CHASE_RANGE (300)
    wander --> flee : health <= 30% and threat within AI_FLEE_RANGE (250)
    chase --> attack : enemy within AI_ATTACK_RANGE (80)
    chase --> flee : health <= 30% and threat within AI_FLEE_RANGE (250)
    chase --> wander : no target within 1.5 * AI_CHASE_RANGE
    attack --> chase : target out of AI_ATTACK_RANGE
    attack --> flee : health <= 30% and threat within AI_FLEE_RANGE (250)
    flee --> wander : threat > 1.5 * AI_FLEE_RANGE
```
