// ===== 音（BGM・効果音） =====
// Web Audio で鳴らす。BGM はつなぎ目なくくり返し、効果音は重ねて鳴らせる。
// スマホはボタンを押すまで音を出せないため、ボタンを押したときに Sound.unlock() を呼ぶ。
// 音の出どころは games-main/素材/caterpillar-game/sounds/出どころ.md
const Sound = (() => {
  const FILES = {
    bgm: 'sounds/bgm.m4a',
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

  let ctx = null, master, bgmBus, seBus;
  let buffers = {}, bgm = null, wantBgm = false, muted = false;
  let waiting = {};
  let bgmRate = 1; // BGMの再生の速さ（ゲームが速くなると上がる。速くすると音の高さも上がる） // 準備前に鳴らそうとした効果音（準備ができたら、少し遅れてでも鳴らす）
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  // ページを開いたときに、音のファイルだけ先に読み込んでおく（音を出す準備はボタンを押したとき）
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
    for (const name of Object.keys(FILES)) {
      raw[name]
        .then(b => b && new Promise((ok, ng) => ctx.decodeAudioData(b, ok, ng)))
        .then(buf => {
          if (!buf) return;
          buffers[name] = buf;
          if (name === 'bgm' && wantBgm) startBgm();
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

  function startBgm() {
    wantBgm = true;
    if (!ctx || !buffers.bgm || bgm) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffers.bgm; src.loop = true; src.playbackRate.value = bgmRate;
    src.connect(g); g.connect(bgmBus); src.start();
    bgm = { src, g };
  }

  function stopBgm(fade = 0.3) {
    wantBgm = false;
    if (!bgm) return;
    const { src, g } = bgm, t = ctx.currentTime;
    bgm = null;
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.05);
  }

  // とけいで止まっている間は、BGMを小さくする
  function setBgmQuiet(q) {
    if (!ctx) return;
    const t = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(t);
    bgmBus.gain.setTargetAtTime(q ? VOL.bgm * VOL.quiet : VOL.bgm, t, 0.15);
  }

  // BGMを早回しにする（r＝1が元の速さ）
  function setBgmRate(r) {
    bgmRate = r;
    if (bgm) bgm.src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.3);
  }

  function pause() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = m ? 0 : 1;
  }

  return { unlock, se, startBgm, stopBgm, setBgmQuiet, setBgmRate, pause, resume, setMuted, isMuted: () => muted };
})();
