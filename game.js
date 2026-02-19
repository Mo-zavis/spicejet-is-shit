// ============================================
// CATCH THE FLIGHT - Game Logic
// ============================================

const GAME_DURATION = 60;
const SPICEJET_CHANCE = 0.70;
const INITIAL_SPAWN_INTERVAL = 1500;
const MIN_SPAWN_INTERVAL = 600;
const INITIAL_FLY_DURATION = 5;
const MIN_FLY_DURATION = 2.5;
const POPUP_DURATION = 2000;
const SCORE_PER_CATCH = 10;

// ============================================
// 8-BIT SOUND EFFECTS (Web Audio API)
// ============================================

let audioCtx = null;

function getAudioCtx() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
}

function playTone(freq, duration, type = 'square', volume = 0.15) {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = volume;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
}

const sfx = {
    // Happy catch sound - quick ascending arpeggio
    catch() {
        playTone(523, 0.08, 'square', 0.12);   // C5
        setTimeout(() => playTone(659, 0.08, 'square', 0.12), 60);  // E5
        setTimeout(() => playTone(784, 0.15, 'square', 0.12), 120); // G5
    },

    // Delay/fail sound - descending sad trombone
    delay() {
        playTone(392, 0.15, 'square', 0.12);   // G4
        setTimeout(() => playTone(370, 0.15, 'square', 0.12), 150); // F#4
        setTimeout(() => playTone(330, 0.15, 'square', 0.12), 300); // E4
        setTimeout(() => playTone(262, 0.4, 'sawtooth', 0.1), 450); // C4 (long sad note)
    },

    // Timer tick (last 10 seconds) - urgent beep
    tick() {
        playTone(880, 0.05, 'square', 0.08);
    },

    // Game start - cheerful jingle
    start() {
        playTone(523, 0.1, 'square', 0.1);    // C5
        setTimeout(() => playTone(659, 0.1, 'square', 0.1), 100);  // E5
        setTimeout(() => playTone(784, 0.1, 'square', 0.1), 200);  // G5
        setTimeout(() => playTone(1047, 0.2, 'square', 0.1), 300); // C6
    },

    // Game over - dramatic descending
    gameOver() {
        playTone(784, 0.2, 'square', 0.12);   // G5
        setTimeout(() => playTone(622, 0.2, 'square', 0.12), 200); // Eb5
        setTimeout(() => playTone(523, 0.2, 'square', 0.12), 400); // C5
        setTimeout(() => playTone(392, 0.5, 'sawtooth', 0.1), 600); // G4
    },

    // Button click
    click() {
        playTone(660, 0.06, 'square', 0.1);
    },
};

// Game state
const state = {
    score: 0,
    delays: 0,
    timeLeft: GAME_DURATION,
    isRunning: false,
    spawnTimer: null,
    countdownTimer: null,
    popupTimeout: null,
    delayStreak: 0,
};

// DOM elements
const startScreen = document.getElementById('start-screen');
const gameScreen = document.getElementById('game-screen');
const gameoverScreen = document.getElementById('gameover-screen');
const delayPopup = document.getElementById('delay-popup');
const catchPopup = document.getElementById('catch-popup');
const gameArea = document.getElementById('game-area');
const timerEl = document.getElementById('timer');
const scoreEl = document.getElementById('score');
const delaysEl = document.getElementById('delays');
const delayExcuseEl = document.getElementById('delay-excuse');
const finalScoreEl = document.getElementById('final-score');
const finalDelaysEl = document.getElementById('final-delays');
const roastMessageEl = document.getElementById('roast-message');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');

// Delay excuses
const excuses = [
    "Pilot is stuck in traffic... on the runway",
    "The plane is having an existential crisis",
    "SpiceJet is recalculating... your life choices",
    "Technical issue: someone forgot to charge the plane",
    "Crew is still arguing about who gets the window seat",
    "Your flight is delayed because... it's SpiceJet. That's it.",
    "The plane called in sick today",
    "Delay reason: vibes were off",
    "Captain went for chai, be right back (maybe)",
    "Your flight has been rescheduled to... lol who knows",
    "The wings need a software update",
    "Boarding will begin shortly (Indian Standard Time)",
    "We apologize. Actually no, we don't. It's SpiceJet.",
    "Flight delayed due to the pilot googling 'how to fly'",
    "SpiceJet tip: just take the train",
    "Your patience is important to us. Your time is not.",
    "Error 404: Your flight was not found",
    "The plane is still loading... buffering...",
    "Delay reason: Mercury is in retrograde",
    "Our pilots are on a lunch break. Since yesterday.",
    "SpiceJet: Redefining 'fashionably late' since forever",
    "The runway is busy. With what? Don't ask.",
];

// Roast messages based on performance
const roasts = [
    { minDelays: 0, maxDelays: 3, msg: "You barely clicked any SpiceJet flights. Smart move, honestly." },
    { minDelays: 4, maxDelays: 7, msg: "A few delays? That's a light day for SpiceJet." },
    { minDelays: 8, maxDelays: 12, msg: "You just experienced a typical Tuesday at SpiceJet." },
    { minDelays: 13, maxDelays: 20, msg: "SpiceJet should hire you - you're used to the pain." },
    { minDelays: 21, maxDelays: 999, msg: "Congratulations! You've been delayed more than an actual SpiceJet passenger. Impressive." },
];

// All 6 airlines with their asset paths (right-facing for LTR, left-facing for RTL)
const airlines = [
    { name: 'SPICEJET',          imgRight: 'assets/spicejet.png',          imgLeft: 'assets/spicejet-left.png',          isSpiceJet: true },
    { name: 'INDIGO',            imgRight: 'assets/indigo.png',            imgLeft: 'assets/indigo-left.png',            isSpiceJet: false },
    { name: 'AIR INDIA',         imgRight: 'assets/airindia.png',          imgLeft: 'assets/airindia-left.png',          isSpiceJet: false },
    { name: 'VISTARA',           imgRight: 'assets/vistara.png',           imgLeft: 'assets/vistara-left.png',           isSpiceJet: false },
    { name: 'AKASA AIR',         imgRight: 'assets/akasa.png',             imgLeft: 'assets/akasa-left.png',             isSpiceJet: false },
    { name: 'AIR INDIA EXPRESS',  imgRight: 'assets/airindiaexpress.png',  imgLeft: 'assets/airindiaexpress-left.png',   isSpiceJet: false },
];

const otherAirlines = airlines.filter(a => !a.isSpiceJet);
const spiceJetAirline = airlines.find(a => a.isSpiceJet);

// ============================================
// GAME FUNCTIONS
// ============================================

function showScreen(screen) {
    [startScreen, gameScreen, gameoverScreen].forEach(s => s.classList.remove('active'));
    screen.classList.add('active');
}

function startGame() {
    // Reset state
    state.score = 0;
    state.delays = 0;
    state.timeLeft = GAME_DURATION;
    state.isRunning = true;
    state.delayStreak = 0;

    // Update HUD
    timerEl.textContent = state.timeLeft;
    scoreEl.textContent = '0';
    delaysEl.textContent = '0';

    // Clear any leftover planes
    gameArea.innerHTML = '';

    // Show game screen
    showScreen(gameScreen);
    sfx.start();

    // Start countdown
    state.countdownTimer = setInterval(() => {
        state.timeLeft--;
        timerEl.textContent = state.timeLeft;

        if (state.timeLeft <= 10) {
            timerEl.style.color = '#FF4444';
            sfx.tick();
        } else {
            timerEl.style.color = '#FFF';
        }

        if (state.timeLeft <= 0) {
            endGame();
        }
    }, 1000);

    // Start spawning
    scheduleNextSpawn();
}

function endGame() {
    state.isRunning = false;

    // Clear timers
    clearInterval(state.countdownTimer);
    clearTimeout(state.spawnTimer);
    clearTimeout(state.popupTimeout);

    // Hide popup if showing
    delayPopup.classList.add('hidden');

    // Clear planes
    gameArea.innerHTML = '';

    // Set final stats
    finalScoreEl.textContent = state.score;
    finalDelaysEl.textContent = state.delays;

    // Pick roast message
    const roast = roasts.find(r => state.delays >= r.minDelays && state.delays <= r.maxDelays);
    roastMessageEl.textContent = roast ? roast.msg : "How did you even get here?";

    // Show game over
    showScreen(gameoverScreen);
    sfx.gameOver();
}

function getSpawnInterval() {
    const elapsed = GAME_DURATION - state.timeLeft;
    const progress = elapsed / GAME_DURATION;
    return INITIAL_SPAWN_INTERVAL - (INITIAL_SPAWN_INTERVAL - MIN_SPAWN_INTERVAL) * progress;
}

function getFlyDuration() {
    const elapsed = GAME_DURATION - state.timeLeft;
    const progress = elapsed / GAME_DURATION;
    return INITIAL_FLY_DURATION - (INITIAL_FLY_DURATION - MIN_FLY_DURATION) * progress;
}

function scheduleNextSpawn() {
    if (!state.isRunning) return;

    const interval = getSpawnInterval();
    state.spawnTimer = setTimeout(() => {
        if (state.isRunning) {
            spawnFlight();
            scheduleNextSpawn();
        }
    }, interval);
}

function spawnFlight() {
    if (!state.isRunning) return;

    const isSpiceJet = Math.random() < SPICEJET_CHANCE;
    const airlineData = isSpiceJet
        ? spiceJetAirline
        : otherAirlines[Math.floor(Math.random() * otherAirlines.length)];

    // Random direction: RTL (right-to-left) or LTR (left-to-right)
    const direction = Math.random() < 0.5 ? 'rtl' : 'ltr';

    // Create plane element
    const plane = document.createElement('div');
    plane.className = `plane ${isSpiceJet ? 'spicejet' : 'other'} ${direction}`;
    plane.dataset.airline = airlineData.name;
    plane.dataset.isSpicejet = isSpiceJet;

    // Image-based plane with label (pick correct direction image)
    const img = document.createElement('img');
    img.className = 'plane-img';
    img.src = direction === 'ltr' ? airlineData.imgRight : airlineData.imgLeft;
    img.alt = airlineData.name;
    img.draggable = false;

    const label = document.createElement('span');
    label.className = 'plane-label';
    label.textContent = airlineData.name;

    plane.appendChild(img);
    plane.appendChild(label);

    // Position: random Y within safe area
    const groundHeight = window.innerWidth <= 374 ? 40 : window.innerWidth <= 480 ? 50 : 70;
    const hudHeight = 50;
    const planeHeight = isSpiceJet ? 100 : 80;
    const maxY = window.innerHeight - groundHeight - planeHeight - 20;
    const minY = hudHeight + 20;
    const randomY = minY + Math.random() * (maxY - minY);

    plane.style.top = `${randomY}px`;

    // Set fly animation: direction + bobbing
    const flyDuration = getFlyDuration();
    const flyAnim = direction === 'rtl' ? 'flyRTL' : 'flyLTR';
    plane.style.animation = `${flyAnim} ${flyDuration}s linear forwards, bob 0.6s ease-in-out infinite alternate`;

    // Click handler
    plane.addEventListener('click', (e) => {
        e.stopPropagation();
        handleFlightClick(plane, isSpiceJet, airlineData.name);
    });

    // Touch handler for mobile
    plane.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleFlightClick(plane, isSpiceJet, airlineData.name);
    }, { passive: false });

    gameArea.appendChild(plane);

    // Remove when animation ends (flew off screen)
    plane.addEventListener('animationend', (e) => {
        if (e.animationName === 'flyRTL' || e.animationName === 'flyLTR') {
            plane.remove();
        }
    });
}

function handleFlightClick(plane, isSpiceJet, airline) {
    if (!state.isRunning) return;

    // Remove the plane
    const rect = plane.getBoundingClientRect();
    plane.remove();

    if (isSpiceJet) {
        // DELAYED!
        state.delays++;
        state.delayStreak++;
        delaysEl.textContent = state.delays;

        // Sound + Show delay popup
        sfx.delay();
        const excuse = excuses[Math.floor(Math.random() * excuses.length)];
        showDelayPopup(excuse);

        // Screen shake
        document.body.classList.add('shake');
        setTimeout(() => document.body.classList.remove('shake'), 400);
    } else {
        // Caught!
        sfx.catch();
        state.score += SCORE_PER_CATCH;
        state.delayStreak = 0;
        scoreEl.textContent = state.score;

        // Show +10 flash
        showCatchFlash(rect);

        // Poof effect
        createPoof(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
}

function showDelayPopup(excuse) {
    delayExcuseEl.textContent = excuse;
    delayPopup.classList.remove('hidden');

    // Auto dismiss
    clearTimeout(state.popupTimeout);
    state.popupTimeout = setTimeout(() => {
        delayPopup.classList.add('hidden');
    }, POPUP_DURATION);
}

function showCatchFlash(rect) {
    catchPopup.classList.remove('hidden');
    catchPopup.style.top = `${rect.top}px`;
    catchPopup.style.left = `${rect.left + rect.width / 2}px`;
    catchPopup.style.transform = 'translate(-50%, -50%)';

    // Re-trigger animation
    const span = catchPopup.querySelector('span');
    span.style.animation = 'none';
    // Force reflow
    void span.offsetHeight;
    span.style.animation = '';

    setTimeout(() => {
        catchPopup.classList.add('hidden');
    }, 800);
}

function createPoof(x, y) {
    const poof = document.createElement('div');
    poof.className = 'poof';
    poof.style.left = `${x}px`;
    poof.style.top = `${y}px`;

    const colors = ['#FFD700', '#FF6B00', '#5EBD3E', '#FF4444', '#FFF'];

    for (let i = 0; i < 8; i++) {
        const particle = document.createElement('div');
        particle.className = 'poof-particle';
        const angle = (i / 8) * Math.PI * 2;
        const distance = 20 + Math.random() * 30;
        particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
        particle.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        poof.appendChild(particle);
    }

    document.body.appendChild(poof);
    setTimeout(() => poof.remove(), 500);
}

// Allow clicking through popup to dismiss early
delayPopup.addEventListener('click', () => {
    delayPopup.classList.add('hidden');
    clearTimeout(state.popupTimeout);
});

// ============================================
// EVENT LISTENERS
// ============================================

startBtn.addEventListener('click', () => { sfx.click(); startGame(); });
restartBtn.addEventListener('click', () => { sfx.click(); startGame(); });

// Preload all airline images (both directions) to avoid flicker
airlines.forEach(a => {
    const imgR = new Image();
    imgR.src = a.imgRight;
    const imgL = new Image();
    imgL.src = a.imgLeft;
});

// Prevent double-tap zoom on mobile
document.addEventListener('dblclick', (e) => {
    e.preventDefault();
}, { passive: false });
