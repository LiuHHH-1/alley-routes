/* =============================================================
 * 巷陌航线 —— 道具系统 items.js
 * 设计原则：道具降低挫败感，不降低难度。
 * 5 件 Δ=0（只给容错 / 信息），3 件 Δ≤4%（≈ 星级带宽 0.10·Opt 的 40%）
 * ============================================================= */
(function (root) {
  'use strict';
  var MC = root.MC || (root.MC = {});

  /**
   * seal：用单个汉字当图标（比 emoji 稳，任何中文字体都能渲染）
   * unlock：第几关通关后进入随机池
   * delta：对分数的期望增益上限（占 Opt 的比例），仅用于设计说明
   */
  var ITEMS = [
    {
      id: 'rush', name: '加急符', seal: '急', unlock: 3, delta: 0,
      desc: '本关返工券 +2', detail: '容错类：多两次免费撤销，不给你多一分。'
    },
    {
      id: 'veteran', name: '老马识途', seal: '马', unlock: 7, delta: 0,
      desc: '本关撤销无限次', detail: '容错类：返工券归零也随便试，适合障碍关。'
    },
    {
      id: 'reroll', name: '重掷令', seal: '掷', unlock: 5, delta: 0,
      desc: '重开本关不消耗返工券，道具也不消耗',
      detail: '元类：打坏了直接重来，券和道具都不白花。'
    },
    {
      id: 'lantern', name: '探路灯', seal: '灯', unlock: 9, delta: 0,
      desc: '揭示 3 家商铺权重（不足则全揭）', detail: '信息类：只减少猜测，不改变结构。'
    },
    {
      id: 'pearl', name: '定风珠', seal: '珠', unlock: 11, delta: 0,
      desc: '免疫本关第一次塌方', detail: '元类：塌方不埋路、不扣航材。'
    },
    {
      id: 'spare', name: '备用仓', seal: '仓', unlock: 4, delta: 0.04,
      desc: '额外 3 格航材，这 3 格不扣分', detail: '资源类：给的只是“路”，不是“分”。'
    },
    {
      id: 'relief', name: '减负令', seal: '负', unlock: 6, delta: 0.04,
      desc: '窄巷按普通格计价', detail: '规则类：把 2~3 航材的窄巷打折成 1。'
    },
    {
      id: 'hammer', name: '拆障锤', seal: '锤', unlock: 6, delta: 0.04,
      desc: '可敲掉 1 格障碍', detail: '几何类：点一下任意障碍，它变成空地。'
    }
  ];

  var BY_ID = {};
  ITEMS.forEach(function (it) { BY_ID[it.id] = it; });

  /** 把道具 id 转成 Game 的 opts */
  function toOpts(id) {
    switch (id) {
      case 'rush': return { ticketsBonus: 2 };
      case 'veteran': return { noTicket: true };
      case 'reroll': return { resetReturn: true };
      case 'lantern': return { revealAll: 3 };
      case 'pearl': return { shield: true };
      case 'spare': return { spare: true };
      case 'relief': return { narrowFree: true };
      case 'hammer': return { hammer: true };
      default: return {};
    }
  }

  /** 当前解锁的道具池（按已通关关卡数） */
  function pool(clearedCount) {
    return ITEMS.filter(function (it) { return clearedCount >= it.unlock; });
  }

  /** 通关后随机掉一个（可复现传入 rnd） */
  function randomDrop(clearedCount, rnd) {
    var p = pool(clearedCount);
    if (!p.length) return null;
    var k = Math.floor((rnd ? rnd() : Math.random()) * p.length);
    return p[Math.min(p.length - 1, k)].id;
  }

  MC.ITEMS = ITEMS;
  MC.itemById = function (id) { return BY_ID[id] || null; };
  MC.itemToOpts = toOpts;
  MC.itemPool = pool;
  MC.randomDrop = randomDrop;

  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
