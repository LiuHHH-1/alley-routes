/* =============================================================
 * 巷陌航线 —— 界面与交互 main.js
 * 职责：主菜单、关卡载入、输入（鼠标/触摸/键盘）、HUD、结算
 * ============================================================= */
(function () {
  'use strict';

  var MC = window.MC;
  var SAVE_KEY = 'xmhx.save.v1';

  /* ---------------- 存档 ---------------- */

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { cleared: {}, best: {}, attempts: {} };
      var s = JSON.parse(raw);
      s.cleared = s.cleared || {};
      s.best = s.best || {};
      s.attempts = s.attempts || {};
      return s;
    } catch (e) { return { cleared: {}, best: {}, attempts: {} }; }
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  var save = loadSave();

  /* ---------------- 全局状态 ---------------- */

  var S = {
    screen: 'menu',
    mode: 'story',
    idx: 0,
    game: null,
    layer: 0,
    hover: null,
    hint: [],
    hintTimer: 0,
    t0: performance.now(),
    eraseMode: false,
    cursor: null,       // 键盘光标 {x,y}
    dragging: false,
    moved: false,
    lastCell: null,
    fx: [],
    shake: null,
    dirty: true
  };

  /* ---------------- 特效队列 ---------------- */

  function pushFx(type, idx, dur) {
    S.fx.push({ type: type, idx: idx, t0: performance.now(), dur: dur || 400 });
    if (S.fx.length > 60) S.fx.shift();
  }

  function shake(mag, dur) {
    S.shake = { t0: performance.now(), dur: dur || 420, mag: mag || 10 };
  }

  var LEVELS = [];
  var rd = null;
  var canvas = document.getElementById('board');
  var AR = null;               // 无尽模式的一轮

  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- 关卡载入 ---------------- */

  function initLevels() {
    if (!MC.LEVELS || !MC.LEVELS.length) return false;
    LEVELS = MC.LEVELS.map(function (def) {
      var lv = MC.parseLevel(def);
      // 关卡数据里若已带 opt / bestPath，直接沿用
      return lv;
    });
    return true;
  }

  function levelUnlocked(i) {
    if (i === 0) return true;
    if (ALL_UNLOCK) return true;
    return !!save.cleared[i];       // 上一关（下标 i-1 的关号是 i）已通关
  }

  /* ---------------- 主菜单 ---------------- */

  function renderMenu() {
    var grid = $('levelGrid');
    grid.innerHTML = '';
    if (!LEVELS.length) {
      grid.innerHTML = '<p style="color:#7b8b9a;font-size:13px">关卡数据尚未生成（js/levels.js 缺失）</p>';
      return;
    }
    LEVELS.forEach(function (lv, i) {
      var cleared = save.cleared[lv.id] || 0;
      var locked = !levelUnlocked(i);
      var pen = save.attempts[lv.id] || 0;
      var card = document.createElement('button');
      card.className = 'lv-card' + (lv.type === 'obstacle' ? ' obstacle' : '') + (locked ? ' locked' : '');
      card.innerHTML =
        '<div class="num">第 ' + lv.id + ' 关</div>' +
        '<span class="name">' + lv.name + '</span>' +
        '<div class="meta">' +
        '<span class="tag">' + (lv.type === 'obstacle' ? '障碍关' : '常规关') + '</span>' +
        '<span class="stars">' + starStr(cleared) + '</span>' +
        '</div>' +
        (pen ? '<div class="penalty">返工券 −' + pen + '　<span data-reset="1">重置</span></div>' : '') +
        (locked ? '<span class="lock">' + LOCK_SVG + '</span>' : '');
      if (!locked) card.onclick = function () { requestStart(i); };
      var rst = card.querySelector('[data-reset]');
      if (rst) rst.onclick = function (ev) {
        ev.stopPropagation();
        delete save.attempts[lv.id];
        persist();
        renderMenu();
      };
      card.style.animationDelay = (i * 38) + 'ms';
      grid.appendChild(card);
    });
    renderInventory();
    renderArenaEntry();
  }

  function starStr(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += i < n ? '<b>★</b>' : '<i>★</i>';
    return s;
  }

  var LOCK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="10.5" width="16" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';

  /* ---------------- 开始关卡 ---------------- */

  function startLevel(i, itemId, consume, penalty) {
    if (!LEVELS[i]) return;
    if (!levelUnlocked(i)) { toast('先通关上一关'); return; }
    S.mode = 'story';
    S.idx = i;
    S.layer = 0;
    S.hint = [];
    S.hover = null;
    S.eraseMode = false;
    S.cursor = null;
    S.item = itemId || null;
    if (itemId && consume !== false) consumeItem(itemId);
    if (penalty == null) penalty = save.attempts[LEVELS[i].id] || 0;
    var gopts = itemId ? MC.itemToOpts(itemId) : {};
    if (penalty) gopts.ticketsBonus = (gopts.ticketsBonus || 0) - penalty;
    S.penalty = penalty || 0;
    S.game = new MC.Game(LEVELS[i], gopts);

    var lv = LEVELS[i];
    $('lvNo').textContent = '第 ' + lv.id + ' 关';
    $('lvName').textContent = lv.name;
    $('lvSub').textContent = lv.subtitle || '';
    var badge = $('lvBadge');
    badge.textContent = lv.type === 'obstacle' ? '障碍关' : '常规关';
    badge.className = 'badge ' + (lv.type === 'obstacle' ? 'obstacle' : 'normal');

    buildLayerSwitch(lv);
    buildLegend(lv);
    document.documentElement.style.setProperty('--ar', lv.W + ' / ' + lv.H);
    refreshHUD();
    show('game');
    if (itemId) {
      var it0 = MC.itemById(itemId);
      if (it0) setTimeout(function () { toast('已装备 ' + it0.seal + ' ' + it0.name + '：' + it0.desc); }, 420);
    }
    try {
      if (!localStorage.getItem('xmhx.help')) {
        localStorage.setItem('xmhx.help', '1');
        setTimeout(showHelp, 260);
      }
    } catch (e) {}
  }

  /* ---------------- 道具 ---------------- */

  function inventory() { return save.items || (save.items = {}); }

  function itemCount(id) { return inventory()[id] || 0; }

  function consumeItem(id) {
    var inv = inventory();
    if (!inv[id]) return;
    inv[id]--;
    if (inv[id] <= 0) delete inv[id];
    persist();
  }

  function addItem(id) {
    var inv = inventory();
    var total = 0;
    for (var k in inv) total += inv[k];
    if (total >= 5) return false;
    inv[id] = (inv[id] || 0) + 1;
    persist();
    return true;
  }

  function renderInventory() {
    var box = $('inventory');
    var inv = inventory();
    var ids = Object.keys(inv).filter(function (id) { return inv[id] > 0 && MC.itemById(id); });
    if (!ids.length) { box.innerHTML = ''; return; }
    box.innerHTML = ids.map(function (id) {
      var it = MC.itemById(id);
      return '<span class="inv-chip"><span class="seal">' + it.seal + '</span><b>' +
        it.name + '</b> ×' + inv[id] + '</span>';
    }).join('');
  }

  /** 点关卡：先让玩家选带不带道具 */
  function requestStart(i) {
    if (!levelUnlocked(i)) { toast('先通关上一关'); return; }
    var lv = LEVELS[i];
    var inv = inventory();
    var usable = MC.ITEMS.filter(function (it) {
      return inv[it.id] > 0 && (lv.itemBan || []).indexOf(it.id) < 0;
    });
    if (!usable.length) { startLevel(i, null); return; }
    showItemPicker(i, usable);
  }

  function showItemPicker(i, usable) {
    var lv = LEVELS[i];
    var ov = $('overlay');
    var cards = usable.map(function (it) {
      return '<button class="item-card" data-id="' + it.id + '">' +
        '<span class="seal">' + it.seal + '</span>' +
        '<span style="flex:1"><span class="nm">' + it.name + '</span>' +
        '<span class="ds">' + it.desc + '</span></span>' +
        '<span class="ct">×' + itemCount(it.id) + '</span></button>';
    }).join('');
    ov.innerHTML =
      '<div class="card wide">' +
      '<div class="res-title">第 ' + lv.id + ' 关 · 携带道具</div>' +
      '<div class="res-sub">每关最多带 1 件，装备即消耗</div>' +
      '<div class="item-grid">' + cards + '</div>' +
      '<div class="res-btns"><button data-none="1">不带道具，直接开始</button></div>' +
      '</div>';
    ov.classList.remove('hidden');
    ov.querySelectorAll('.item-card').forEach(function (b) {
      b.onclick = function () {
        ov.classList.add('hidden');
        startLevel(i, b.getAttribute('data-id'));
      };
    });
    ov.querySelector('[data-none]').onclick = function () {
      ov.classList.add('hidden');
      startLevel(i, null);
    };
  }

  /* ---------------- 无尽模式 ---------------- */

  function renderArenaEntry() {
    var box = $('arenaEntry');
    if (!box) return;
    if (!LEVELS.length) { box.innerHTML = ''; return; }
    var allCleared = LEVELS.every(function (lv) { return !!save.cleared[lv.id]; });
    if (!allCleared && !ALL_UNLOCK) {
      var done = LEVELS.filter(function (lv) { return !!save.cleared[lv.id]; }).length;
      box.innerHTML = '<div class="locked-note">无尽模式 · 通关全部 ' + LEVELS.length +
        ' 关后解锁（' + done + ' / ' + LEVELS.length + '）</div>';
      return;
    }
    var best = save.arenaBest || { score: 0, level: 0 };
    box.innerHTML = '<button class="arena-btn"><span class="arena-badge">无尽</span>无尽模式' +
      '<span class="sub">最高 ' + (best.level || 0) + ' 街 · ' + (best.score || 0) + ' 分</span></button>';
    box.querySelector('.arena-btn').onclick = function () { startArena(); };
  }

  function startArena() {
    S.mode = 'arena';
    AR = { seed: (Math.random() * 1e9) | 0, n: 1, D: 0, total: 0, stock: [], over: false };
    arenaLevel();
  }

  function arenaLevel() {
    var lv = MC.Arena.generate(AR.seed, AR.n);
    if (!lv) { AR.seed = (Math.random() * 1e9) | 0; return arenaLevel(); }
    var useItem = AR.equipped || null;
    AR.equipped = null;
    if (useItem) consumeItem(useItem);
    S.game = new MC.Game(lv, useItem ? MC.itemToOpts(useItem) : {});
    S.item = useItem;
    S.idx = -1;
    S.layer = 0;
    S.hint = [];
    S.hover = null;
    S.cursor = null;
    S.eraseMode = false;
    $('lvNo').textContent = '第 ' + AR.n + ' 街';
    $('lvName').textContent = '余额 ' + AR.D;
    $('lvSub').textContent = '一条命 · 余额转负即结束 · 配额 ' + MC.Arena.quota(lv, AR.n);
    var badge = $('lvBadge');
    badge.textContent = '无尽模式';
    badge.className = 'badge';
    buildLayerSwitch(lv);
    buildLegend(lv);
    document.documentElement.style.setProperty('--ar', lv.W + ' / ' + lv.H);
    refreshHUD();
    show('game');
  }

  function buildLayerSwitch(lv) {
    var box = $('layerSwitch');
    box.innerHTML = '';
    if (lv.L <= 1) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    for (var z = 0; z < lv.L; z++) {
      (function (zz) {
        var b = document.createElement('button');
        b.textContent = (lv.layers[zz].name || (zz + 1) + ' 层');
        if (zz === S.layer) b.className = 'on';
        b.onclick = function () { setLayer(zz); };
        box.appendChild(b);
      })(z);
    }
  }

  function setLayer(z) {
    S.layer = z;
    var btns = $('layerSwitch').children;
    for (var i = 0; i < btns.length; i++) btns[i].className = (i === z ? 'on' : '');
    S.dirty = true;
  }

  function buildLegend(lv) {
    var has = { narrow: false, oneway: false, transfer: false, fog: false };
    for (var i = 0; i < lv.n; i++) {
      var t = lv.type_[i];
      if (t === MC.T.NARROW) has.narrow = true;
      if (t === MC.T.ONEWAY) has.oneway = true;
      if (t === MC.T.TRANSFER) has.transfer = true;
    }
    if (lv.fogCount) has.fog = true;

    var rows = [
      '<div><span class="sw gr"></span>码头</div>',
      '<div><span class="sw am">A</span>商铺（数字为权重）</div>',
      '<div><span class="sw cy"></span>航路</div>',
      '<div><span class="sw gy"></span>障碍</div>'
    ];
    if (has.narrow) rows.push('<div><span class="sw pu">2</span>窄巷（每格 2 航材）</div>');
    if (has.oneway) rows.push('<div><span class="sw rd">▶</span>单向格（只能顺箭头过）</div>');
    if (has.transfer) rows.push('<div><span class="sw bl">◎</span>中转站（换层）</div>');
    if (has.fog) rows.push('<div><span class="sw am">?</span>未知权重（点它侦察，花 1 航材）</div>');
    $('legend').innerHTML = rows.join('');
  }

  /* ---------------- HUD ---------------- */

  function refreshHUD() {
    var g = S.game;
    if (!g) return;
    var lv = g.lv;
    var sc = g.score();
    var th = g.thresholds();
    var isArena = (S.mode === 'arena' && AR);
    var target = isArena ? MC.Arena.quota(lv, AR.n) : th.pass;
    var barMax = Math.max(1, target * 1.35, th.three * 1.06, sc * 1.06);

    $('scoreVal').textContent = sc;
    $('scoreVal').style.color = sc < 0 ? '#e0555a' : '';
    if (S.lastScore !== sc) {
      S.lastScore = sc;
      var scEl = $('scoreVal');
      scEl.classList.remove('bump');
      void scEl.offsetWidth;
      scEl.classList.add('bump');
    }
    $('targetVal').textContent = target;
    $('scoreBar').style.width = Math.min(100, Math.max(0, sc / barMax * 100)) + '%';
    $('mkPass').style.left = (target / barMax * 100) + '%';
    $('mkTwo').style.left = isArena ? '0' : (th.two / barMax * 100) + '%';
    $('mkThree').style.left = isArena ? '0' : (th.three / barMax * 100) + '%';
    $('mkTwo').style.display = isArena ? 'none' : '';
    $('mkThree').style.display = isArena ? 'none' : '';

    $('budgetVal').textContent = Math.max(0, g.remaining);
    $('budgetMax').textContent = lv.budget + g.spareTotal;
    var totalB = lv.budget + g.spareTotal;
    $('budgetBar').style.width = Math.max(0, Math.min(1, g.remaining / totalB) * 100) + '%';

    // 已装备道具
    var ib = $('itemBlock'), ii = $('itemInfo');
    var it = S.item ? MC.itemById(S.item) : null;
    if (it) {
      var live = '';
      if (S.item === 'hammer') {
        live = g.hammerLeft > 0 ? '剩 ' + g.hammerLeft + ' 次 · 点任意障碍即可敲掉'
                                : '已用完';
      } else if (S.item === 'pearl') {
        live = g.eff.collapseShield > 0 ? '还能挡 1 次塌方' : '已挡过一次塌方';
      } else if (S.item === 'spare') {
        live = '剩余 ' + g.spareLeft + ' / ' + g.spareTotal + ' 格不扣分航材';
      } else if (S.item === 'lantern') {
        live = '本关隐藏权重已揭示';
      }
      ii.innerHTML =
        '<span class="seal">' + it.seal + '</span>' +
        '<div><span class="nm">' + it.name + '</span>' +
        '<span class="ds">' + it.desc + '</span>' +
        (live ? '<span class="live">' + live + '</span>' : '') +
        '</div>';
      ib.classList.remove('hidden');
      ib.classList.toggle('used',
        (S.item === 'hammer' && g.hammerLeft <= 0) ||
        (S.item === 'pearl' && g.eff.collapseShield <= 0));
    } else {
      ib.classList.add('hidden');
    }

    var parts = g.scoreParts();
    $('scoreParts').innerHTML =
      '商铺 <b style="color:#e8a33d">+' + parts.base + '</b> · 消耗 <b style="color:#7fb4ff">' +
      parts.eff + '</b>' +
      (parts.all ? ' · 全连 <b style="color:#e8a33d">+' + parts.all + '</b>' : '') +
      ' · ' + parts.shops + '/' + parts.totalShops + ' 家';
    if (S.mode === 'arena' && AR) {
      $('scoreParts').innerHTML += ' · 余额 <b style="color:#35e0d6">' + AR.D + '</b>';
    }
    // 窄屏把“返工券”面板藏了，就在这一行里补上
    if (lv.tickets !== Infinity && window.matchMedia('(max-width: 860px)').matches) {
      var left2 = Math.max(0, lv.tickets - g.ticketsUsed);
      $('scoreParts').innerHTML += ' · 返工券 <b>' + left2 + '</b>';
    }

    // 商铺列表
    var list = $('shopList');
    list.innerHTML = '';
    lv.shops.forEach(function (s) {
      var on = !!g.paved[s.idx];
      var w = g.weightOf(s.idx);
      var row = document.createElement('div');
      row.className = 'shop-row' + (on ? ' on' : '');
      row.innerHTML =
        '<span class="shop-chip">' + s.id + '</span>' +
        '<span class="val">' + (w < 0 ? '?' : w + ' 分') + '</span>' +
        '<span class="dot"></span>';
      list.appendChild(row);
    });

    // 返工券
    var tr = $('ticketRow');
    tr.innerHTML = '';
    if (lv.tickets === Infinity) {
      tr.innerHTML = '<span class="tk inf">∞ 无限撤销</span>';
      $('ticketNote').textContent = '常规关：撤销全额退还航材';
    } else {
      var left = Math.max(0, lv.tickets - g.ticketsUsed);
      for (var i = 0; i < lv.tickets; i++) {
        var d = document.createElement('span');
        d.className = 'tk' + (i < left ? ' on' : '');
        tr.appendChild(d);
      }
      $('ticketNote').textContent = left > 0
        ? '还剩 ' + left + ' 次免费撤销'
        : '券已用完：撤销不再退还航材';
    }
  }

  /* ---------------- 结算 ---------------- */

  function settle() {
    if (S.mode === 'arena' && AR) return settleArena();
    var g = S.game, lv = g.lv;
    var sc = g.score(), stars = g.stars(sc), th = g.thresholds();
    var parts = g.scoreParts();

    var firstClear = stars > 0 && !save.cleared[lv.id];
    if (stars > 0) {
      if (!save.cleared[lv.id] || save.cleared[lv.id] < stars) save.cleared[lv.id] = stars;
      save.attempts[lv.id] = 0;      // 通关了，返工券惩罚清零
      persist();
    }
    S.newItem = null;
    if (firstClear) {
      var clearedCount = Object.keys(save.cleared).length;
      var drop = MC.randomDrop(clearedCount, Math.random);
      if (drop && addItem(drop)) S.newItem = MC.itemById(drop);
    }
    if (!save.best[lv.id] || save.best[lv.id] < sc) { save.best[lv.id] = sc; persist(); }

    var passed = stars > 0;
    if (passed) {
      for (var si = 0; si < stars; si++) {
        (function (k) { setTimeout(function () { MC.Audio.star(k); }, 200 + k * 150); })(si);
      }
    } else {
      MC.Audio.fail();
    }
    var next = S.idx + 1 < LEVELS.length ? S.idx + 1 : -1;

    var starsHtml = '';
    for (var i = 0; i < 3; i++) starsHtml += i < stars ? '<b>★</b>' : '<i>★</i>';

    var ov = $('overlay');
    ov.innerHTML =
      '<div class="card">' +
      '<div class="res-title">' + (passed ? '通 关' : '未 达 标') + '</div>' +
      '<div class="res-stars">' + starsHtml + '</div>' +
      '<div class="res-score">' + sc + '</div>' +
      '<div class="res-sub">通关线 ' + th.pass + ' · 二星 ' + th.two + ' · 三星 ' + th.three + '</div>' +
      '<div class="res-break">' +
      '<span>商铺 <b>' + parts.base + '</b></span>' +
      '<span>消耗 <b>' + parts.eff + '</b></span>' +
      '<span>全连 <b>' + parts.all + '</b></span>' +
      '</div>' +
      (S.newItem ? '<div class="res-sub" style="color:#e8a33d;margin-top:10px">获得道具：' +
        S.newItem.seal + ' ' + S.newItem.name + '　' + S.newItem.desc + '</div>' : '') +
      '<div class="res-btns">' +
      '<button data-r="back">返回</button>' +
      '<button data-r="retry">重玩</button>' +
      (passed && next >= 0 ? '<button class="primary" data-r="next">下一关</button>' :
        (passed ? '<button class="primary" data-r="back">完成</button>' : '')) +
      '</div>' +
      '</div>';
    ov.classList.remove('hidden');
    ov.querySelectorAll('[data-r]').forEach(function (b) {
      b.onclick = function () {
        var r = b.getAttribute('data-r');
        ov.classList.add('hidden');
        if (r === 'retry') requestStart(S.idx);
        else if (r === 'next') requestStart(next);
        else backToMenu();
      };
    });
    S.newItem = null;
  }

  /* ---------------- 无尽模式结算 ---------------- */

  function settleArena() {
    var g = S.game, lv = g.lv;
    var s = g.score();
    var t = MC.Arena.quota(lv, AR.n);
    AR.D += s - t;
    AR.total += s;
    if (AR.D < 0) { showArenaEnd(); return; }
    var rnd = MC.Arena.mulberry32(AR.seed + AR.n * 977);
    AR.stock = MC.Arena.shopStock(rnd, lv).map(function (x) {
      return { id: x.id, price: x.price, sold: false };
    });
    showArenaShop(s, t);
  }

  function showArenaShop(s, t) {
    var ov = $('overlay');
    var items = AR.stock.map(function (it, i) {
      var info = MC.itemById(it.id);
      var poor = !it.sold && AR.D < it.price;
      return '<div class="shop-item' + (it.sold ? ' sold' : '') + (poor ? ' poor' : '') + '" data-i="' + i + '">' +
        '<span class="seal">' + info.seal + '</span>' +
        '<span class="nm">' + info.name + '</span>' +
        '<span class="pr">' + (it.sold ? '已售出' : it.price + ' 分') + '</span></div>';
    }).join('');

    // 背包：本局买到、还没用掉的道具，点一下装备给下一条街
    var inv = inventory();
    var bag = Object.keys(inv).filter(function (id) { return inv[id] > 0 && MC.itemById(id); });
    var bagHtml = bag.length
      ? bag.map(function (id) {
          var it = MC.itemById(id);
          var on = AR.equipped === id;
          return '<button class="bag-item' + (on ? ' on' : '') + '" data-bag="' + id + '">' +
            '<span class="seal">' + it.seal + '</span>' +
            '<span class="nm">' + it.name + '</span>' +
            '<span class="ct">×' + inv[id] + '</span></button>';
        }).join('')
      : '<span class="bag-empty">背包是空的</span>';

    ov.innerHTML =
      '<div class="card wide">' +
      '<div class="res-title">第 ' + AR.n + ' 街 · 过关</div>' +
      '<div class="res-score">' + s + '</div>' +
      '<div class="res-sub">本街配额 ' + t + ' · 余额 <b style="color:#35e0d6">' +
      (AR.D >= 0 ? '+' : '') + AR.D + '</b></div>' +
      '<div class="shop-row-items">' + items + '</div>' +
      '<div class="bal">余额就是钱包：买道具会掏空安全垫，后面的街更难扛</div>' +
      '<div class="bag-head">背包 <em>点一下装备给下一条街（只能带 1 件）</em>' +
      '<button class="mini-btn" data-codex="1">道具图鉴</button></div>' +
      '<div class="bag-row">' + bagHtml + '</div>' +
      '<div class="res-btns"><button class="primary" data-go="1">进入第 ' + (AR.n + 1) + ' 街</button></div>' +
      '</div>';
    ov.classList.remove('hidden');

    ov.querySelectorAll('.shop-item').forEach(function (el) {
      el.onclick = function () {
        var i = +el.getAttribute('data-i');
        var it = AR.stock[i];
        if (!it || it.sold) return;
        if (AR.D < it.price) { toast('余额不足', true); return; }
        AR.D -= it.price;
        it.sold = true;
        addItem(it.id);
        toast('买到 ' + MC.itemById(it.id).name + '（已进背包）');
        showArenaShop(s, t);
      };
    });
    ov.querySelectorAll('[data-bag]').forEach(function (el) {
      el.onclick = function () {
        var id = el.getAttribute('data-bag');
        AR.equipped = (AR.equipped === id) ? null : id;
        MC.Audio.click();
        showArenaShop(s, t);
      };
    });
    ov.querySelector('[data-codex]').onclick = function () { showCodex(true); };
    ov.querySelector('[data-go]').onclick = function () {
      ov.classList.add('hidden');
      AR.n++;
      arenaLevel();
    };
  }

  function showArenaEnd() {
    var ov = $('overlay');
    var best = save.arenaBest || { score: 0, level: 0 };
    var isBest = AR.total > (best.score || 0);
    if (isBest) { save.arenaBest = { score: AR.total, level: AR.n }; persist(); }
    ov.innerHTML =
      '<div class="card">' +
      '<div class="res-title">本 轮 结 束</div>' +
      '<div class="res-score">' + AR.total + '</div>' +
      '<div class="res-sub">倒在余额转负：第 ' + AR.n + ' 街' +
      (isBest ? '　·　新纪录！' : '') + '</div>' +
      '<div class="res-break">' +
      '<span>到达 <b>' + AR.n + '</b> 街</span>' +
      '<span>总分 <b>' + AR.total + '</b></span>' +
      '</div>' +
      '<div class="res-btns"><button class="primary" data-r="back">返回</button>' +
      '<button data-r="again">再来一轮</button></div>' +
      '</div>';
    ov.classList.remove('hidden');
    ov.querySelector('[data-r="back"]').onclick = function () { ov.classList.add('hidden'); backToMenu(); };
    ov.querySelector('[data-r="again"]').onclick = function () { ov.classList.add('hidden'); startArena(); };
  }

  /* ---------------- 屏幕切换 ---------------- */

  function show(name) {
    S.screen = name;
    $('menu').classList.toggle('active', name === 'menu');
    $('game').classList.toggle('active', name === 'game');
    if (name === 'menu') renderMenu();
    S.dirty = true;
  }

  function backToMenu() {
    $('overlay').classList.add('hidden');
    S.mode = 'story';
    AR = null;
    show('menu');
  }

  /* ---------------- 操作 ---------------- */

  /**
   * mode: 'place'  只铺（拖拽时用，压到已铺格不拆）
   *       'erase'  只拆
   *       'toggle' 单击切换（铺 / 拆）
   */
  function actOn(x, y, mode, silent) {
    var g = S.game, lv = g.lv;
    if (x < 0 || y < 0 || x >= lv.W || y >= lv.H) return;
    var i = MC.idxOf(lv, S.layer, y, x);
    // 拆障锤：点障碍直接敲掉
    if (mode !== 'erase' && g.hammerLeft && lv.type_[i] === MC.T.WALL) {
      if (g.useHammer(i)) { toast('拆障锤：障碍已清除'); S.dirty = true; refreshHUD(); }
      return;
    }
    // 点到航线上的格子 = 退回到这一格（保留它，后面的全拆掉）
    if (g.paved[i]) {
      if (g.truncate(i)) {
        pushFx('cut', i, 380);
        MC.Audio.truncate();
        if (!silent) toast('已退回到这一格');
        refreshHUD();
      }
      return;
    }
    if (mode === 'erase') return;
    // 迷雾：点未知商铺 = 侦察
    if (lv.hidden[i] && !g.revealed[i]) {
      if (g.scout(i)) { toast('侦察完成：' + g.lv.weight[i] + ' 分'); refreshHUD(); }
      else toast('航材不足，无法侦察', true);
      return;
    }
    if (g.place(i)) {
      var isShop = lv.type_[i] === MC.T.SHOP;
      pushFx('place', i, 340);
      if (isShop) { pushFx('connect', i, 560); MC.Audio.connect(); }
      else MC.Audio.place(g.path.length);
      refreshHUD();
      if (g.lastEvent === 'collapse') onCollapse();
      else if (g.lastEvent === 'shield') onShield();
    } else {
      if (!silent) {
        if (g.remaining < g.costOf(i)) toast('航材不足', true);
        else toast('只能接在航线末端', true);
      }
    }
  }

  function onCollapse() {
    S.game.lastEvent = null;
    shake(14, 520);
    MC.Audio.collapse();
    var ev = S.game.events[S.game.events.length - 1];
    if (ev && ev.cells) ev.cells.forEach(function (i) { pushFx('cut', i, 500); });
    toast('⚠ 塌方！部分航路被埋，航材损失', true);
    refreshHUD();
  }

  function onShield() {
    S.game.lastEvent = null;
    MC.Audio.connect();
    toast('定风珠生效：这次塌方被挡下了');
    refreshHUD();
  }

  /* 鼠标/触摸位置 → 格子 */
  function cellFromEvent(ev) {
    var L = rd && rd.L;
    if (!L) return null;
    var r = canvas.getBoundingClientRect();
    return rd.cellAt(L, ev.clientX - r.left, ev.clientY - r.top, S.game.lv);
  }

  /* 两次采样之间补齐格子：必须是一步一格的四连通序列 */
  function fillLine(a, b, fn) {
    var dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    var sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
    var err = dx - dy, x = a.x, y = a.y, guard = 0;
    while (guard++ < 800) {
      if (x === b.x && y === b.y) break;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      else if (e2 < dx) { err += dx; y += sy; }
      fn(x, y);
    }
  }

  /* ---------------- 输入 ---------------- */

  function bindInput() {
    canvas.addEventListener('pointerdown', function (ev) {
      if (!S.game) return;
      MC.Audio.unlock();
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 合成事件没有真实指针 */ }
      var c = cellFromEvent(ev);
      if (!c) return;
      S.dragging = true;
      S.moved = false;
      S.lastCell = c;
      S.hover = c;
      var erase = S.eraseMode || ev.button === 2;
      S.game.beginStroke();
      S.downCell = c;
      S.downPaved = !!S.game.paved[MC.idxOf(S.game.lv, S.layer, c.y, c.x)];
      if (erase) actOn(c.x, c.y, 'erase');
      else if (!S.downPaved) actOn(c.x, c.y, 'place');
      S.dirty = true;
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!S.game) return;
      var c = cellFromEvent(ev);
      if (!c) { S.hover = null; return; }
      S.hover = c;
      S.dirty = true;
      if (!S.dragging || !S.lastCell) return;
      if (c.x !== S.lastCell.x || c.y !== S.lastCell.y) S.moved = true;
      var erase = S.eraseMode || ev.buttons === 2;
      fillLine(S.lastCell, c, function (x, y) { actOn(x, y, erase ? 'erase' : 'place', true); });
      S.lastCell = c;
    });

    function endDrag(ev) {
      if (!S.dragging) return;
      // 单击（没拖动）落在一个已铺格上 = 拆掉它
      if (!S.moved && !S.eraseMode && S.downPaved && S.downCell && S.game) {
        actOn(S.downCell.x, S.downCell.y, 'toggle');
      }
      S.dragging = false;
      if (S.game) S.game.endStroke();
      S.lastCell = null;
      S.downCell = null;
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', function () { if (!S.dragging) S.hover = null; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 键盘
    window.addEventListener('keydown', function (ev) {
      if (S.screen !== 'game' || !S.game) {
        if (ev.key === 'Escape') backToMenu();
        return;
      }
      var g = S.game, lv = g.lv;
      var k = ev.key;
      var cur = S.cursor || { x: MC.xOf(lv, lv.dock), y: MC.yOf(lv, lv.dock) };

      if (k === 'ArrowUp' || k === 'w' || k === 'W') { cur.y--; }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { cur.y++; }
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { cur.x--; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { cur.x++; }
      else if (k === ' ') {
        S.game.beginStroke();
        actOn(cur.x, cur.y, S.eraseMode ? 'erase' : 'toggle');
        S.game.endStroke();
        ev.preventDefault();
      }
      else if (k === 'z' || k === 'Z') { doUndo(); }
      else if (k === 'r' || k === 'R') { doRestart(); }
      else if (k === 'h' || k === 'H') { doHint(); }
      else if (k === 'Enter') { settle(); }
      else if (k === 'Escape') { backToMenu(); }
      else if (k === 'Tab') { ev.preventDefault(); setLayer((S.layer + 1) % lv.L); }
      else if (/^[1-9]$/.test(k)) { var z = parseInt(k, 10) - 1; if (z < lv.L) setLayer(z); }
      else return;

      cur.x = Math.max(0, Math.min(lv.W - 1, cur.x));
      cur.y = Math.max(0, Math.min(lv.H - 1, cur.y));
      S.cursor = cur;
      S.hover = cur;
      S.dirty = true;
    });

    // 按钮
    document.querySelectorAll('.actions button').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-act');
        if (a === 'undo') doUndo();
        else if (a === 'restart') doRestart();
        else if (a === 'hint') doHint();
        else if (a === 'settle') settle();
        else if (a === 'erase') {
          S.eraseMode = !S.eraseMode;
          b.classList.toggle('on', S.eraseMode);
        }
      };
    });

    $('btnBack').onclick = backToMenu;
    $('btnHelp').onclick = showHelp;
    if ($('btnCodex')) $('btnCodex').onclick = showCodex;
  }

  var HELP_HTML =
    '<div class="card wide help-card">' +
    '<div class="help-body">' +
    '<h2>怎么玩</h2>' +
    '<p>从码头出发，铺一条<b>不断开的航线</b>，把沿途的商铺接进来。' +
    '航线只能从末端继续延伸，不能分叉；绕得越远，扣的航材越多。</p>' +
    '<h3>操作</h3>' +
    '<ul>' +
    '<li><b>拖拽</b>从末端往前铺；<b>右键拖</b>往回退</li>' +
    '<li><b>点航线上任意一格</b> = 退回到那一格，它后面的全部拆掉</li>' +
    '<li><span class="kbd">Z</span> 撤销最近一笔（退航材）；<span class="kbd">R</span> 重开（耗 1 张返工券）</li>' +
    '<li>键盘：<span class="kbd">WASD</span> 移动、<span class="kbd">空格</span> 铺、<span class="kbd">H</span> 提示、<span class="kbd">⏎</span> 结算</li>' +
    '<li>多层关卡用 <span class="kbd">Tab</span> 或顶部按钮换层</li>' +
    '</ul>' +
    '<h3>计分</h3>' +
    '<div class="formula">得分 = 接到的商铺权重和 − 2 × 已用航材 ＋ 全连奖励<br>' +
    '每多铺一格就少 2 分：绕远路去接一家小铺，可能是亏本买卖。</div>' +
    '<h3>星级</h3>' +
    '<p>每关都有一个理论最高分 Opt，门槛按 Opt 的比例定：三星 α、二星 α−0.10、通关 α−0.20。' +
    '分数可以是负的——先算清值不值得再走。</p>' +
    '<h3>地形</h3>' +
    '<ul>' +
    '<li><b>窄巷 2/3</b>：进这格要花 2~3 航材</li>' +
    '<li><b>单向格</b>：只能顺箭头方向通过，回头路不存在</li>' +
    '<li><b>中转站</b>：只能在这里上下层</li>' +
    '<li><b>迷雾 ?</b>：权重未知，点它花 1 航材侦察</li>' +
    '<li><b>塌方</b>：永久改变地形，撤销也救不回来</li>' +
    '</ul>' +
    '<h3>返工券</h3>' +
    '<p>撤销会退还航材，但每次消耗一张券；券用完后撤销仍能撤，<b>航材不退</b>。直接拆除永远不退航材。</p>' +
    '</div>' +
    '<div class="res-btns"><button class="primary" data-close="1">知道了</button></div>' +
    '</div>';

  function showHelp() {
    var ov = $('overlay');
    ov.innerHTML = HELP_HTML;
    ov.classList.remove('hidden');
    ov.querySelector('[data-close]').onclick = function () {
      ov.classList.add('hidden');
      try { localStorage.setItem('xmhx.help', '1'); } catch (e) {}
    };
  }

  /* ---------------- 道具图鉴 ---------------- */

  function showCodex() {
    var rows = MC.ITEMS.slice().sort(function (a, b) { return a.unlock - b.unlock; }).map(function (it) {
      return '<div class="codex-row">' +
        '<span class="seal">' + it.seal + '</span>' +
        '<div class="cx-txt"><b>' + it.name + '</b>' +
        '<span class="cx-desc">' + it.desc + '</span>' +
        '<span class="cx-detail">' + it.detail + '</span></div>' +
        '<span class="cx-unlock">' + (it.unlock <= 1 ? '初始' : '通关第 ' + it.unlock + ' 关后') + '</span>' +
        '</div>';
    }).join('');
    var box = $('codex');
    box.innerHTML =
      '<div class="card wide help-card">' +
      '<div class="help-body">' +
      '<h2>道具图鉴</h2>' +
      '<p>主线每通关一关随机掉 1 件，库存上限 5；每关最多带 1 件，装备即消耗、整关生效。</p>' +
      '<div class="codex-list">' + rows + '</div>' +
      '</div>' +
      '<div class="res-btns"><button class="primary" data-close="1">知道了</button></div>' +
      '</div>';
    box.classList.remove('hidden');
    box.querySelector('[data-close]').onclick = function () { box.classList.add('hidden'); };
  }

  function doUndo() {
    var g = S.game;
    if (!g) return;
    if (!g.history.length) { toast('没有可撤销的操作'); return; }
    var before = g.remaining;
    var tipBefore = g.tip();
    g.undo();
    pushFx('cut', tipBefore, 380);
    MC.Audio.undo();
    if (g.remaining === before) toast('返工券已用完：撤销不退还航材', true);
    refreshHUD();
  }

  function doRestart() {
    var g = S.game;
    if (!g) return;
    if (S.mode === 'arena') { toast('无尽模式一条命，不能重开', true); return; }
    var lv = g.lv;
    var penalty = save.attempts[lv.id] || 0;
    var reroll = (S.item === 'reroll');   // 重掷令：重开不消耗返工券

    if (lv.tickets !== Infinity && !reroll) {
      if (lv.tickets - penalty <= 0) {
        toast('返工券已用完，不能重开（只能结算或返回）', true);
        return;
      }
      penalty++;
      save.attempts[lv.id] = penalty;
      persist();
    }
    startLevel(S.idx, reroll ? 'reroll' : null, false, penalty);
    toast(reroll ? '重掷令：重开不消耗返工券' : '已重开（消耗 1 张返工券）');
  }

  function doHint() {
    var g = S.game;
    if (!g) return;
    var cells = g.useHint(3);
    if (!cells.length) { toast(g.hintLeft <= 0 ? '提示次数已用完' : '跟着最优路线走，没有更多提示'); return; }
    S.hint = cells;
    refreshHUD();
    clearTimeout(S.hintTimer);
    S.hintTimer = setTimeout(function () { S.hint = []; S.dirty = true; }, 3000);
    toast('高亮的是最优航线的下一段');
  }

  /* ---------------- 提示条 ---------------- */

  var toastTimer = 0;
  function toast(msg, warn) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (warn ? ' warn' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2200);
  }

  /* ---------------- 渲染循环 ---------------- */

  function loop(now) {
    if (S.screen === 'game' && S.game) {
      if (S.fx.length) {
        S.fx = S.fx.filter(function (f) { return now - f.t0 < f.dur; });
      }
      rd.draw(S.game, {
        layer: S.layer,
        hover: S.hover,
        hint: S.hint,
        t: now,
        fx: S.fx,
        shake: S.shake
      });
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- 启动 ---------------- */

  var ALL_UNLOCK = /[?&]unlock=1/.test(location.search);

  function boot() {
    rd = new MC.Renderer(canvas);
    window.__XM.rd = rd;
    if (/[?&]reset=1/.test(location.search)) {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      save = loadSave();
    }
    var ok = initLevels();
    bindInput();
    // 调试：?give=1 发一套道具
    if (/[?&]give=1/.test(location.search)) {
      var inv0 = inventory();
      ['rush', 'veteran', 'reroll', 'lantern', 'pearl', 'spare', 'relief', 'hammer'].forEach(function (id) {
        inv0[id] = (inv0[id] || 0) + 1;
      });
      persist();
    }
    renderMenu();
    if (!ok) {
      $('menuHint').textContent = '关卡数据尚未生成：请先运行 tools/build_levels.js';
    }
    requestAnimationFrame(loop);

    var m = /[?&]level=(\d+)/.exec(location.search);
    if (m && ok) {
      var idx = Math.max(0, Math.min(LEVELS.length - 1, parseInt(m[1], 10) - 1));
      startLevel(idx);
    }
    if (/[?&]arena=1/.test(location.search) && ok) startArena();

    // 调试：把布局尺寸写进标题，便于无头浏览器抓取
    if (/[?&]debug=1/.test(location.search)) {
      setTimeout(function () {
        var st = document.getElementById('stage');
        var bw = document.getElementById('boardWrap');
        document.title = 'MW=' + window.innerWidth +
          ' DW=' + document.documentElement.clientWidth +
          ' stage=' + st.clientWidth + 'x' + st.clientHeight +
          ' wrap=' + bw.clientWidth + 'x' + bw.clientHeight +
          ' cv=' + canvas.clientWidth + 'x' + canvas.clientHeight;
      }, 500);
    }
  }

  // 供调试
  window.__XM = { S: S, startLevel: startLevel, save: save };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
