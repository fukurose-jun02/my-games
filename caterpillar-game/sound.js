// ===== 音（BGM・効果音） =====
// 効果音は Web Audio で鳴らす（重ねて鳴らせる）。
// BGM はブラウザの音楽プレーヤー（audio 要素）で鳴らし、Web Audio に通す。
//   - audio 要素は、速くしても音の高さを変えずにテンポだけ上げられる（preservesPitch）
//   - Web Audio に通すのは、iPhone では audio 要素の音量をプログラムから変えられないため
//     （とけいで止まっている間に小さくする・おと なしを効かせる）
// スマホはボタンを押すまで音を出せないため、ボタンを押したときに Sound.unlock() を呼ぶ。
// 音の出どころは games-main/素材/caterpillar-game/sounds/出どころ.md
const Sound = (() => {
  const BGM_URL = 'sounds/bgm.m4a';
  const FILES = {
    start: 'sounds/se-start.m4a',
    star: 'sounds/se-star.m4a',
    timer: 'sounds/se-timer.m4a',
    hit: 'sounds/se-hit.m4a',
    caught: 'sounds/se-caught.m4a',
    resultLow: 'sounds/se-result-low.m4a',
    resultHigh: 'sounds/se-result-high.m4a',
  };
  const VOL = { bgm: 0.45, se: 0.8, quiet: 0.35 }; // quiet：とけいで止まっている間のBGMの大きさ（割合）
  const KEY = 'caterpillar-muted';

  let ctx = null, master, bgmBus, seBus, bgmGain;
  let buffers = {}, waiting = {}; // waiting：準備前に鳴らそうとした効果音（準備ができたら、少し遅れてでも鳴らす）
  let muted = false, bgmOn = false, bgmRate = 1, stopTimer = null;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  // BGM の音楽プレーヤー（ページを開いたときに読み込み始める）
  const bgmEl = new Audio(BGM_URL);
  bgmEl.loop = true;
  bgmEl.preload = 'auto';
  bgmEl.preservesPitch = true; bgmEl.mozPreservesPitch = true; bgmEl.webkitPreservesPitch = true;

  // 効果音のファイルは、ページを開いたときに先に読み込んでおく（音を出す準備はボタンを押したとき）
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
    // BGM の音楽プレーヤーの音を Web Audio に通す（1回だけつなげられる）
    bgmGain = ctx.createGain(); bgmGain.connect(bgmBus);
    try { ctx.createMediaElementSource(bgmEl).connect(bgmGain); } catch (e) {}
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
    if (!ctx) return;
    clearTimeout(stopTimer);
    bgmOn = true;
    const t = ctx.currentTime;
    bgmGain.gain.cancelScheduledValues(t);
    bgmGain.gain.setValueAtTime(1, t);
    bgmEl.currentTime = 0;
    bgmEl.playbackRate = bgmRate;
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

  // とけいで止まっている間は、BGMを小さくする
  function setBgmQuiet(q) {
    if (!ctx) return;
    const t = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(t);
    bgmBus.gain.setTargetAtTime(q ? VOL.bgm * VOL.quiet : VOL.bgm, t, 0.15);
  }

  // BGMを速くする（r＝1が元の速さ）。音の高さは変えずにテンポだけ上げる
  function setBgmRate(r) {
    bgmRate = r;
    bgmEl.playbackRate = r;
  }

  // 一時停止・再開（BGMの音楽プレーヤーも止める）
  function pause() {
    if (bgmOn) bgmEl.pause();
    if (ctx && ctx.state === 'running') ctx.suspend();
  }
  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (bgmOn) bgmEl.play().catch(() => {});
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = m ? 0 : 1;
  }

  return { unlock, se, startBgm, stopBgm, setBgmQuiet, setBgmRate, pause, resume, setMuted, isMuted: () => muted };
})();
