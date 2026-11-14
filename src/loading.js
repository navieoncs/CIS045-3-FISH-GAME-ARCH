/**
 * loading.js
 * Purpose: Parallax hero initialization and auth/dashboard UI rendering.
 * Themes: All four (parallax as loading screen → identity via auth → events via UI events → interoperability via service calls).
 * Generated with Claude Sonnet and reviewed by the student.
 */

// ============================================================
// Section 1: Parallax Hero (GSAP + ScrollTrigger + Lenis)
// ============================================================

/**
 * Initialises the sticky parallax hero section.
 * gsap, ScrollTrigger, and Lenis are globals injected via CDN <script> tags in index.html.
 *
 * @returns {Function} cleanup — call to kill all ScrollTriggers and destroy Lenis.
 */
export function initParallax() {
  // gsap and ScrollTrigger are globals from CDN script tags
  gsap.registerPlugin(ScrollTrigger);

  const triggerEl = document.querySelector('[data-parallax-layers]');
  if (!triggerEl) return () => {};

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: '0% 0%',
      end: '100% 0%',
      scrub: 1, // Fluid smoothing between scroll position and animation
    }
  });

  const layers = [
    { layer: '1', yPercent: 60 },
    { layer: '3', yPercent: 30 },
  ];

  layers.forEach((def, idx) => {
    tl.to(
      triggerEl.querySelectorAll(`[data-parallax-layer="${def.layer}"]`),
      { yPercent: def.yPercent, ease: 'none' },
      idx === 0 ? undefined : '<'
    );
  });

  // Lenis smooth scrolling with optimized easing
  const lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);

  // Ensure video autoplays smoothly
  const video = triggerEl.querySelector('video');
  if (video) {
    video.play().catch(() => {});
  }

  // CTA button: use Lenis scrollTo for buttery-smooth transition
  const cta = document.getElementById('scroll-cta');
  if (cta) {
    cta.addEventListener('click', () => {
      const authSection = document.getElementById('auth-section');
      if (authSection) {
        lenis.scrollTo(authSection, { duration: 1.4 });
      }
    });
  }

  return () => {
    ScrollTrigger.getAll().forEach(st => st.kill());
    lenis.destroy();
  };
}

// ============================================================
// Section 2: Auth / Dashboard UI
// ============================================================

// Unique in-memory runtime ID per browser tab/window to prevent ID collision in multiplayer
const RUNTIME_TAB_ID = 'tab_' + Math.random().toString(36).substring(2, 9) + '_' + Math.floor(Math.random() * 1000);

export function getOrCreatePlayer(authService = null) {
  const baseUser = authService?.currentUser;
  
  if (baseUser) {
    return {
      uid: `${baseUser.uid}#${RUNTIME_TAB_ID}`,
      accountUid: baseUser.uid,
      displayName: baseUser.displayName || baseUser.email?.split('@')[0] || 'Mermaid Warrior',
      isGuest: false,
    };
  }

  let name = sessionStorage.getItem('mermaid_tab_name');
  if (!name) {
    const titles = ['Ocean Striker', 'Tidal Blade', 'Deep Siren', 'Coral Hunter', 'Wave Knight'];
    name = titles[Math.floor(Math.random() * titles.length)] + ' #' + RUNTIME_TAB_ID.slice(-3).toUpperCase();
    sessionStorage.setItem('mermaid_tab_name', name);
  }

  return {
    uid: `guest#${RUNTIME_TAB_ID}`,
    accountUid: `guest#${RUNTIME_TAB_ID}`,
    displayName: name,
    isGuest: true,
  };
}

/**
 * Builds and injects the auth card + dashboard card into #auth-section,
 * then wires up all event listeners and delegates to authService / playerStore.
 *
 * @param {object|null} authService  - Service with login(), register(), logout(), onAuthChange()
 * @param {object|null} playerStore  - Service with getProfile(uid), initProfile(uid, displayName)
 */
export function initAuth(authService, playerStore) {
  const authSection = document.getElementById('auth-section');
  if (!authSection) return;

  // ── Inject HTML ─────────────────────────────────────────────────
  authSection.innerHTML = `
    <!-- Auth Card -->
    <div class="auth-card" id="auth-card">
      <div class="card-logo">
        <div class="logo-icon-wrapper">
          <svg class="game-logo-svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2v20M8 5v6a4 4 0 0 0 8 0V5M4 7v4a8 8 0 0 0 16 0V7"/>
          </svg>
        </div>
        <h2>MERMAID ARENA</h2>
        <p class="tagline">Underwater Combat &amp; Survival</p>
      </div>

      <!-- Tab Switcher -->
      <div class="tab-switcher" role="tablist">
        <button class="tab-btn active" data-tab="login" role="tab" aria-selected="true">Login</button>
        <button class="tab-btn" data-tab="register" role="tab" aria-selected="false">Register</button>
      </div>

      <!-- Login Form -->
      <form id="login-form" data-form="login" novalidate>
        <div class="form-group">
          <label for="login-email">Email</label>
          <input type="email" id="login-email" name="email" placeholder="arena@example.com" autocomplete="email" required>
        </div>
        <div class="form-group">
          <label for="login-password">Password</label>
          <input type="password" id="login-password" name="password" placeholder="••••••••" autocomplete="current-password" required>
        </div>
        <button type="submit" class="btn-primary">Login</button>
        <div class="auth-divider">or</div>
        <button type="button" class="btn-guest" id="guest-btn">
          <svg class="btn-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          <span>Play as Guest</span>
        </button>
        <p class="error-msg" id="login-error" role="alert" aria-live="polite"></p>
      </form>

      <!-- Register Form (hidden by default) -->
      <form id="register-form" data-form="register" class="hidden" novalidate>
        <div class="form-group">
          <label for="reg-email">Email</label>
          <input type="email" id="reg-email" name="email" placeholder="arena@example.com" autocomplete="email" required>
        </div>
        <div class="form-group">
          <label for="reg-name">Display Name</label>
          <input type="text" id="reg-name" name="displayName" placeholder="Choose your mermaid name" autocomplete="username" required maxlength="30">
        </div>
        <div class="form-group">
          <label for="reg-password">Password</label>
          <input type="password" id="reg-password" name="password" placeholder="Min. 6 characters" autocomplete="new-password" required minlength="6">
        </div>
        <button type="submit" class="btn-primary">Create Account</button>
        <p class="error-msg" id="register-error" role="alert" aria-live="polite"></p>
      </form>
    </div>

    <!-- Dashboard Card (hidden until logged in) -->
    <div class="dashboard-card hidden" id="dashboard-card">
      <!-- Player Profile Header -->
      <div class="player-profile-header">
        <div class="player-avatar-circle">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM19 21a7 7 0 0 0-14 0"/>
          </svg>
          <span class="online-indicator" title="Connected"></span>
        </div>
        <div class="player-info">
          <h3 class="welcome-text" id="welcome-text">Commander</h3>
          <span class="player-badge">Arena Combatant</span>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-icon-wrapper">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </div>
          <div class="stat-value" id="stat-high-score">—</div>
          <div class="stat-label">High Score</div>
        </div>

        <div class="stat-box">
          <div class="stat-icon-wrapper">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="10" r="1"/><circle cx="16" cy="14" r="1"/>
            </svg>
          </div>
          <div class="stat-value" id="stat-games-played">—</div>
          <div class="stat-label">Games Played</div>
        </div>

        <div class="stat-box">
          <div class="stat-icon-wrapper">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
            </svg>
          </div>
          <div class="stat-value" id="stat-best-power">—</div>
          <div class="stat-label">Power Level</div>
        </div>
      </div>

      <div class="action-buttons">
        <button class="btn-action btn-solo" id="btn-solo">
          <svg class="btn-svg-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5L18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-4 4M2 19l2 2"/>
          </svg>
          <span>Solo Arena</span>
        </button>

        <button class="btn-action btn-friends" id="btn-friends">
          <svg class="btn-svg-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <span>Play with Friends</span>
        </button>

        <button class="btn-action btn-leaderboard" id="btn-leaderboard">
          <svg class="btn-svg-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 9H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2"/>
            <path d="M18 9h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-2"/>
            <path d="M4 22h16"/>
            <path d="M10 14.66V17c0 .55-.45 1-1 1H7v4h10v-4h-2c-.55 0-1-.45-1-1v-2.34"/>
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>
          </svg>
          <span>Leaderboard</span>
        </button>

        <button class="btn-action btn-logout" id="btn-logout">
          <svg class="btn-svg-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          <span>Logout</span>
        </button>
      </div>
    </div>

    <!-- Friendly Battle Modal (hidden until opened) -->
    <div class="leaderboard-overlay hidden" id="friends-overlay" role="dialog" aria-modal="true" aria-label="Play with Friends">
      <div class="leaderboard-panel friends-panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            <h3>Play with Friends</h3>
          </div>
          <button class="btn-close-icon" id="btn-close-friends" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <p class="friends-subtitle">Duel your friends in a real-time multiplayer arena battle!</p>

        <div class="friends-actions">
          <div class="room-card">
            <h4>Host a Private Battle</h4>
            <p>Generate a room link and share it with friends to fight together.</p>
            <button type="button" class="btn-action btn-friends" id="btn-create-room">
              <svg class="btn-svg-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
              <span>Create Battle Room</span>
            </button>
            <div class="room-share-box hidden" id="room-share-box">
              <label>Room Code:</label>
              <div class="room-code-display">
                <span id="created-room-code">MERMAID-9281</span>
                <button type="button" class="btn-copy-code" id="btn-copy-code">Copy Link</button>
              </div>
              <p class="room-waiting-hint" id="room-waiting-hint">⏳ Waiting for friend to open link... Launches battleground automatically when opened!</p>
              <button type="button" class="btn-action btn-solo" id="btn-enter-room-now" style="margin-top: 10px; width: 100%;">
                <span>Enter Arena Directly</span>
              </button>
            </div>
          </div>

          <div class="room-divider"><span>OR</span></div>

          <div class="room-card">
            <h4>Join a Friend's Battle</h4>
            <p>Enter the battle room code provided by the host.</p>
            <div class="join-input-group">
              <input type="text" id="join-room-code" placeholder="Enter Room Code" maxlength="20">
              <button type="button" class="btn-action btn-solo" id="btn-join-room">
                <svg class="btn-svg-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>
                </svg>
                <span>Join</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Leaderboard Overlay (hidden until opened) -->
    <div class="leaderboard-overlay hidden" id="leaderboard-overlay" role="dialog" aria-modal="true" aria-label="Leaderboard">
      <div class="leaderboard-panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 9H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2"/>
              <path d="M18 9h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-2"/>
              <path d="M4 22h16"/>
              <path d="M10 14.66V17c0 .55-.45 1-1 1H7v4h10v-4h-2c-.55 0-1-.45-1-1v-2.34"/>
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>
            </svg>
            <h3>Top Mermaids</h3>
          </div>
          <button class="btn-close-icon" id="btn-close-lb" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div id="leaderboard-list">
          <!-- entries populated dynamically -->
        </div>
      </div>
    </div>
  `;

  // ── Element references ──────────────────────────────────────────
  const authCard      = authSection.querySelector('#auth-card');
  const dashCard      = authSection.querySelector('#dashboard-card');
  const loginForm     = authSection.querySelector('#login-form');
  const registerForm  = authSection.querySelector('#register-form');
  const loginError    = authSection.querySelector('#login-error');
  const registerError = authSection.querySelector('#register-error');
  const tabBtns       = authSection.querySelectorAll('.tab-btn');
  const guestBtn      = authSection.querySelector('#guest-btn');

  const welcomeText   = authSection.querySelector('#welcome-text');
  const statHighScore = authSection.querySelector('#stat-high-score');
  const statGames     = authSection.querySelector('#stat-games-played');
  const statPower     = authSection.querySelector('#stat-best-power');

  const btnSolo        = authSection.querySelector('#btn-solo');
  const btnFriends     = authSection.querySelector('#btn-friends');
  const btnLeaderboard = authSection.querySelector('#btn-leaderboard');
  const btnLogout      = authSection.querySelector('#btn-logout');

  const lbOverlay  = authSection.querySelector('#leaderboard-overlay');
  const lbList     = authSection.querySelector('#leaderboard-list');
  const btnCloseLb = authSection.querySelector('#btn-close-lb');

  const friendsOverlay   = authSection.querySelector('#friends-overlay');
  const btnCloseFriends   = authSection.querySelector('#btn-close-friends');
  const btnCreateRoom     = authSection.querySelector('#btn-create-room');
  const roomShareBox      = authSection.querySelector('#room-share-box');
  const createdRoomCode   = authSection.querySelector('#created-room-code');
  const btnCopyCode       = authSection.querySelector('#btn-copy-code');
  const btnJoinRoom       = authSection.querySelector('#btn-join-room');
  const joinRoomCode      = authSection.querySelector('#join-room-code');

  // ── Helpers ─────────────────────────────────────────────────────

  /** Show the auth card, hide the dashboard card. */
  function showAuth() {
    authCard.classList.remove('hidden');
    dashCard.classList.add('hidden');
    loginError.textContent = '';
    registerError.textContent = '';
  }

  /**
   * Show the dashboard for a logged-in (or guest) user.
   * Fetches profile from playerStore if available.
   *
   * @param {object} user - { uid, displayName, isGuest? }
   */
  async function showDashboard(user) {
    authCard.classList.add('hidden');
    dashCard.classList.remove('hidden');

    const greeting = user.isGuest
      ? 'Guest Player'
      : (user.displayName || user.email?.split('@')[0] || 'Mermaid Combatant');
    welcomeText.textContent = greeting;

    // Default stats while loading
    statHighScore.textContent = '—';
    statGames.textContent     = '—';
    statPower.textContent     = '—';

    // Load profile from store (skip for guest)
    if (!user.isGuest && playerStore) {
      try {
        // LocalPlayerStore uses loadProfile(); FirebasePlayerStore may use getProfile()
        const loader = playerStore.loadProfile ?? playerStore.getProfile;
        const profile = loader ? await loader.call(playerStore, user.uid) : null;
        statHighScore.textContent = profile?.highScore    ?? 0;
        statGames.textContent     = profile?.gamesPlayed  ?? 0;
        statPower.textContent     = profile?.bestPower    ?? 1;
      } catch (err) {
        console.warn('[initAuth] Could not load player profile:', err);
        statHighScore.textContent = '—';
        statGames.textContent     = '—';
        statPower.textContent     = '—';
      }
    } else if (user.isGuest) {
      statHighScore.textContent = 'N/A';
      statGames.textContent     = 'N/A';
      statPower.textContent     = 'N/A';
    }
  }

  /** Show an error message on the specified form. */
  function setError(el, msg) {
    el.textContent = msg;
  }

  // ── Tab Switching ──────────────────────────────────────────────
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;

      tabBtns.forEach(b => {
        b.classList.toggle('active', b.dataset.tab === tab);
        b.setAttribute('aria-selected', String(b.dataset.tab === tab));
      });

      loginForm.classList.toggle('hidden',    tab !== 'login');
      registerForm.classList.toggle('hidden', tab !== 'register');

      loginError.textContent    = '';
      registerError.textContent = '';
    });
  });

  // ── Login Form ─────────────────────────────────────────────────
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setError(loginError, '');

    const email    = loginForm.querySelector('#login-email').value.trim();
    const password = loginForm.querySelector('#login-password').value;

    if (!email || !password) {
      setError(loginError, 'Please enter your email and password.');
      return;
    }

    if (!authService) {
      setError(loginError, 'Auth service unavailable.');
      return;
    }

    try {
      const user = await authService.login(email, password);
      await showDashboard(user);
    } catch (err) {
      setError(loginError, err?.message ?? 'Login failed. Check your credentials.');
    }
  });

  // ── Register Form ──────────────────────────────────────────────
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setError(registerError, '');

    const email       = registerForm.querySelector('#reg-email').value.trim();
    const displayName = registerForm.querySelector('#reg-name').value.trim();
    const password    = registerForm.querySelector('#reg-password').value;

    if (!email || !displayName || !password) {
      setError(registerError, 'Please fill in all fields.');
      return;
    }
    if (password.length < 6) {
      setError(registerError, 'Password must be at least 6 characters.');
      return;
    }

    if (!authService) {
      setError(registerError, 'Auth service unavailable.');
      return;
    }

    try {
      const user = await authService.register(email, password, displayName);
      if (playerStore) {
        await playerStore.initProfile(user.uid, displayName);
      }
      await showDashboard(user);
    } catch (err) {
      setError(registerError, err?.message ?? 'Registration failed. Try a different email.');
    }
  });

  // ── Guest Button ───────────────────────────────────────────────
  guestBtn.addEventListener('click', () => {
    const guestUser = getOrCreatePlayer(authService);
    showDashboard(guestUser);
  });

  // ── Auth State Observer ────────────────────────────────────────
  if (authService?.onAuthChange) {
    authService.onAuthChange(user => {
      if (user) {
        showDashboard(user);
      } else {
        showAuth();
      }
    });
  }

  // ── Dashboard: Play with Friends ──────────────────────────────
  btnFriends.addEventListener('click', () => {
    friendsOverlay.classList.remove('hidden');
  });

  btnCloseFriends.addEventListener('click', () => {
    friendsOverlay.classList.add('hidden');
  });

  // Create Room code generator
  btnCreateRoom.addEventListener('click', () => {
    const code = 'ARENA-' + Math.floor(1000 + Math.random() * 9000);
    createdRoomCode.textContent = code;
    roomShareBox.classList.remove('hidden');
    const player = getOrCreatePlayer(authService);
    document.dispatchEvent(new CustomEvent('room:created', { detail: { roomId: code, hostUser: player }, bubbles: true }));
  });

  const btnEnterRoomNow = authSection.querySelector('#btn-enter-room-now');
  if (btnEnterRoomNow) {
    btnEnterRoomNow.addEventListener('click', () => {
      const code = createdRoomCode.textContent;
      friendsOverlay.classList.add('hidden');
      document.dispatchEvent(new CustomEvent('room:join', { detail: { roomId: code, isHost: true }, bubbles: true }));
    });
  }

  // Copy Room Link to clipboard
  btnCopyCode.addEventListener('click', async () => {
    const code = createdRoomCode.textContent;
    const roomUrl = `${window.location.origin}${window.location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(roomUrl);
      btnCopyCode.textContent = 'Copied!';
      setTimeout(() => { btnCopyCode.textContent = 'Copy Link'; }, 2000);
    } catch {
      btnCopyCode.textContent = code;
    }
  });

  // Join Room
  btnJoinRoom.addEventListener('click', () => {
    const code = joinRoomCode.value.trim();
    if (!code) {
      joinRoomCode.focus();
      return;
    }
    friendsOverlay.classList.add('hidden');
    document.dispatchEvent(new CustomEvent('room:join', { detail: { roomId: code }, bubbles: true }));
  });

  // Close friends overlay when clicking outside
  friendsOverlay.addEventListener('click', (e) => {
    if (e.target === friendsOverlay) {
      friendsOverlay.classList.add('hidden');
    }
  });

  // ── Dashboard: Solo Arena ──────────────────────────────────────
  btnSolo.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('game:start', { bubbles: true }));
  });

  // ── Dashboard: Leaderboard ─────────────────────────────────────
  btnLeaderboard.addEventListener('click', async () => {
    // Populate with mock / store data
    lbList.innerHTML = '';

    const mockEntries = [
      { rank: 1, name: 'TidalWave',  score: 9850 },
      { rank: 2, name: 'CoralQueen', score: 7420 },
      { rank: 3, name: 'DeepStrike', score: 6600 },
      { rank: 4, name: 'PearlHunter',score: 5100 },
      { rank: 5, name: 'FoamFury',   score: 3900 },
    ];

    // Try loading from playerStore if available
    let entries = mockEntries;
    if (playerStore?.topScores) {
      try {
        const profiles = await playerStore.topScores(5);
        if (profiles?.length) {
          entries = profiles.map((p, i) => ({
            rank: i + 1,
            name: p.displayName ?? p.uid,
            score: p.highScore ?? 0,
          }));
        }
      } catch {
        entries = mockEntries;
      }
    } else if (playerStore?.getLeaderboard) {
      try {
        entries = await playerStore.getLeaderboard();
      } catch {
        entries = mockEntries;
      }
    }

    entries.forEach(entry => {
      const div = document.createElement('div');
      div.className = 'leaderboard-entry';
      div.innerHTML = `
        <span class="leaderboard-rank">${entry.rank}</span>
        <span class="leaderboard-name">${entry.name}</span>
        <span class="leaderboard-score">${entry.score.toLocaleString()}</span>
      `;
      lbList.appendChild(div);
    });

    lbOverlay.classList.remove('hidden');
  });

  btnCloseLb.addEventListener('click', () => {
    lbOverlay.classList.add('hidden');
  });

  // Close overlay when clicking outside the panel
  lbOverlay.addEventListener('click', (e) => {
    if (e.target === lbOverlay) {
      lbOverlay.classList.add('hidden');
    }
  });

  // Close overlay with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!lbOverlay.classList.contains('hidden')) lbOverlay.classList.add('hidden');
      if (!friendsOverlay.classList.contains('hidden')) friendsOverlay.classList.add('hidden');
    }
  });

  // ── Dashboard: Logout ──────────────────────────────────────────
  btnLogout.addEventListener('click', async () => {
    if (authService?.logout) {
      try {
        await authService.logout();
      } catch (err) {
        console.warn('[initAuth] Logout error:', err);
      }
    }
    // Always return to auth screen
    showAuth();
  });
}
