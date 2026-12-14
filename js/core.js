/* =============================================================
 * 巷陌航线 —— 核心规则引擎 core.js
 * 纯逻辑，不碰任何 DOM。浏览器和 Node（求解器 / 关卡构建）共用。
 *
 * 规则（单航线版）：
 *   从码头出发，向外铺一条【不断开的单一路径】。
 *   只能从路径末端续接；路径不能重复占格；点中段可以截断。
 *
 * 地图模型：L 层 × W 列 × H 行，格子编号 idx = z*W*H + y*W + x
 * ============================================================= */
(function (root) {
  'use strict';

  var MC = root.MC || (root.MC = {});

  /* ---------- 常量 ---------- */

  var T = {
    VOID: 0, FLOOR: 1, WALL: 2, SHOP: 3, DOCK: 4, NARROW: 5, ONEWAY: 6, TRANSFER: 7
  };

  var DX = [0, 0, 1, 0, -1];
  var DY = [0, -1, 0, 1, 0];
  var CH_DIR = { '^': 1, '>': 2, 'v': 3, '<': 4 };
  var INF = 1e9;

  /* ---------- 关卡解析 ---------- */

  function parseLevel(def) {
    var L = def.layers.length;
    var H = def.layers[0].rows.length;
    var W = 0, i, z, y, x, r;

    for (z = 0; z < L; z++) {
      r = def.layers[z].rows;
      if (r.length !== H) throw new Error('第 ' + (z + 1) + ' 层行数与第 1 层不一致');
      for (y = 0; y < H; y++) W = Math.max(W, r[y].length);
    }

    var n = L * W * H;
    var lv = {
      id: def.id, name: def.name, type: def.type || 'normal',
      subtitle: def.subtitle || '',
      tip: def.tip || '',
      alpha: def.alpha, tickets: def.tickets == null ? Infinity : def.tickets,
      budget: def.budget, allBonus: def.allBonus == null ? 0 : def.allBonus,
      W: W, H: H, L: L, n: n,
      layers: def.layers,
      shops: [], shopOf: {},
      type_: new Uint8Array(n),
      cost: new Int16Array(n),
      dir: new Uint8Array(n),
      weight: new Int16Array(n),
      hidden: new Uint8Array(n),
      dock: -1,
      fogCount: 0,
      itemBan: def.itemBan || [],
      opt: def.opt || 0,
      optCost: def.optCost || 0,
      bestPath: def.bestPath || null,
      collapse: def.collapse || null,
      hintUses: def.hintUses == null ? 2 : def.hintUses
    };

    for (z = 0; z < L; z++) {
      var rows = def.layers[z].rows;
      for (y = 0; y < H; y++) {
        var line = rows[y];
        for (x = 0; x < W; x++) {
          var ch = x < line.length ? line[x] : ' ';
          var idx = z * W * H + y * W + x;
          var t = T.FLOOR, c = 1, d = 0, w = 0;

          if (ch === ' ' || ch === '~' || ch === undefined) { t = T.VOID; c = 9999; }
          else if (ch === '.') { t = T.FLOOR; }
          else if (ch === '#') { t = T.WALL; c = 9999; }
          else if (ch === '@') { t = T.DOCK; }
          else if (ch === '%') { t = T.TRANSFER; }
          else if (ch === '2') { t = T.NARROW; c = 2; }
          else if (ch === '3') { t = T.NARROW; c = 3; }
          else if (CH_DIR[ch]) { t = T.ONEWAY; d = CH_DIR[ch]; }
          else if (ch >= 'A' && ch <= 'Z') {
            t = T.SHOP;
            w = def.shops[ch];
            if (w == null) throw new Error('商铺 ' + ch + ' 没有配权重');
          } else {
            throw new Error('未知地图字符 "' + ch + '" @ 层' + z + ' 行' + y);
          }

          lv.type_[idx] = t;
          lv.cost[idx] = c;
          lv.dir[idx] = d;
          lv.weight[idx] = w;

          if (t === T.SHOP) {
            lv.shopOf[ch] = idx;
            lv.shops.push({ id: ch, idx: idx, w: w, z: z, x: x, y: y });
          }
          if (t === T.DOCK) {
            if (lv.dock >= 0) throw new Error('码头只能有一个');
            lv.dock = idx;
          }
        }
      }
    }

    if (lv.dock < 0) throw new Error('第 ' + def.id + ' 关没有码头');

    (def.fog || []).forEach(function (sid) {
      var si = lv.shopOf[sid];
      if (si == null) throw new Error('迷雾里的商铺 ' + sid + ' 不存在');
      lv.hidden[si] = 1;
      lv.fogCount++;
    });

    return lv;
  }

  function idxOf(lv, z, y, x) { return z * lv.W * lv.H + y * lv.W + x; }
  function cellIdx(lv, c) { return idxOf(lv, c[0], c[2], c[1]); }
  function zOf(lv, i) { return Math.floor(i / (lv.W * lv.H)); }
  function yOf(lv, i) { return Math.floor((i % (lv.W * lv.H)) / lv.W); }
  function xOf(lv, i) { return i % lv.W; }

  function passable(lv, i) {
    var t = lv.type_[i];
    return t !== T.VOID && t !== T.WALL && lv.cost[i] < 9999;
  }
  function isPortal(lv, i) { return lv.type_[i] === T.TRANSFER; }

  function neighbors(lv, i) {
    var z = zOf(lv, i), y = yOf(lv, i), x = xOf(lv, i);
    var out = [];
    var d, nx, ny, j;
    for (d = 1; d <= 4; d++) {
      nx = x + DX[d]; ny = y + DY[d];
      if (nx < 0 || nx >= lv.W || ny < 0 || ny >= lv.H) continue;
      j = idxOf(lv, z, ny, nx);
      if (passable(lv, j)) out.push(j);
    }
    if (isPortal(lv, i)) {
      if (z + 1 < lv.L) {
        j = idxOf(lv, z + 1, y, x);
        if (isPortal(lv, j)) out.push(j);
      }
      if (z - 1 >= 0) {
        j = idxOf(lv, z - 1, y, x);
        if (isPortal(lv, j)) out.push(j);
      }
    }
    return out;
  }

  /** 从 from 走入 to 是否合法（单向格：只能顺箭头方向通过） */
  function entryOK(lv, from, to) {
    if (lv.type_[to] !== T.ONEWAY) return true;
    var d = lv.dir[to];
    var z = zOf(lv, to), y = yOf(lv, to), x = xOf(lv, to);
    return from === idxOf(lv, z, y - DY[d], x - DX[d]);
  }

  /* =============================================================
   * 游戏状态 —— 单条航线
   * ============================================================= */

  function Game(level, opts) {
    opts = opts || {};
    // 深拷贝可变部分：拆障锤会改地形，不能污染关卡数据
    this.lv = Object.assign({}, level);
    this.lv.type_ = new Uint8Array(level.type_);
    this.lv.cost = new Int16Array(level.cost);
    level = this.lv;

    this.n = level.n;
    this.path = [level.dock];
    this.pos = new Int16Array(this.n).fill(-1);
    this.pos[level.dock] = 0;

    this.paved = new Uint8Array(this.n);
    this.paved[level.dock] = 1;

    this.paid = new Int16Array(this.n);
    this.paidSpare = new Int16Array(this.n);
    this.buried = new Uint8Array(this.n);

    this.spareTotal = opts.spare ? 3 : 0;
    this.spareLeft = this.spareTotal;
    this.scoredSpent = 0;
    this.remaining = level.budget + this.spareTotal;

    this.tickets = level.tickets;
    if (this.tickets !== Infinity) this.tickets += (opts.ticketsBonus || 0);
    this.ticketsUsed = 0;

    this.history = [];      // 每次“一笔”一条
    this.events = [];       // 只追加
    this.stroke = null;

    this.totalPlaced = 0;
    this.collapsed = false;
    this.lastEvent = null;

    this.revealed = new Uint8Array(this.n);
    this.hintLeft = level.hintUses;

    this.eff = {
      noTicket: false,
      collapseShield: opts.shield ? 1 : 0,
      narrowFree: !!opts.narrowFree,
      resetReturn: !!opts.resetReturn,
      revealAll: opts.revealAll ? 3 : 0
    };
    this.hammerLeft = opts.hammer ? 1 : 0;

    if (this.eff.noTicket) this.tickets = Infinity;
    if (this.eff.revealAll) this.autoReveal(this.eff.revealAll);
  }

  Game.prototype.tip = function () { return this.path[this.path.length - 1]; };
  Game.prototype.pathLen = function () { return this.path.length; };

  Game.prototype.costOf = function (i) {
    var lv = this.lv;
    if (this.eff.narrowFree && lv.type_[i] === T.NARROW) return 1;
    return lv.cost[i];
  };

  Game.prototype.affordable = function (c) { return this.remaining >= c; };

  Game.prototype.isOpen = function (i) {
    var lv = this.lv;
    if (this.paved[i] || this.buried[i]) return false;
    var t = lv.type_[i];
    if (t === T.VOID || t === T.WALL) return false;
    return true;
  };

  /** 只能接在末端，且入口方向合法 */
  Game.prototype.canPlace = function (i) {
    if (i < 0 || i >= this.n) return false;
    if (!this.isOpen(i)) return false;
    var tip = this.tip();
    if (neighbors(this.lv, tip).indexOf(i) < 0) return false;
    if (!entryOK(this.lv, tip, i)) return false;
    return this.affordable(this.costOf(i));
  };

  Game.prototype.charge = function (c) {
    var sp = Math.min(this.spareLeft, c);
    this.spareLeft -= sp;
    this.scoredSpent += c - sp;
    this.remaining -= c;
    return sp;
  };

  Game.prototype.beginStroke = function () { this.stroke = []; };

  Game.prototype.endStroke = function () {
    if (this.stroke && this.stroke.length) this.history.push({ cells: this.stroke.slice() });
    this.stroke = null;
  };

  Game.prototype.place = function (i) {
    if (!this.canPlace(i)) return false;
    var c = this.costOf(i);
    var sp = this.charge(c);
    this.paved[i] = 1;
    this.pos[i] = this.path.length;
    this.path.push(i);
    this.paid[i] = c - sp;
    this.paidSpare[i] = sp;
    this.totalPlaced++;

    if (this.stroke) this.stroke.push(i);
    else this.history.push({ cells: [i] });

    this.maybeCollapse();
    return true;
  };

  /** 撤回：把 i 之后的全部拆掉（i 保留）。和撤销一样，有券才退款。 */
  Game.prototype.canTruncate = function (i) {
    var p = this.pos[i];
    return p >= 0 && p < this.path.length - 1;
  };

  Game.prototype.truncate = function (i) {
    if (!this.canTruncate(i)) return false;
    var p = this.pos[i];
    var cut = this.cutTo(p + 1);
    if (!cut.length) return false;

    var sc = 0, sp = 0, k;
    for (k = 0; k < cut.length; k++) { sc += cut[k].sc; sp += cut[k].sp; }

    var canRefund = this.tickets === Infinity || this.tickets > 0;
    if (canRefund) {
      if (this.tickets !== Infinity) this.tickets--;
      this.ticketsUsed++;
      this.scoredSpent -= sc;
      this.spareLeft += sp;
      this.remaining += sc + sp;
      if (this.scoredSpent < 0) this.scoredSpent = 0;
      this.events.push({ t: 'truncate', cut: cut.length, refund: sc + sp });
    } else {
      this.events.push({ t: 'truncate', cut: cut.length, refund: 0 });
    }
    this.history = [];          // 路径被截断后，旧的笔画记录不再可逆
    if (this.stroke) this.stroke = [];
    return true;
  };

  /** 把路径截到 newLen，返回被拆掉的格子（含各自的花费） */
  Game.prototype.cutTo = function (newLen) {
    var cut = [];
    while (this.path.length > newLen) {
      var i = this.path.pop();
      this.paved[i] = 0;
      this.pos[i] = -1;
      cut.push({ i: i, sc: this.paid[i], sp: this.paidSpare[i] });
      this.paid[i] = 0;
      this.paidSpare[i] = 0;
    }
    return cut;
  };

  /** 撤销上一条笔画（连续的一段末尾） */
  Game.prototype.undo = function () {
    if (!this.history.length) return false;
    var entry = this.history.pop();
    var removed = 0, refundScored = 0, refundSpare = 0;
    for (var k = entry.cells.length - 1; k >= 0; k--) {
      var i = entry.cells[k];
      if (!this.paved[i] || this.pos[i] < 0) continue;
      refundScored += this.paid[i];
      refundSpare += this.paidSpare[i];
      removed++;
    }
    while (removed > 0 && this.path.length > 1) {
      var last = this.path[this.path.length - 1];
      if (entry.cells.indexOf(last) >= 0) this.cutTo(this.path.length - 1);
      else break;
    }
    if (removed === 0) return true;

    var canRefund = this.tickets === Infinity || this.tickets > 0;
    if (canRefund) {
      if (this.tickets !== Infinity) this.tickets--;
      this.ticketsUsed++;
      this.scoredSpent -= refundScored;
      this.spareLeft += refundSpare;
      this.remaining += refundScored + refundSpare;
      if (this.remaining > this.lv.budget + this.spareTotal) this.remaining = this.lv.budget + this.spareTotal;
      if (this.scoredSpent < 0) this.scoredSpent = 0;
      this.events.push({ t: 'undo', refund: refundScored + refundSpare });
    } else {
      this.events.push({ t: 'undo', refund: 0 });
    }
    return true;
  };

  /* ---------- 塌方 ---------- */

  Game.prototype.maybeCollapse = function () {
    var cfg = this.lv.collapse;
    if (!cfg || this.collapsed) return;
    if (this.totalPlaced < cfg.after) return;
    if (this.eff.collapseShield > 0) {
      this.eff.collapseShield--;
      this.collapsed = true;
      this.events.push({ t: 'shield' });
      this.lastEvent = 'shield';
      return;
    }
    this.collapsed = true;
    this.lastEvent = 'collapse';
    this.doCollapse(cfg);
  };

  Game.prototype.doCollapse = function (cfg) {
    var self = this, lv = this.lv;
    var buriedNow = [];

    (cfg.cells || []).forEach(function (c) {
      var i = cellIdx(lv, c);
      if (i === lv.dock) return;          // 码头永远不会被埋
      if (cfg.bury === false && self.paved[i]) return;
      if (self.paved[i]) {
        // 已经铺在路上的格子被埋：从它这里截断
        var p = self.pos[i];
        if (p > 0) self.cutTo(p);
        buriedNow.push(i);
      }
      self.buried[i] = 1;
    });

    if (cfg.cost) {
      this.scoredSpent += cfg.cost;
      this.remaining -= cfg.cost;
    }

    this.events.push({ t: 'collapse', cells: buriedNow, cost: cfg.cost || 0 });
    this.history = [];
    if (this.stroke) this.stroke = [];
  };

  /** 从码头出发、沿开放格能走到的格子（用于关卡校验 / 无尽生成） */
  Game.prototype.reachable = function () {
    var seen = new Uint8Array(this.n);
    var q = [this.lv.dock], head = 0;
    seen[this.lv.dock] = 1;
    while (head < q.length) {
      var i = q[head++], nb = neighbors(this.lv, i), k;
      for (k = 0; k < nb.length; k++) {
        var j = nb[k];
        if (seen[j] || this.buried[j]) continue;
        if (!entryOK(this.lv, i, j)) continue;
        seen[j] = 1;
        q.push(j);
      }
    }
    return seen;
  };

  /* ---------- 迷雾 ---------- */

  Game.prototype.autoReveal = function (cnt) {
    var lv = this.lv, left = cnt;
    for (var i = 0; i < lv.shops.length && left > 0; i++) {
      var s = lv.shops[i];
      if (lv.hidden[s.idx] && !this.revealed[s.idx]) {
        this.revealed[s.idx] = 1;
        left--;
      }
    }
    return cnt - left;
  };

  Game.prototype.scout = function (i) {
    var lv = this.lv;
    if (!lv.hidden[i] || this.revealed[i]) return false;
    if (this.remaining < 1) return false;
    this.charge(1);
    this.revealed[i] = 1;
    this.events.push({ t: 'scout', cell: i });
    return true;
  };

  Game.prototype.weightOf = function (i) {
    var lv = this.lv;
    if (lv.hidden[i] && !this.revealed[i]) return -1;
    return lv.weight[i];
  };

  /* ---------- 计分：净收益 ---------- */

  Game.prototype.connectedShops = function () {
    var out = [], i, lv = this.lv;
    for (i = 0; i < lv.shops.length; i++) if (this.paved[lv.shops[i].idx]) out.push(lv.shops[i]);
    return out;
  };

  Game.prototype.scoreParts = function () {
    var cs = this.connectedShops(), base = 0, i;
    for (i = 0; i < cs.length; i++) base += cs[i].w;
    return {
      base: base,
      eff: -2 * this.scoredSpent,
      all: (cs.length === this.lv.shops.length) ? this.lv.allBonus : 0,
      shops: cs.length,
      totalShops: this.lv.shops.length
    };
  };

  Game.prototype.score = function () {
    var p = this.scoreParts();
    return p.base + p.eff + p.all;
  };

  Game.prototype.thresholds = function () {
    var o = this.lv.opt, a = this.lv.alpha;
    return {
      pass: Math.round((a - 0.20) * o),
      two: Math.round((a - 0.10) * o),
      three: Math.round(a * o)
    };
  };

  Game.prototype.stars = function (sc) {
    var t = this.thresholds();
    if (sc >= t.three) return 3;
    if (sc >= t.two) return 2;
    if (sc >= t.pass) return 1;
    return 0;
  };

  /* ---------- 提示 ---------- */

  Game.prototype.hintCells = function (k) {
    var lv = this.lv, out = [];
    if (!lv.bestPath || this.hintLeft <= 0) return out;
    // 找到玩家路径与最优路线的第一个分歧点
    var start = 0;
    for (var i = 0; i < this.path.length && i < lv.bestPath.length; i++) {
      if (cellIdx(lv, lv.bestPath[i]) !== this.path[i]) break;
      start = i + 1;
    }
    for (var j = start; j < lv.bestPath.length && out.length < k; j++) {
      var idx = cellIdx(lv, lv.bestPath[j]);
      if (!this.paved[idx]) out.push(idx);
    }
    return out;
  };

  Game.prototype.useHint = function (k) {
    if (this.hintLeft <= 0) return [];
    var cells = this.hintCells(k || 3);
    if (cells.length) this.hintLeft--;
    return cells;
  };

  /* ---------- 拆障锤 ---------- */

  Game.prototype.useHammer = function (i) {
    if (!this.hammerLeft) return false;
    if (i < 0 || i >= this.n) return false;
    if (this.lv.type_[i] !== T.WALL || this.buried[i]) return false;
    this.lv.type_[i] = T.FLOOR;
    this.lv.cost[i] = 1;
    this.hammerLeft--;
    this.events.push({ t: 'hammer', cell: i });
    return true;
  };

  /* ---------- 导出 ---------- */

  MC.T = T;
  MC.DIR = CH_DIR;
  MC.parseLevel = parseLevel;
  MC.Game = Game;
  MC.idxOf = idxOf;
  MC.cellIdx = cellIdx;
  MC.zOf = zOf;
  MC.yOf = yOf;
  MC.xOf = xOf;
  MC.neighbors = neighbors;
  MC.entryOK = entryOK;
  MC.passable = passable;
  MC.isPortal = isPortal;
  MC.INF = INF;

  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
