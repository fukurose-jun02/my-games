// デリソバ・リバイバル v1.4.0（縦長の画面・画像・音・BGM）

// ---- 画面の大きさ ----
// 横幅は400で固定し、縦は画面の縦横比に合わせて決める（スマホ 375×812 なら 約866）
const W = 400;
let H = 800;

// ---- 走り・操作 ----
const ACCELERATION = 0.8;
const FRICTION = 0.88;
const MAX_SPEED = 10;
const ROAD_LEFT = 50;               // 道の左端
const ROAD_RIGHT = W - 50;          // 道の右端
const BIKE_MIN_X = ROAD_LEFT + 28;
const BIKE_MAX_X = ROAD_RIGHT - 28;
const ROAD_SPEED = 9;               // 1コマ（1/60秒）で道が流れる量
const BIKE_FROM_BOTTOM = 130;       // バイクの位置（画面の下から）

// ---- 障害物 ----
const OBSTACLE_SPAWN_RATE = 900;    // ms
const OBSTACLE_TYPES = ['car', 'barrier', 'cow'];
const OBSTACLE_SIZE = { car: { w: 58, h: 72 }, barrier: { w: 84, h: 51 }, cow: { w: 80, h: 56 } };

// ---- バイクとおそばの大きさ ----
const BIKE_SIZE = { w: 58, h: 96 };
const SOBA_SIZE = { w: 42, h: 34 };
const SOBA_BASE = 62;   // いちばん下のおそばの位置（バイクの真ん中から上へ）
const SOBA_STEP = 22;   // おそばを重ねる間隔

// ---- 画像（届いたらここに足す。足していないものは図形で描く） ----
const IMAGE_FILES = {
    bike: 'images/bike.webp',
    soba: 'images/soba.webp',
    car: 'images/car.webp',
    barrier: 'images/barrier.webp',
    cow: 'images/cow.webp'
};
const images = {};
for (const [key, src] of Object.entries(IMAGE_FILES)) {
    const img = new Image();
    img.src = src;
    images[key] = img;
}
function imageReady(key) {
    const img = images[key];
    return img && img.complete && img.naturalWidth > 0;
}

// ---- 状態 ----
const state = {
    distance: 1000,
    time: 60,
    sobaCount: 5,
    bikeX: W / 2,
    bikeVelocity: 0,
    lastTime: 0,
    roadOffset: 0,
    sobaPositions: [W / 2, W / 2, W / 2, W / 2, W / 2],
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

function bikeY() {
    return H - BIKE_FROM_BOTTOM;
}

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

// スタート・結果の画面をタップして始める（「やめる」は除く）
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
    state.sobaCount = 5;
    state.bikeX = W / 2;
    state.bikeVelocity = 0;
    state.sobaPositions = [W / 2, W / 2, W / 2, W / 2, W / 2];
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
    document.getElementById('message-howto').style.display = 'none';
    document.getElementById('message-start').innerText = 'タップで もういちど';
    messageOverlay.classList.remove('hidden');

    if (win) {
        title.innerText = 'ゴール！';
        title.style.color = '#7dff6b';
        sub.innerText = `おそばが とどいたよ（のこり ${state.time}びょう）`;
    } else {
        title.innerText = 'じかんぎれ';
        title.style.color = '#ff6b6b';
        sub.innerText = `あと ${Math.ceil(state.distance)}m だった`;
    }
}

// ぶつかると、おそばが落ちて止まる。連打で5こ積みなおすと走り出す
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
    state.sobaCount = Math.min(state.sobaCount + 1, 5);
    state.sobaPositions[state.sobaCount - 1] = state.bikeX;
    setHud();
    if (state.sobaCount < 5) Sound.se('stack');

    if (state.sobaCount === 5) {
        Sound.se('ready');
        Sound.setBgmQuiet(false);
        state.isCrash = false;
        // すぐまたぶつからないよう、バイクの近くの障害物を消す
        state.obstacles = state.obstacles.filter(o => o.y < bikeY() - 260);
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

    state.roadOffset = (state.roadOffset + ROAD_SPEED * f) % 100;

    // バイクの左右の動き
    if (keys.ArrowLeft) state.bikeVelocity -= ACCELERATION * f;
    if (keys.ArrowRight) state.bikeVelocity += ACCELERATION * f;
    state.bikeVelocity *= Math.pow(FRICTION, f);
    state.bikeVelocity = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, state.bikeVelocity));
    state.bikeX += state.bikeVelocity * f;
    if (state.bikeX < BIKE_MIN_X) { state.bikeX = BIKE_MIN_X; state.bikeVelocity = 0; }
    if (state.bikeX > BIKE_MAX_X) { state.bikeX = BIKE_MAX_X; state.bikeVelocity = 0; }

    // おそばは少し遅れてついてくる（上のものほど遅れる）
    let targetX = state.bikeX;
    for (let i = 0; i < 5; i++) {
        const lerp = Math.min(1, (0.25 - i * 0.035) * f);
        state.sobaPositions[i] += (targetX - state.sobaPositions[i]) * lerp;
        targetX = state.sobaPositions[i];
    }

    if (timestamp - state.lastSpawnTime > OBSTACLE_SPAWN_RATE) {
        spawnObstacle();
        state.lastSpawnTime = timestamp;
    }

    const by = bikeY();
    const bikeHitbox = { x: state.bikeX - 20, y: by - 40, w: 40, h: 82 };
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

    const by = bikeY();
    if (!state.isCrash || Math.floor(timestamp / 200) % 2 === 0) {
        drawBike(state.bikeX, by);
    }
    drawSobaStack(by);

    if (state.isCrash) {
        drawFallenSoba(by, timestamp);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 30px "Hiragino Maru Gothic ProN", sans-serif';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 6;
        ctx.fillText('ぶつかった！', W / 2, H * 0.36);
        ctx.font = 'bold 22px "Hiragino Maru Gothic ProN", sans-serif';
        ctx.fillText(`れんだで つみなおそう  ${state.sobaCount} / 5`, W / 2, H * 0.36 + 40);
        ctx.shadowBlur = 0;
    }
}

function drawRoad() {
    // 歩道（左右）
    ctx.fillStyle = '#8fa37a';
    ctx.fillRect(0, 0, W, H);
    // 歩道の継ぎ目（流れているのが分かるように）
    ctx.fillStyle = '#7f9469';
    for (let y = -100 + state.roadOffset; y < H; y += 50) {
        ctx.fillRect(0, y, ROAD_LEFT - 8, 4);
        ctx.fillRect(ROAD_RIGHT + 8, y, ROAD_LEFT - 8, 4);
    }

    // 道
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(ROAD_LEFT - 8, 0, ROAD_RIGHT - ROAD_LEFT + 16, H);

    // 道の端の白線
    ctx.fillStyle = '#fff';
    ctx.fillRect(ROAD_LEFT - 2, 0, 6, H);
    ctx.fillRect(ROAD_RIGHT - 4, 0, 6, H);

    // 車線の点線
    const laneW = (ROAD_RIGHT - ROAD_LEFT) / 3;
    for (let lane = 1; lane < 3; lane++) {
        const x = ROAD_LEFT + laneW * lane - 3;
        for (let y = -100 + state.roadOffset; y < H; y += 100) {
            ctx.fillRect(x, y, 6, 44);
        }
    }
}

function drawObstacles() {
    for (const obs of state.obstacles) {
        const s = OBSTACLE_SIZE[obs.type];
        if (imageReady(obs.type)) {
            ctx.drawImage(images[obs.type], obs.x - s.w / 2, obs.y - s.h / 2, s.w, s.h);
        } else if (obs.type === 'car') {
            drawCarShape(obs.x, obs.y, s);
        } else if (obs.type === 'barrier') {
            drawBarrierShape(obs.x, obs.y, s);
        } else {
            drawCowShape(obs.x, obs.y, s);
        }
    }
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

// 車（上から見た形。こちらへ向かってくる）
function drawCarShape(x, y, s) {
    ctx.fillStyle = '#d93b3b';
    roundRect(x - s.w / 2, y - s.h / 2, s.w, s.h, 14);
    ctx.fillStyle = '#9fd3f0';
    roundRect(x - s.w / 2 + 7, y + s.h / 2 - 32, s.w - 14, 18, 5); // 前の窓（下向き）
    roundRect(x - s.w / 2 + 8, y - s.h / 2 + 10, s.w - 16, 12, 4); // 後ろの窓
    ctx.fillStyle = '#ffe9a6';
    roundRect(x - s.w / 2 + 5, y + s.h / 2 - 8, 10, 5, 2);
    roundRect(x + s.w / 2 - 15, y + s.h / 2 - 8, 10, 5, 2);
}

// 工事の柵
function drawBarrierShape(x, y, s) {
    ctx.fillStyle = '#777';
    ctx.fillRect(x - s.w / 2 + 6, y - 4, 5, s.h / 2 + 4);
    ctx.fillRect(x + s.w / 2 - 11, y - 4, 5, s.h / 2 + 4);
    const bx = x - s.w / 2, bw = s.w, bh = 18, top = y - s.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, top, bw, bh);
    ctx.clip();
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(bx, top, bw, bh);
    ctx.fillStyle = '#222';
    for (let i = -bh; i < bw; i += 16) {
        ctx.beginPath();
        ctx.moveTo(bx + i, top + bh);
        ctx.lineTo(bx + i + 8, top + bh);
        ctx.lineTo(bx + i + 8 + bh, top);
        ctx.lineTo(bx + i + bh, top);
        ctx.fill();
    }
    ctx.restore();
}

// 牛（上から見た形）
function drawCowShape(x, y, s) {
    ctx.fillStyle = '#fafafa';
    ctx.beginPath();
    ctx.ellipse(x - 6, y, s.w / 2 - 8, s.h / 2 - 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath(); ctx.ellipse(x - 14, y - 6, 9, 7, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 2, y + 9, 7, 5, -0.3, 0, Math.PI * 2); ctx.fill();
    // 頭
    ctx.fillStyle = '#fafafa';
    ctx.beginPath(); ctx.ellipse(x + s.w / 2 - 10, y, 12, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2a7a7';
    ctx.beginPath(); ctx.ellipse(x + s.w / 2 - 3, y, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a36b';
    ctx.fillRect(x + s.w / 2 - 16, y - 14, 4, 6);
    ctx.fillRect(x + s.w / 2 - 16, y + 8, 4, 6);
}

// バイク（後ろから見た形）
function drawBike(x, y) {
    if (imageReady('bike')) {
        const tilt = state.bikeVelocity * 0.012; // 曲がるときに少しだけ傾ける
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.drawImage(images.bike, -BIKE_SIZE.w / 2, -BIKE_SIZE.h / 2, BIKE_SIZE.w, BIKE_SIZE.h);
        ctx.restore();
        return;
    }
    const tilt = state.bikeVelocity * 0.02; // 曲がるときに少しだけ傾ける
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // 後ろのタイヤ
    ctx.fillStyle = '#222';
    roundRect(-7, 18, 14, 26, 6);
    // 車体
    ctx.fillStyle = '#f2c230';
    roundRect(-16, -4, 32, 30, 10);
    // 人（背中とヘルメット）
    ctx.fillStyle = '#3a6fd8';
    roundRect(-14, -24, 28, 26, 10);
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(0, -30, 11, 0, Math.PI * 2); ctx.fill();
    // ハンドル
    ctx.fillStyle = '#444';
    ctx.fillRect(-22, -10, 44, 4);
    // 後ろの赤いランプ
    ctx.fillStyle = '#e33';
    roundRect(-5, 22, 10, 5, 2);
    ctx.restore();
}

// おそば1こ（横から見たどんぶり）
function drawSoba(x, y) {
    if (imageReady('soba')) {
        ctx.drawImage(images.soba, x - SOBA_SIZE.w / 2, y - SOBA_SIZE.h / 2, SOBA_SIZE.w, SOBA_SIZE.h);
        return;
    }
    ctx.fillStyle = '#b5652c';
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 6);
    ctx.lineTo(x + 20, y - 6);
    ctx.quadraticCurveTo(x + 18, y + 12, x, y + 12);
    ctx.quadraticCurveTo(x - 18, y + 12, x - 20, y - 6);
    ctx.fill();
    ctx.fillStyle = '#c9a56a'; // そば
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 20, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a8c3a'; // ねぎ
    ctx.fillRect(x - 6, y - 9, 4, 3);
    ctx.fillRect(x + 3, y - 8, 4, 3);
}

// バイクの後ろに積んだおそば
function drawSobaStack(by) {
    for (let i = 0; i < state.sobaCount; i++) {
        drawSoba(state.sobaPositions[i], by - SOBA_BASE - i * SOBA_STEP);
    }
}

// ぶつかったときに落ちたおそば
function drawFallenSoba(by, timestamp) {
    const t = Math.min((timestamp - state.crashAt) / 400, 1);
    for (let i = state.sobaCount; i < 5; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        const x = state.bikeX + dir * (40 + i * 14) * t;
        const y = by - SOBA_BASE - i * SOBA_STEP + (60 + i * 18) * t;
        drawSoba(x, y);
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
