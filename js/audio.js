/* =============================================================
 * 巷陌航线 —— 音效（WebAudio 现场合成，不需要任何音频文件）
 * 第一次用户交互时才创建 AudioContext（浏览器自动播放策略）。
 * ============================================================= */
(function (root) {
  'use strict';
  var MC = root.MC || (root.MC = {});

  var ctx = null;
  var master = null;
  var enabled = true;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    return ctx;
  }

  /** 一个音：频率、时长、波形、音量、滑音终点 */
  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    var c = ensure();
    if (!c) return;
    var t0 = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain == null ? 0.6 : gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** 噪声（塌方用） */
  function noise(dur, gain) {
    if (!enabled) return;
    var c = ensure();
    if (!c) return;
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var g = c.createGain();
    g.gain.value = gain == null ? 0.5 : gain;
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  // 铺路：音高随路径长度上升，越铺越"顺耳"
  var scale = [0, 2, 4, 5, 7, 9, 11, 12];
  function playPlace(n) {
    var semi = scale[n % scale.length] + 12 * Math.floor(n / scale.length / 2);
    var f = 392 * Math.pow(2, semi / 12);
    tone(f, 0.09, 'triangle', 0.28);
  }

  function playConnect() {
    tone(880, 0.12, 'sine', 0.5);
    setTimeout(function () { tone(1320, 0.16, 'sine', 0.4); }, 55);
  }

  function playUndo() {
    tone(420, 0.11, 'triangle', 0.25, 240);
  }

  function playTruncate() {
    tone(320, 0.16, 'sawtooth', 0.14, 140);
  }

  function playCollapse() {
    noise(0.5, 0.6);
    tone(90, 0.5, 'sawtooth', 0.3, 40);
  }

  function playStar(i) {
    var notes = [523, 659, 784];
    tone(notes[i % 3], 0.28, 'sine', 0.42);
  }

  function playClick() {
    tone(660, 0.05, 'sine', 0.18);
  }

  function playFail() {
    tone(220, 0.22, 'sawtooth', 0.18, 120);
  }

  MC.Audio = {
    place: playPlace,
    connect: playConnect,
    undo: playUndo,
    truncate: playTruncate,
    collapse: playCollapse,
    star: playStar,
    click: playClick,
    fail: playFail,
    /** 第一次交互时调用，解锁音频 */
    unlock: function () { ensure(); },
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
