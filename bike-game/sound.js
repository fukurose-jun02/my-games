// ===== 音（BGM・効果音） =====
// けいさつけんの だいだっそう（caterpillar-game/sound.js）と同じ作り。
// 効果音は Web Audio で鳴らす（重ねて鳴らせる）。
// BGM はブラウザの音楽プレーヤー（audio 要素）で鳴らし、Web Audio に通す
// （iPhone では audio 要素の音量をプログラムから変えられないため。ぶつかっている間に小さくする・おと なしを効かせる）。
// スマホは画面をタップするまで音を出せないため、タップしたときに Sound.unlock() を呼ぶ。
// 音の出どころは games-main/素材/bike-game/sounds/出どころ.md
const Sound = (() => {
  const BGM_URL = null; // BGM が届いたら 'sounds/bgm.m4a' にする
  const FILES = {
    start: 'sounds/se-start.m4a',
    crash: 'sounds/se-crash.m4a',
    stack: 'sounds/se-stack.m4a',
    ready: 'sounds/se-ready.m4a',
    tick: 'sounds/se-tick.m4a',
    goal: 'sounds/se-goal.m4a',
    timeup: 'sounds/se-timeup.m4a',
  };
  const VOL = { bgm: 0.45, se: 0.8, quiet: 0.35 }; // quiet：ぶつかっている間のBGMの大きさ（割合）
  const KEY = 'bike-muted';

  let ctx = null, master, bgmBus, seBus, bgmGain;
  let buffers = {}, waiting = {}; // waiting：準備前に鳴らそうとした効果音（準備ができたら、少し遅れてでも鳴らす）
  let muted = false, bgmOn = false, stopTimer = null;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  // BGM の音楽プレーヤー（ページを開いたときに読み込み始める）
  const bgmEl = BGM_URL ? new Audio(BGM_URL) : null;
  if (bgmEl) { bgmEl.loop = true; bgmEl.preload = 'auto'; }

  // 効果音のファイルは、ページを開いたときに先に読み込んでおく（音を出す準備はタップしたとき）
  const raw = {};
  for (const [name, url] of Object.entries(FILES)) {
    raw[name] = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).catch(() => null);
  }

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    bgmBus = ctx.createGain(); bgmBus.gain.value = VOL.bgm; bgmBus.connect(master);
    seBus = ctx.createGain(); seBus.gain.value = VOL.se; seBus.connect(master);
    bgmGain = ctx.createGain(); bgmGain.connect(bgmBus);
    if (bgmEl) { try { ctx.createMediaElementSource(bgmEl).connect(bgmGain); } catch (e) {} }
    for (const name of Object.keys(FILES)) {
      raw[name]
        .then(b => b && new Promise((ok, ng) => ctx.decodeAudioData(b, ok, ng)))
        .then(buf => {
          if (!buf) return;
          buffers[name] = buf;
          if (waiting[name] && performance.now() - waiting[name] < 600) se(name);
          delete waiting[name];
        })
        .catch(() => {}); // 読めない音は鳴らさないだけ
    }
  }

  function unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function se(name) {
    if (!ctx) return;
    if (!buffers[name]) { waiting[name] = performance.now(); return; }
    const s = ctx.createBufferSource();
    s.buffer = buffers[name]; s.connect(seBus); s.start();
  }

  // ゲームを始めるたびに、曲の頭から流す
  function startBgm() {
    if (!ctx || !bgmEl) return;
    clearTimeout(stopTimer);
    bgmOn = true;
    const t = ctx.currentTime;
    bgmGain.gain.cancelScheduledValues(t);
    bgmGain.gain.setValueAtTime(1, t);
    bgmBus.gain.setValueAtTime(VOL.bgm, t);
    bgmEl.currentTime = 0;
    bgmEl.play().catch(() => {});
  }

  function stopBgm(fade = 0.3) {
    if (!ctx || !bgmOn) return;
    bgmOn = false;
    const t = ctx.currentTime;
    bgmGain.gain.cancelScheduledValues(t);
    bgmGain.gain.setValueAtTime(bgmGain.gain.value, t);
    bgmGain.gain.linearRampToValueAtTime(0, t + fade);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => bgmEl.pause(), (fade + 0.05) * 1000);
  }

  // ぶつかっている間は、BGMを小さくする
  function setBgmQuiet(q) {
    if (!ctx) return;
    const t = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(t);
    bgmBus.gain.setTargetAtTime(q ? VOL.bgm * VOL.quiet : VOL.bgm, t, 0.15);
  }

  // 画面を離れたら止め、戻ったら続ける
  function pause() {
    if (bgmOn && bgmEl) bgmEl.pause();
    if (ctx && ctx.state === 'running') ctx.suspend();
  }
  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (bgmOn && bgmEl) bgmEl.play().catch(() => {});
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = m ? 0 : 1;
  }

  return { unlock, se, startBgm, stopBgm, setBgmQuiet, pause, resume, setMuted, isMuted: () => muted };
})();
