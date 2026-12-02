/**
 * @fileoverview Respawn Fish API puzzle modal with 10-second countdown bar and answer form.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Modal DOM markup, loading spinner, countdown bar, and answer submission events.
 *  - By Me: Reviewed puzzle UI flow and tested live/fallback Fish API image rendering.
 */
import { Events } from '../core/Events.js';

export class PuzzleView {
  constructor(container, eventBus) {
    this.container = container;
    this.bus = eventBus;
    this.element = null;

    this.#build();
    this.#bindEvents();
  }

  #build() {
    this.element = document.createElement('div');
    this.element.className = 'puzzle-overlay hidden';
    this.element.innerHTML = `
      <div class="puzzle-modal">
        <div class="puzzle-header">
          <div class="puzzle-title-group">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 12c-2.667 4.667-6 7-10 7s-7.333-2.333-10-7c2.667-4.667 6-7 10-7s7.333 2.333 10 7z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <h3>DEFEATED! SOLVE PUZZLE TO RESPAWN</h3>
          </div>
          <span class="puzzle-timer-badge" id="puzzle-timer-text">10s</span>
        </div>

        <div class="puzzle-progress-track">
          <div class="puzzle-progress-fill" id="puzzle-timer-bar" style="width: 100%;"></div>
        </div>

        <p class="puzzle-instructions">
          Count how many fish are in the image below to instantly respawn and <strong>keep your Power level</strong>!
        </p>

        <!-- Image Container -->
        <div class="puzzle-image-box">
          <div class="puzzle-loading-spinner" id="puzzle-spinner">
            <div class="spinner"></div>
            <span>Fetching puzzle from Fish Game API...</span>
          </div>
          <img id="puzzle-img" class="puzzle-img hidden" alt="Fish Counting Puzzle">
        </div>

        <p class="puzzle-fallback-note hidden" id="puzzle-fallback-note">
          Notice: Using offline puzzle (Fish API unreachable). Robustness fallback active.
        </p>

        <!-- Answer Submission Form -->
        <form class="puzzle-form" id="puzzle-form">
          <input
            type="number"
            id="puzzle-input"
            class="puzzle-input"
            placeholder="Enter count (e.g. 3)"
            min="0"
            max="20"
            autocomplete="off"
            required
            disabled
          >
          <button type="submit" class="btn-puzzle-submit" id="btn-puzzle-submit" disabled>
            Submit Answer
          </button>
        </form>
      </div>
    `;

    this.container.appendChild(this.element);

    this.timerText = this.element.querySelector('#puzzle-timer-text');
    this.timerBar = this.element.querySelector('#puzzle-timer-bar');
    this.spinner = this.element.querySelector('#puzzle-spinner');
    this.puzzleImg = this.element.querySelector('#puzzle-img');
    this.fallbackNote = this.element.querySelector('#puzzle-fallback-note');
    this.form = this.element.querySelector('#puzzle-form');
    this.input = this.element.querySelector('#puzzle-input');
    this.btnSubmit = this.element.querySelector('#btn-puzzle-submit');

    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const guess = this.input.value.trim();
      if (!guess) return;
      this.btnSubmit.disabled = true;
      this.input.disabled = true;
      this.bus.emit(Events.ANSWER_SUBMITTED, guess);
    });
  }

  #bindEvents() {
    this.bus.on(Events.PUZZLE_REQUESTED, () => {
      this.showLoading();
    });

    this.bus.on(Events.PUZZLE_LOADED, (puzzle) => {
      this.showPuzzle(puzzle);
    });

    this.bus.on(Events.TIMER_TICK, (secondsLeft) => {
      this.updateTimer(secondsLeft);
    });

    this.bus.on(Events.RESPAWN_SUCCEEDED, () => {
      this.hide();
    });

    this.bus.on(Events.GAME_OVER, () => {
      this.hide();
    });
  }

  showLoading() {
    this.element.classList.remove('hidden');
    this.spinner.classList.remove('hidden');
    this.puzzleImg.classList.add('hidden');
    this.fallbackNote.classList.add('hidden');
    this.input.disabled = true;
    this.input.value = '';
    this.btnSubmit.disabled = true;
    this.timerText.textContent = '10s';
    this.timerBar.style.width = '100%';
  }

  showPuzzle(puzzle) {
    this.spinner.classList.add('hidden');
    this.puzzleImg.src = puzzle.imageSrc;
    this.puzzleImg.classList.remove('hidden');

    if (puzzle.isFallback) {
      this.fallbackNote.classList.remove('hidden');
    }

    this.input.disabled = false;
    this.btnSubmit.disabled = false;
    this.input.focus();
  }

  updateTimer(secondsLeft) {
    const total = 10;
    this.timerText.textContent = `${secondsLeft}s`;
    const pct = Math.max(0, Math.min(100, (secondsLeft / total) * 100));
    this.timerBar.style.width = `${pct}%`;

    if (secondsLeft <= 3) {
      this.timerBar.style.backgroundColor = '#ff1744';
      this.timerText.style.color = '#ff1744';
    } else {
      this.timerBar.style.backgroundColor = '#00e5ff';
      this.timerText.style.color = '#00e5ff';
    }
  }

  hide() {
    this.element.classList.add('hidden');
    this.input.value = '';
  }
}
