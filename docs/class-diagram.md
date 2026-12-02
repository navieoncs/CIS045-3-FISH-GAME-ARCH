# Class Diagram — Mermaid Arena

This diagram reflects the implemented ES module architecture in `src/`.

```mermaid
classDiagram
    class EventBus {
        +on(type, handler)
        +emit(type, payload)
    }

    class StateMachine {
        +currentState
        +transition(event, payload)
        +destroy()
    }

    class Arena {
        +player: Mermaid
        +remotePlayers: Map
        +aiMermaids: Array
        +pearls: Array
        +init(playerName, power, isFriendlyBattle, playerId, isHost)
        +step(dt)
        +resolveCombat()
        +resolvePearls()
        +syncRemotePlayer(uid, data)
    }

    class Mermaid {
        +id: string
        +name: string
        +health: number
        +power: number
        +isAttacking: boolean
        +attack()
        +dash()
        +takeDamage(amount)
        +heal(amount)
        +grow(levels)
        +serialize()
    }

    class AiBrain {
        +state: AiState
        +update(dt, allMermaids, pearls)
    }

    class GameModel {
        +score: number
        +kills: number
        +phase: string
        +user: object
        +startGame(user)
        +reset()
    }

    class GameController {
        +start(roomId)
        +stop()
    }

    class RespawnController {
        +currentPuzzle: object
        +fsm: StateMachine
        +reset()
        +destroy()
    }

    class InputController {
        +attach()
        +detach()
        +update()
    }

    class FishService {
        <<interface>>
        +getPuzzle()
        +checkAnswer(puzzle, guess)
    }
    class HttpFishService
    class MockFishService

    class AuthService {
        <<interface>>
        +register(email, password, displayName)
        +login(email, password)
        +logout()
        +onAuthChange(callback)
    }
    class FirebaseAuthService
    class MockAuthService

    class PlayerStore {
        <<interface>>
        +loadProfile(uid)
        +saveScore(uid, score, power)
        +topScores(limit)
    }
    class FirebasePlayerStore
    class LocalPlayerStore

    class RoomService {
        <<interface>>
        +createRoom(roomId, hostData)
        +joinRoom(roomId, playerData)
        +publishState(roomId, uid, state)
        +onRemoteState(roomId, myUid, callback)
        +leaveRoom(roomId, uid)
    }
    class HybridRoomService
    class FirebaseRoomService
    class MockRoomService

    Arena "1" *-- "1..*" Mermaid : manages
    Arena "1" *-- "0..*" AiBrain : updates
    AiBrain --> Mermaid : controls
    GameController --> Arena : steps
    GameController --> GameModel : checks phase
    GameController --> InputController : polls
    GameController --> RoomService : syncs state
    RespawnController *-- StateMachine : uses
    RespawnController --> FishService : requests puzzle
    RespawnController --> PlayerStore : saves score
    RespawnController --> Arena : respawns player
    FishService <|-- HttpFishService
    FishService <|-- MockFishService
    AuthService <|-- FirebaseAuthService
    AuthService <|-- MockAuthService
    PlayerStore <|-- FirebasePlayerStore
    PlayerStore <|-- LocalPlayerStore
    RoomService <|-- HybridRoomService
    RoomService <|-- FirebaseRoomService
    RoomService <|-- MockRoomService
```
