// デリソバ・リバイバル v1.5.0（縦長の画面・昭和の漫画風の絵・音・BGM）

// ---- 画面の大きさ ----
// 横幅は400で固定し、縦は画面の縦横比に合わせて決める（スマホ 375×812 なら 約866）
const W = 400;
let H = 800;

// ---- 道（道の背景の絵 images/bg-road.webp の、茶色い部分の左右の端） ----
const ROAD_LEFT = 54;
const ROAD_RIGHT = 346;
const ROAD_SPEED = 9;               // 1コマ（1/60秒）で道が流れる量

// ---- バイク（images/bike.webp。2人乗り） ----
const ACCELERATION = 0.8;
const FRICTION = 0.88;
const MAX_SPEED = 10;
const BIKE_SIZE = { w: 92.3, h: 140 };
const BIKE_PIVOT_X = 32.1;          // 絵の左端から、車体の左右の中心まで
const TRAY = { dx: 38.9, up: 128.7 }; // 車体の中心の真下から見た、お盆の位置（右へ dx、上へ up）
const BIKE_MIN_X = ROAD_LEFT + 24;  // 車体が道から出ないように（お盆は歩道の上に出てよい）
const BIKE_MAX_X = ROAD_RIGHT - 24;
const BIKE_BOTTOM_MARGIN = 64;      // バイクの下の端（画面の下から）
const BIKE_HIT = { w: 48, h: 98, top: 104 }; // ぶつかる範囲（車体だけ。お盆は入れない）

// ---- せいろ（お盆の上に5まい積む） ----
const SEIRO_COUNT = 5;
const SEIRO_SIZE = { w: 44, h: 17.2 };
const SEIRO_STEP = 11;              // 積み重ねる間隔
const SEIRO_BASE = 9;               // いちばん下のせいろの真ん中の、お盆からの高さ

// ---- 障害物 ----
const OBSTACLE_SPAWN_RATE = 900;    // ms
const OBSTACLE_TYPES = ['car', 'barrier', 'cow'];
const OBSTACLE_SIZE = { car: { w: 72, h: 87 }, barrier: { w: 92, h: 53 }, cow: { w: 90, h: 66 } };

// ---- 画像 ----
const IMAGE_FILES = {
    bike: 'images/bike.webp',
    seiro: 'images/seiro.webp',
    car: 'images/car.webp',
    barrier: 'images/barrier.webp',
    cow: 'images/cow.webp',
    road: 'images/bg-road.webp'
};
const images = {};
for (const [key, src] of Object.entries(IMAGE_FILES)) {
    const img = new Image();
    img.src = src;
    images[key] = img;
}
// 結果の画面の絵は、先に読み込んでおく
const RESULT_ART = { goal: 'images/result-goal.webp', timeup: 'images/result-timeup.webp' };
for (const src of Object.values(RESULT_ART)) new Image().src = src;

function imageReady(key) {
    const img = images[key];
    return img && img.complete && img.naturalWidth > 0;
}

// ---- 状態 ----
const state = {
    distance: 1000,
    time: 60,
    sobaCount: SEIRO_COUNT,
    bikeX: W / 2,
    bikeVelocity: 0,
    lastTime: 0,
    roadOffset: 0,
    sobaPositions: [],               // 各せいろの左右の位置（お盆より少し遅れてついてくる）
    obstacles: [],
    lastSpawnTime: 0,
    isPlaying: false,
    isCrash: false,
    crashAt: 0
};

const keys = { ArrowLeft: false, ArrowRight: false };

// ---- canvas ----
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    H = Math.round(W * rect.height / rect.width);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const scale = rect.width / W * dpr;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// バイクの下の端（車輪のあたり）の高さ
function bikeBottom() {
    return H - BIKE_BOTTOM_MARGIN;
}

// 曲がるときの傾き
function bikeTilt() {
    return state.bikeVelocity * 0.012;
}

// お盆の真ん中の位置（バイクが傾くと、高いところにあるお盆は左右にずれる）
function trayPos() {
    const t = bikeTilt();
    return {
        x: state.bikeX + TRAY.dx * Math.cos(t) + TRAY.up * Math.sin(t),
        y: bikeBottom() - TRAY.up * Math.cos(t) + TRAY.dx * Math.sin(t)
    };
}

function resetSeiroPositions() {
    const x = trayPos().x;
    state.sobaPositions = Array.from({ length: SEIRO_COUNT }, () => x);
}
resetSeiroPositions();

// ---- 操作 ----
window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') keys[e.code] = true;
    if (e.code === 'Space') {
        e.preventDefault();
        Sound.unlock();
        if (!state.isPlaying && !state.isCrash) startGame();
        else if (state.isCrash) recoverSoba();
    }
});
window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') keys[e.code] = false;
});

// 画面上の位置を canvas の中の位置に直す
function clientToCanvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return (clientX - rect.left) * W / rect.width;
}

// 指（マウス）の位置へ向かう
function steerTowards(targetX) {
    if (targetX < state.bikeX - 12) {
        keys.ArrowLeft = true; keys.ArrowRight = false;
    } else if (targetX > state.bikeX + 12) {
        keys.ArrowRight = true; keys.ArrowLeft = false;
    } else {
        keys.ArrowLeft = false; keys.ArrowRight = false;
    }
}

canvas.addEventListener('mousemove', (e) => {
    if (!state.isPlaying || state.isCrash) return;
    steerTowards(clientToCanvasX(e.clientX));
});
canvas.addEventListener('mousedown', () => {
    if (state.isCrash) recoverSoba();
});

function handleTouchSteer(e) {
    if (!state.isPlaying || state.isCrash) return;
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    steerTowards(clientToCanvasX(touch.clientX));
}

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    Sound.unlock();
    if (state.isCrash) { recoverSoba(); return; }
    handleTouchSteer(e);
}, { passive: false });
canvas.addEventListener('touchmove', handleTouchSteer, { passive: false });
canvas.addEventListener('touchend', () => {
    keys.ArrowLeft = false; keys.ArrowRight = false;
}, { passive: false });

// スタート・結果の画面をタップして始める（「やめる」と「おと」は除く）
const messageOverlay = document.getElementById('message-overlay');
function startFromOverlay(e) {
    if (e.target.closest('.quit-link, .sound-btn')) return;
    e.preventDefault();
    Sound.unlock();
    if (!state.isPlaying && !state.isCrash) startGame();
}
messageOverlay.addEventListener('touchstart', startFromOverlay, { passive: false });
messageOverlay.addEventListener('click', startFromOverlay);

// ---- ゲームの流れ ----
function gameLoop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const deltaTime = Math.min(timestamp - state.lastTime, 50);
    state.lastTime = timestamp;

    if (state.isPlaying && !state.isCrash) update(deltaTime, timestamp);
    draw(timestamp);

    requestAnimationFrame(gameLoop);
}

function setHud() {
    document.getElementById('distance').innerText = Math.ceil(state.distance);
    document.getElementById('time').innerText = state.time;
    document.getElementById('soba-count').innerText = state.sobaCount;
}

function startGame() {
    state.isPlaying = true;
    state.isCrash = false;
    state.distance = 1000;
    state.time = 60;
    state.sobaCount = SEIRO_COUNT;
    state.bikeX = W / 2;
    state.bikeVelocity = 0;
    resetSeiroPositions();
    state.obstacles = [];
    state.lastSpawnTime = performance.now();
    setHud();
    messageOverlay.classList.add('hidden');
    Sound.se('start');
    Sound.startBgm();

    if (window.gameTimer) clearInterval(window.gameTimer);
    window.gameTimer = setInterval(() => {
        if (state.isPlaying && !state.isCrash) {
            state.time--;
            setHud();
            if (state.time <= 0) gameOver(false);
            else if (state.time <= 10) Sound.se('tick'); // のこり10びょうから、毎秒あせらせる
        }
    }, 1000);
}

function gameOver(win) {
    state.isPlaying = false;
    state.isCrash = false;
    keys.ArrowLeft = false; keys.ArrowRight = false;
    clearInterval(window.gameTimer);
    Sound.stopBgm(0.3);
    Sound.se(win ? 'goal' : 'timeup');

    const title = document.getElementById('message-title');
    const sub = document.getElementById('message-subtitle');
    document.getElementById('message-start').innerText = 'タップで もういちど';
    document.getElementById('message-art').src = win ? RESULT_ART.goal : RESULT_ART.timeup;
    messageOverlay.dataset.mode = win ? 'goal' : 'timeup';
    messageOverlay.classList.remove('hidden');

    if (win) {
        title.innerText = 'ゴール！';
        sub.innerText = `せいろが とどいたよ（のこり ${state.time}びょう）`;
    } else {
        title.innerText = 'じかんぎれ';
        sub.innerText = `あと ${Math.ceil(state.distance)}m だった`;
    }
}

// ぶつかると、せいろが落ちて止まる。連打で5まい積みなおすと走り出す
function crash(timestamp) {
    state.isCrash = true;
    state.crashAt = timestamp;
    state.sobaCount = 0;
    state.bikeVelocity = 0;
    keys.ArrowLeft = false; keys.ArrowRight = false;
    setHud();
    Sound.se('crash');
    Sound.setBgmQuiet(true);
}

function recoverSoba() {
    if (!state.isCrash) return;
    state.sobaCount = Math.min(state.sobaCount + 1, SEIRO_COUNT);
    state.sobaPositions[state.sobaCount - 1] = trayPos().x;
    setHud();
    if (state.sobaCount < SEIRO_COUNT) Sound.se('stack');

    if (state.sobaCount === SEIRO_COUNT) {
        Sound.se('ready');
        Sound.setBgmQuiet(false);
        state.isCrash = false;
        // すぐまたぶつからないよう、バイクの近くの障害物を消す
        state.obstacles = state.obstacles.filter(o => o.y < bikeBottom() - 260);
    }
}

function update(deltaTime, timestamp) {
    const f = deltaTime / (1000 / 60); // 1コマを1とした進み具合

    // 距離：1秒に20m進む（50秒でゴール）
    state.distance -= 20 * deltaTime / 1000;
    if (state.distance <= 0) {
        state.distance = 0;
        setHud();
        gameOver(true);
        return;
    }
    document.getElementById('distance').innerText = Math.ceil(state.distance);

    state.roadOffset += ROAD_SPEED * f;

    // バイクの左右の動き
    if (keys.ArrowLeft) state.bikeVelocity -= ACCELERATION * f;
    if (keys.ArrowRight) state.bikeVelocity += ACCELERATION * f;
    state.bikeVelocity *= Math.pow(FRICTION, f);
    state.bikeVelocity = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, state.bikeVelocity));
    state.bikeX += state.bikeVelocity * f;
    if (state.bikeX < BIKE_MIN_X) { state.bikeX = BIKE_MIN_X; state.bikeVelocity = 0; }
    if (state.bikeX > BIKE_MAX_X) { state.bikeX = BIKE_MAX_X; state.bikeVelocity = 0; }

    // せいろは少し遅れてついてくる（上のものほど遅れる）
    let targetX = trayPos().x;
    for (let i = 0; i < SEIRO_COUNT; i++) {
        const lerp = Math.min(1, (0.25 - i * 0.035) * f);
        state.sobaPositions[i] += (targetX - state.sobaPositions[i]) * lerp;
        targetX = state.sobaPositions[i];
    }

    if (timestamp - state.lastSpawnTime > OBSTACLE_SPAWN_RATE) {
        spawnObstacle();
        state.lastSpawnTime = timestamp;
    }

    const bottom = bikeBottom();
    const bikeHitbox = { x: state.bikeX - BIKE_HIT.w / 2, y: bottom - BIKE_HIT.top, w: BIKE_HIT.w, h: BIKE_HIT.h };
    for (let i = state.obstacles.length - 1; i >= 0; i--) {
        const obs = state.obstacles[i];
        obs.y += (ROAD_SPEED + obs.speed) * f;
        if (obs.y - 60 > H) { state.obstacles.splice(i, 1); continue; }

        const s = OBSTACLE_SIZE[obs.type];
        const obsHitbox = { x: obs.x - s.w / 2 + 6, y: obs.y - s.h / 2 + 6, w: s.w - 12, h: s.h - 12 };
        if (checkCollision(bikeHitbox, obsHitbox)) {
            crash(timestamp);
            return;
        }
    }
}

function spawnObstacle() {
    const type = OBSTACLE_TYPES[Math.floor(Math.random() * OBSTACLE_TYPES.length)];
    const s = OBSTACLE_SIZE[type];
    const x = ROAD_LEFT + s.w / 2 + 4 + Math.random() * (ROAD_RIGHT - ROAD_LEFT - s.w - 8);
    // 車は少し向かってくる、牛と柵は道に止まっている
    const speed = type === 'car' ? 2.5 : 0;
    state.obstacles.push({ type, x, y: -60, speed });
}

function checkCollision(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---- 描く ----
function draw(timestamp) {
    ctx.clearRect(0, 0, W, H);
    drawRoad();
    drawObstacles();

    if (!state.isCrash || Math.floor(timestamp / 200) % 2 === 0) {
        drawBike();
    }
    drawSeiroStack();

    if (state.isCrash) {
        drawFallenSeiro(timestamp);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#2a1408';
        ctx.fillStyle = '#fff3cf';
        ctx.font = '900 34px "Hiragino Kaku Gothic ProN", "Hiragino Sans", sans-serif';
        ctx.lineWidth = 8;
        ctx.strokeText('ぶつかった！', W / 2, H * 0.34);
        ctx.fillText('ぶつかった！', W / 2, H * 0.34);
        const msg = `れんだで つみなおそう  ${state.sobaCount} / ${SEIRO_COUNT}`;
        ctx.font = '900 21px "Hiragino Kaku Gothic ProN", "Hiragino Sans", sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeText(msg, W / 2, H * 0.34 + 44);
        ctx.fillText(msg, W / 2, H * 0.34 + 44);
    }
}

// 道：背景の絵を下へ流し、車線の点線は上に描く
function drawRoad() {
    if (imageReady('road')) {
        const img = images.road;
        const th = W * img.naturalHeight / img.naturalWidth;   // 400幅にしたときの高さ
        const off = state.roadOffset % th;
        for (let y = off - th; y < H; y += th) {
            ctx.drawImage(img, 0, y, W, th + 1);                // +1：つなぎ目にすき間が出ないように
        }
    } else {
        ctx.fillStyle = '#866d5f';
        ctx.fillRect(0, 0, W, H);
    }

    // 車線の点線
    ctx.fillStyle = '#f3e3bf';
    const laneW = (ROAD_RIGHT - ROAD_LEFT) / 3;
    const dashOff = state.roadOffset % 100;
    for (let lane = 1; lane < 3; lane++) {
        const x = ROAD_LEFT + laneW * lane - 3;
        for (let y = -100 + dashOff; y < H; y += 100) {
            ctx.fillRect(x, y, 6, 44);
        }
    }
}

function drawObstacles() {
    for (const obs of state.obstacles) {
        if (!imageReady(obs.type)) continue;
        const s = OBSTACLE_SIZE[obs.type];
        ctx.drawImage(images[obs.type], obs.x - s.w / 2, obs.y - s.h / 2, s.w, s.h);
    }
}

// バイク（うしろから見た、2人乗り）。車体の下の端を中心に、曲がるとき少し傾ける
function drawBike() {
    if (!imageReady('bike')) return;
    ctx.save();
    ctx.translate(state.bikeX, bikeBottom());
    ctx.rotate(bikeTilt());
    ctx.drawImage(images.bike, -BIKE_PIVOT_X, -BIKE_SIZE.h, BIKE_SIZE.w, BIKE_SIZE.h);
    ctx.restore();
}

// せいろ1まい。rot は傾き（ぶつかって落ちるときに使う）
function drawSeiro(x, y, rot = 0) {
    if (!imageReady('seiro')) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(images.seiro, -SEIRO_SIZE.w / 2, -SEIRO_SIZE.h / 2, SEIRO_SIZE.w, SEIRO_SIZE.h);
    ctx.restore();
}

// お盆の上に積んだせいろ（下のものから順に描く）
function drawSeiroStack() {
    const tray = trayPos();
    for (let i = 0; i < state.sobaCount; i++) {
        drawSeiro(state.sobaPositions[i], tray.y - SEIRO_BASE - i * SEIRO_STEP);
    }
}

// ぶつかったときに落ちて飛んだせいろ
function drawFallenSeiro(timestamp) {
    const t = Math.min((timestamp - state.crashAt) / 450, 1);
    const tray = trayPos();
    for (let i = state.sobaCount; i < SEIRO_COUNT; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        const x = tray.x + dir * (26 + i * 15) * t;
        const y = tray.y - SEIRO_BASE - i * SEIRO_STEP + (110 + i * 22) * t;
        drawSeiro(x, y, dir * t * (2.2 + i * 0.7));
    }
}

// ---- おと あり／なし のボタン ----
const SPEAKER_ON_SVG = '<svg class="ico speaker" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="M3 9h4l5-4v14l-5-4H3z"/><path class="line" d="M15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12"/></svg>';
const SPEAKER_OFF_SVG = '<svg class="ico speaker" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="M3 9h4l5-4v14l-5-4H3z"/><path class="line" d="M16 9l6 6M22 9l-6 6"/></svg>';
function updateSoundButtons() {
    const on = !Sound.isMuted();
    for (const id of ['soundBtn', 'soundBtn2']) {
        const b = document.getElementById(id);
        b.innerHTML = on ? SPEAKER_ON_SVG : SPEAKER_OFF_SVG;
        b.setAttribute('aria-label', on ? 'おと あり' : 'おと なし');
    }
}
for (const id of ['soundBtn', 'soundBtn2']) {
    document.getElementById(id).addEventListener('click', (e) => {
        e.stopPropagation();
        Sound.setMuted(!Sound.isMuted());
        if (!Sound.isMuted()) { Sound.unlock(); Sound.se('start'); }
        updateSoundButtons();
    });
}
updateSoundButtons();

// 画面を離れたら音を止め、戻ったら続ける
document.addEventListener('visibilitychange', () => {
    if (document.hidden) Sound.pause(); else Sound.resume();
});

draw(0);
requestAnimationFrame(gameLoop);
