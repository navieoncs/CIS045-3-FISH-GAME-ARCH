# Fish API Notes

- **Documentation:** `https://marcconrad.com/uob/fish/doc.php`
- **API Endpoint:** `https://marcconrad.com/uob/fish/api.php`
- **Request Method:** `GET`
- **Response Format:** JSON (e.g., `{"question": "<image_url>", "fish": <number>, "chest": <number>}` or `solution` field depending on endpoint variant)
- **Timeout & Retry Strategy (`src/services/HttpFishService.js`):**
  - First attempt calls `/api/fish` via `dev_server.py` locally or `netlify/functions/fish-proxy.js` in production (avoids browser CORS issues); retry (`FISH_RETRY_COUNT: 1`) calls `CONFIG.FISH_API_URL` directly with `AbortController` (`FISH_TIMEOUT_MS: 4000`).
  - `mapApiResponseToPuzzle(raw)` normalizes `question` / `image` / `url` / `imageUrl` and `fish` / `solution` / `count` (preserving `0` without coercing to `null`).
  - If all network attempts fail, `MockFishService` generates a local SVG puzzle with `isFallback: true`.
- **Answer Checking:** Numeric comparison (`parseInt(guess, 10) === puzzle.expectedCount`) performed in `HttpFishService.checkAnswer(puzzle, guess)`.
