/* =============================================================
 * 巷陌航线 —— Canvas 渲染层 render.js
 * 只负责“把游戏状态画出来”，不含任何规则判断。
 * ============================================================= */
(function (root) {
  'use strict';
  var MC = root.MC || (root.MC = {});
  var T = MC.T;

  var C = {
    bg: '#0b0f14',
    floor: '#141e29',
    floorEdge: '#1f2d3c',
    wall: '#2c3c4f',
    wallTop: '#41566e',
    path: '#35e0d6',
    pathDim: '#1d8f8a',
    dock: '#3fce7a',
    shop: '#e8a33d',
    shopOff: '#6b5227',
    narrow: '#a06bff',
    oneway: '#e0555a',
    transfer: '#5a9cff',
    text: '#e9f1f7',
    muted: '#7b8b9a',
    hoverOK: 'rgba(63,206,122,0.85)',
    hoverBad: 'rgba(224,85,90,0.85)',
    hint: '#ffd166'
  };

  function Renderer(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
  }

  Renderer.prototype.fit = function () {
    var dpr = root.devicePixelRatio || 1;
    var w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (!w || !h) return;
    if (this.dpr !== dpr || this.cv.width !== Math.round(w * dpr)) {
      this.dpr = dpr;
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
    }
  };

  /** 计算格子尺寸与原点，所有绘制都基于它 */
  Renderer.prototype.layout = function (lv) {
    var w = this.cv.clientWidth, h = this.cv.clientHeight;
    var bb = boundsOf(lv);
    var padX = Math.max(10, w * 0.035);
    var padY = Math.max(10, h * 0.035);
    var cw = (w - padX * 2) / bb.w;
    var ch = (h - padY * 2) / bb.h;
    var c = Math.max(8, Math.min(cw, ch, 78));
    return {
      w: w, h: h, c: c,
      // 以“实际有内容的包围盒”居中，稀疏地图也能铺满棋盘
      ox: (w - c * bb.w) / 2 - bb.minX * c,
      oy: (h - c * bb.h) / 2 - bb.minY * c
    };
  };

  /** 地图里非 VOID 格子的包围盒（缓存） */
  function boundsOf(lv) {
    if (lv._bb) return lv._bb;
    var minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
    for (var i = 0; i < lv.n; i++) {
      var t = lv.type_[i];
      if (t === T.VOID) continue;
      var x = MC.xOf(lv, i), y = MC.yOf(lv, i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (maxX < 0) { minX = minY = 0; maxX = lv.W - 1; maxY = lv.H - 1; }
    lv._bb = { minX: minX, minY: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    return lv._bb;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  Renderer.prototype.cellAt = function (L, px, py, lv) {
    var x = Math.floor((px - L.ox) / L.c);
    var y = Math.floor((py - L.oy) / L.c);
    if (x < 0 || y < 0 || x >= lv.W || y >= lv.H) return null;
    return { x: x, y: y };
  };

  /* ---------------- 主绘制 ---------------- */

  /**
   * @param game    Game 实例
   * @param view    {layer, hover:{x,y}|null, hint:[idx], t: 时间}
   */
  Renderer.prototype.draw = function (game, view) {
    this.fit();
    var ctx = this.ctx, lv = game.lv;
    var L = this.layout(lv);
    var z = view.layer || 0;
    var c = L.c;

    // 震屏
    var sx = 0, sy = 0;
    if (view.shake) {
      var sp = (view.t - view.shake.t0) / view.shake.dur;
      if (sp >= 0 && sp <= 1) {
        var amp = view.shake.mag * (1 - sp) * (1 - sp);
        sx = Math.sin(sp * 62) * amp;
        sy = Math.cos(sp * 47) * amp * 0.7;
      }
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, sx * this.dpr, sy * this.dpr);
    ctx.clearRect(0, 0, L.w, L.h);
    ctx.fillStyle = C.bg;
    ctx.fillRect(-20, -20, L.w + 40, L.h + 40);

    var i, x, y, idx, cx, cy;

    // ---- 1. 底图（空地 / 墙 / 窄巷 / 单向 / 中转） ----
    for (y = 0; y < lv.H; y++) {
      for (x = 0; x < lv.W; x++) {
        idx = MC.idxOf(lv, z, y, x);
        var t = lv.type_[idx];
        if (t === T.VOID) continue;
        cx = L.ox + x * c + c / 2;
        cy = L.oy + y * c + c / 2;
        this._tile(ctx, lv, idx, cx, cy, c, game);
      }
    }

    // ---- 2. 航线：按路径顺序画一条连续折线 ----
    var pth = game.path || [];
    if (pth.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(53,224,214,0.55)';
      ctx.shadowBlur = c * 0.5;

      // 外发光层
      ctx.strokeStyle = 'rgba(53,224,214,0.22)';
      ctx.lineWidth = Math.max(3, c * 0.46);
      strokePolyline(ctx, pth, z, L, lv);

      // 主体
      ctx.strokeStyle = C.path;
      ctx.lineWidth = Math.max(2, c * 0.26);
      strokePolyline(ctx, pth, z, L, lv);

      // 高光
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(210,255,252,0.55)';
      ctx.lineWidth = Math.max(1, c * 0.07);
      strokePolyline(ctx, pth, z, L, lv);
      ctx.restore();

      // 末端光点
      var tip = pth[pth.length - 1];
      if (MC.zOf(lv, tip) === z) {
        var tx = L.ox + MC.xOf(lv, tip) * c + c / 2;
        var ty = L.oy + MC.yOf(lv, tip) * c + c / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(53,224,214,0.9)';
        ctx.shadowBlur = c * 0.6;
        ctx.fillStyle = '#d8fffb';
        ctx.beginPath();
        ctx.arc(tx, ty, Math.max(1.8, c * 0.11), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ---- 3. 商铺 / 码头（画在最上层） ----
    for (y = 0; y < lv.H; y++) {
      for (x = 0; x < lv.W; x++) {
        idx = MC.idxOf(lv, z, y, x);
        var type = lv.type_[idx];
        if (type !== T.SHOP && type !== T.DOCK) continue;
        cx = L.ox + x * c + c / 2;
        cy = L.oy + y * c + c / 2;
        if (type === T.DOCK) this._dock(ctx, cx, cy, c, view.t);
        else this._shop(ctx, game, lv, idx, cx, cy, c);
      }
    }

    // ---- 4. 悬停光标 ----
    if (view.hover) {
      var hx = view.hover.x, hy = view.hover.y;
      var hi = MC.idxOf(lv, z, hy, hx);
      if (mx2(lv, z, hy, hx) && lv.type_[hi] !== T.VOID) {
        var ok = game.canPlace(hi) ||
                 (game.canTruncate && game.canTruncate(hi)) ||
                 (game.hammerLeft > 0 && lv.type_[hi] === T.WALL && !game.buried[hi]);
        ctx.save();
        ctx.strokeStyle = ok ? C.hoverOK : C.hoverBad;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        roundRect(ctx, L.ox + hx * c + 2, L.oy + hy * c + 2, c - 4, c - 4, c * 0.2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ---- 5. 提示高亮 ----
    if (view.hint && view.hint.length) {
      var pulse = 0.55 + 0.45 * Math.sin((view.t || 0) / 180);
      ctx.save();
      for (var h = 0; h < view.hint.length; h++) {
        var hIdx = view.hint[h];
        var hz = MC.zOf(lv, hIdx);
        if (hz !== z) continue;
        var hx2 = MC.xOf(lv, hIdx), hy2 = MC.yOf(lv, hIdx);
        ctx.strokeStyle = 'rgba(255,209,102,' + pulse + ')';
        ctx.lineWidth = 3;
        roundRect(ctx, L.ox + hx2 * c + 1, L.oy + hy2 * c + 1, c - 2, c - 2, c * 0.22);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- 6. 特效 ----
    this._fx(ctx, view, L, lv);

    this.L = L;
    return L;
  };

  /* ---------------- 特效 ---------------- */

  Renderer.prototype._fx = function (ctx, view, L, lv) {
    var fx = view.fx || [];
    var now = view.t || 0;
    var z = view.layer || 0;
    var c = L.c;

    for (var i = 0; i < fx.length; i++) {
      var f = fx[i];
      var p = (now - f.t0) / f.dur;
      if (p < 0 || p > 1) continue;
      if (MC.zOf(lv, f.idx) !== z) continue;
      var cx = L.ox + MC.xOf(lv, f.idx) * c + c / 2;
      var cy = L.oy + MC.yOf(lv, f.idx) * c + c / 2;
      var e = 1 - Math.pow(1 - p, 3);          // easeOutCubic

      if (f.type === 'place') {
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.strokeStyle = '#7dfff4';
        ctx.lineWidth = Math.max(1, c * 0.07 * (1 - p));
        ctx.beginPath();
        ctx.arc(cx, cy, c * (0.18 + 0.5 * e), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (f.type === 'connect') {
        ctx.save();
        ctx.globalAlpha = 1 - p;
        for (var k = 0; k < 9; k++) {
          var a = (k / 9) * Math.PI * 2 + i;
          var r = c * (0.15 + 0.85 * e);
          ctx.fillStyle = k % 2 ? '#ffd79a' : '#ffb347';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(1, c * 0.055 * (1 - p)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,205,120,' + (1 - p) + ')';
        ctx.lineWidth = Math.max(1, c * 0.06);
        ctx.beginPath();
        ctx.arc(cx, cy, c * (0.2 + 0.55 * e), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (f.type === 'cut') {
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = '#ff8a8d';
        ctx.lineWidth = Math.max(1, c * 0.05);
        ctx.beginPath();
        ctx.arc(cx, cy, c * (0.7 - 0.45 * e), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 塌方闪红
    if (view.shake) {
      var sp = (now - view.shake.t0) / view.shake.dur;
      if (sp >= 0 && sp <= 1) {
        ctx.save();
        ctx.globalAlpha = (1 - sp) * 0.35;
        ctx.fillStyle = '#e0555a';
        ctx.fillRect(-20, -20, L.w + 40, L.h + 40);
        ctx.restore();
      }
    }
  };

  function mx2(lv, z, y, x) { return x >= 0 && y >= 0 && x < lv.W && y < lv.H; }

  /** 把路径按层拆成若干条折线画出来（跨层处断开） */
  function strokePolyline(ctx, pth, z, L, lv) {
    var on = false;
    ctx.beginPath();
    for (var i = 0; i < pth.length; i++) {
      var idx = pth[i];
      if (MC.zOf(lv, idx) !== z) { on = false; continue; }
      var px = L.ox + MC.xOf(lv, idx) * L.c + L.c / 2;
      var py = L.oy + MC.yOf(lv, idx) * L.c + L.c / 2;
      if (!on) { ctx.moveTo(px, py); on = true; }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  /* ---------------- 单个格子 ---------------- */

  Renderer.prototype._tile = function (ctx, lv, idx, cx, cy, c, game) {
    var t = lv.type_[idx];
    var w = c - 2, h = c - 2, x0 = cx - w / 2, y0 = cy - h / 2;
    var r = c * 0.18;

    if (game.buried[idx]) {
      ctx.fillStyle = '#2a1418';
      roundRect(ctx, x0, y0, w, h, r); ctx.fill();
      ctx.strokeStyle = '#4a2027'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 + 3, y0 + 3); ctx.lineTo(x0 + w - 3, y0 + h - 3);
      ctx.moveTo(x0 + w - 3, y0 + 3); ctx.lineTo(x0 + 3, y0 + h - 3);
      ctx.stroke();
      return;
    }

    if (t === T.WALL) {
      ctx.fillStyle = C.wall;
      roundRect(ctx, x0, y0, w, h, r); ctx.fill();
      ctx.fillStyle = C.wallTop;
      roundRect(ctx, x0, y0, w, Math.max(2, h * 0.3), r); ctx.fill();
      return;
    }

    // 普通地板
    ctx.fillStyle = C.floor;
    roundRect(ctx, x0, y0, w, h, r); ctx.fill();
    ctx.strokeStyle = C.floorEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x0 + 0.5, y0 + 0.5, w - 1, h - 1, r); ctx.stroke();

    if (t === T.NARROW) {
      ctx.strokeStyle = C.narrow;
      ctx.lineWidth = Math.max(1.5, c * 0.05);
      roundRect(ctx, x0 + 2.5, y0 + 2.5, w - 5, h - 5, r); ctx.stroke();
      ctx.fillStyle = C.narrow;
      ctx.font = '600 ' + Math.round(c * 0.42) + 'px ui-monospace,Consolas,monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(lv.cost[idx]), cx, cy + c * 0.02);
    }

    if (t === T.ONEWAY) {
      var d = lv.dir[idx];
      var ax = [0, 0, 1, 0, -1][d], ay = [0, -1, 0, 1, 0][d];
      ctx.fillStyle = C.oneway;
      ctx.beginPath();
      var s = c * 0.3;
      ctx.moveTo(cx + ax * s, cy + ay * s);
      ctx.lineTo(cx - ax * s * 0.6 - ay * s * 0.75, cy - ay * s * 0.6 + ax * s * 0.75);
      ctx.lineTo(cx - ax * s * 0.6 + ay * s * 0.75, cy - ay * s * 0.6 - ax * s * 0.75);
      ctx.closePath();
      ctx.fill();
    }

    if (t === T.TRANSFER) {
      ctx.strokeStyle = C.transfer;
      ctx.lineWidth = Math.max(1.6, c * 0.07);
      var rr = c * 0.2;
      ctx.beginPath();
      ctx.arc(cx - c * 0.11, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + c * 0.11, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  /* ---------------- 码头 ---------------- */

  Renderer.prototype._dock = function (ctx, cx, cy, c, t) {
    var r = c * 0.34;
    var pulse = 0.5 + 0.5 * Math.sin((t || 0) / 600);
    ctx.save();
    ctx.shadowColor = 'rgba(63,206,122,' + (0.4 + 0.3 * pulse) + ')';
    ctx.shadowBlur = c * 0.5;
    ctx.fillStyle = C.dock;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = C.dock;
    ctx.lineWidth = Math.max(1.5, c * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  };

  /* ---------------- 商铺 ---------------- */

  Renderer.prototype._shop = function (ctx, game, lv, idx, cx, cy, c) {
    var on = !!game.paved[idx];
    var wgt = game.weightOf(idx);
    var s = c * 0.78;
    var x0 = cx - s / 2, y0 = cy - s / 2;

    ctx.save();
    if (on) {
      ctx.shadowColor = 'rgba(232,163,61,0.6)';
      ctx.shadowBlur = c * 0.5;
    }
    ctx.fillStyle = on ? C.shop : 'rgba(232,163,61,0.16)';
    roundRect(ctx, x0, y0, s, s, c * 0.16);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = on ? '#ffd79a' : C.shopOff;
    ctx.lineWidth = Math.max(1, c * 0.045);
    roundRect(ctx, x0, y0, s, s, c * 0.16);
    ctx.stroke();

    var label = lv.shops.filter(function (sh) { return sh.idx === idx; })[0];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = on ? '#20160a' : C.shop;
    ctx.font = '700 ' + Math.round(c * 0.36) + 'px ui-sans-serif,system-ui,sans-serif';
    ctx.fillText(label ? label.id : '?', cx, y0 + s * 0.40);

    ctx.fillStyle = on ? 'rgba(32,22,10,.72)' : C.muted;
    ctx.font = '700 ' + Math.round(c * 0.23) + 'px ui-sans-serif,system-ui,sans-serif';
    ctx.fillText(wgt < 0 ? '?' : String(wgt), cx, y0 + s * 0.78);
  };

  MC.Renderer = Renderer;
  MC.COLORS = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
