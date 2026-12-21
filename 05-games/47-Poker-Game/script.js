/*
 * 扑克 · 五张抽牌(增强版)
 * 原版问题:
 *  - 界面全英文,外链 Google Fonts 与外链 favicon(国内不可达);
 *  - 难度选择不记忆、无任何成绩记录(无战绩、无最高筹码);
 *  - renderHands 里残留 `hideAi ? "" : ""` 恒空死代码;
 *  - suggestDiscards 的牌型判断分支冗余(cat>=6 已覆盖 7/8/9);
 *  - drawCard 在牌堆耗尽时会重建整副新牌,可能发出与场上重复的牌
 *    (实际一局最多用 18 张 < 52 永远不会触发,但逻辑本身是错的)。
 * 增强:
 *  - 三档难度(筹码/底注/提示/AI 强度),选择记忆在 localStorage;
 *  - 各难度单场最高筹码纪录(lf.poker.best.<diff>),刷新纪录 🎉 提示;
 *  - 累计战绩 胜/平/负(lf.poker.tally),显示在顶栏;
 *  - Web Audio 合成音效(发牌/换牌/胜/负),🔊 开关并记忆设置。
 * 牌型判定与比较逻辑沿用原版(已验证正确):A-5 车轮顺、kicker 逐位比较。
 */
(() => {
  "use strict";

  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  const RANK_VAL = {};
  RANKS.forEach((r, i) => { RANK_VAL[r] = i + 2; });

  const HAND_NAMES = [
    "高牌",
    "一对",
    "两对",
    "三条",
    "顺子",
    "同花",
    "葫芦",
    "四条",
    "同花顺",
    "皇家同花顺",
  ];

  const LEVELS = {
    easy:   { chips: 1000, ante: 10, hints: true,  ai: "weak",  showAiDiscard: true,  label: "简单" },
    medium: { chips: 500,  ante: 25, hints: false, ai: "solid", showAiDiscard: false, label: "中等" },
    hard:   { chips: 250,  ante: 50, hints: false, ai: "solid+", showAiDiscard: false, label: "困难" },
  };

  const KEY = "lf.poker";
  const bestKey = (d) => KEY + ".best." + d;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  let level = localStorage.getItem(KEY + ".diff");
  if (!LEVELS[level]) level = "easy";
  let soundOn = localStorage.getItem(KEY + ".sound") !== "0";
  const cfg = () => LEVELS[level];

  const loadTally = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY + ".tally")) || { w: 0, d: 0, l: 0 };
    } catch (e) {
      return { w: 0, d: 0, l: 0 };
    }
  };
  let tally = loadTally();

  /* ---------- 音效:Web Audio 合成,零外部文件 ---------- */
  let audioCtx = null;
  function beep(freq, dur, type, vol, slideTo) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* 无音频环境时静默 */ }
  }
  const sfx = {
    deal: () => beep(620, 0.05, "triangle", 0.04),
    draw: () => beep(300, 0.08, "triangle", 0.05, 520),
    win:  () => {
      beep(523, 0.09, "square", 0.05);
      setTimeout(() => beep(659, 0.09, "square", 0.05), 110);
      setTimeout(() => beep(784, 0.14, "square", 0.05), 220);
    },
    lose: () => beep(220, 0.3, "sawtooth", 0.06, 90),
  };

  /* ---------- 游戏状态 ---------- */
  const state = {
    chips: 1000,
    pot: 0,
    deck: [],
    player: [],
    ai: [],
    playerMarked: [],
    aiDiscarded: [],
    phase: "betting",   // betting | discard | showdown | handOver
    hideAi: true,
  };

  function createDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) deck.push({ suit, rank });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  // 一局最多发出 5+5+3+3 = 18 张,必小于 52,不会抽空
  function drawCard() {
    return state.deck.pop();
  }

  const isRed = (suit) => suit === "♥" || suit === "♦";

  function evaluateHand(hand) {
    const vals = hand.map((c) => RANK_VAL[c.rank]).sort((a, b) => b - a);
    const suits = hand.map((c) => c.suit);
    const counts = {};
    vals.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
    const byCount = Object.keys(counts)
      .map(Number)
      .sort((a, b) => counts[b] - counts[a] || b - a);
    const flush = suits.every((s) => s === suits[0]);

    let straight = false;
    let straightHigh = 0;
    const uniq = [...new Set(vals)].sort((a, b) => b - a);
    if (uniq.length === 5) {
      if (uniq[0] - uniq[4] === 4) {
        straight = true;
        straightHigh = uniq[0];
      } else if (uniq[0] === 14 && uniq[1] === 5 && uniq[2] === 4 && uniq[3] === 3 && uniq[4] === 2) {
        straight = true; // A-5-4-3-2 车轮顺
        straightHigh = 5;
      }
    }

    const c0 = counts[byCount[0]];
    const c1 = counts[byCount[1]] || 0;

    if (straight && flush) {
      const cat = straightHigh === 14 ? 9 : 8;
      return { cat, kickers: [straightHigh], name: HAND_NAMES[cat] };
    }
    if (c0 === 4) {
      return { cat: 7, kickers: [byCount[0], byCount[1]], name: HAND_NAMES[7] };
    }
    if (c0 === 3 && c1 === 2) {
      return { cat: 6, kickers: [byCount[0], byCount[1]], name: HAND_NAMES[6] };
    }
    if (flush) {
      return { cat: 5, kickers: vals.slice(), name: HAND_NAMES[5] };
    }
    if (straight) {
      return { cat: 4, kickers: [straightHigh], name: HAND_NAMES[4] };
    }
    if (c0 === 3) {
      const kick = byCount.filter((v) => v !== byCount[0]).sort((a, b) => b - a);
      return { cat: 3, kickers: [byCount[0], ...kick], name: HAND_NAMES[3] };
    }
    if (c0 === 2 && c1 === 2) {
      const pairs = byCount.filter((v) => counts[v] === 2).sort((a, b) => b - a);
      const kicker = byCount.find((v) => counts[v] === 1);
      return { cat: 2, kickers: [pairs[0], pairs[1], kicker], name: HAND_NAMES[2] };
    }
    if (c0 === 2) {
      const kick = byCount.filter((v) => v !== byCount[0]).sort((a, b) => b - a);
      return { cat: 1, kickers: [byCount[0], ...kick], name: HAND_NAMES[1] };
    }
    return { cat: 0, kickers: vals.slice(), name: HAND_NAMES[0] };
  }

  function compareHands(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    for (let i = 0; i < Math.max(a.kickers.length, b.kickers.length); i++) {
      const av = a.kickers[i] || 0;
      const bv = b.kickers[i] || 0;
      if (av !== bv) return av - bv;
    }
    return 0;
  }

  /* ---------- 渲染 ---------- */
  function cardEl(card, opts) {
    const d = document.createElement("div");
    if (opts.faceDown) {
      d.className = "card face-down";
      return d;
    }
    d.className = "card " + (isRed(card.suit) ? "red" : "black");
    if (opts.selectable) d.classList.add("selectable");
    if (opts.marked) d.classList.add("marked");
    d.innerHTML =
      '<span class="rank">' + card.rank + '</span><span class="suit">' + card.suit + "</span>";
    if (opts.onClick) d.addEventListener("click", opts.onClick);
    return d;
  }

  function renderHands() {
    const ah = $("#aiHand");
    const ph = $("#playerHand");
    ah.innerHTML = "";
    ph.innerHTML = "";

    state.ai.forEach((c, i) => {
      // 简单模式在弃牌阶段亮出 AI 打算弃掉的牌(金色标记),其余扣着
      const marked =
        cfg().showAiDiscard &&
        state.phase === "discard" &&
        state.aiDiscarded.includes(i);
      ah.appendChild(
        cardEl(c, {
          faceDown: state.hideAi && !marked,
          marked: marked,
        })
      );
    });

    state.player.forEach((c, i) => {
      const selectable = state.phase === "discard";
      ph.appendChild(
        cardEl(c, {
          selectable,
          marked: state.playerMarked.includes(i),
          onClick: selectable
            ? () => {
                togglePlayerMark(i);
              }
            : null,
        })
      );
    });

    if (state.phase === "showdown" || state.phase === "handOver") {
      $("#playerRank").textContent = "(" + evaluateHand(state.player).name + ")";
      $("#aiRank").textContent = "(" + evaluateHand(state.ai).name + ")";
    } else {
      $("#playerRank").textContent = "";
      $("#aiRank").textContent = "";
    }
  }

  function togglePlayerMark(i) {
    const idx = state.playerMarked.indexOf(i);
    if (idx >= 0) {
      state.playerMarked.splice(idx, 1);
    } else {
      if (state.playerMarked.length >= 3) {
        $("#statusText").textContent = "最多弃 3 张。";
        return;
      }
      state.playerMarked.push(i);
    }
    $("#statusText").textContent = "";
    renderHands();
  }

  function updateHud() {
    $("#chipCount").textContent =
      "筹码 " + state.chips + " · 战绩 " + tally.w + "胜" + tally.d + "平" + tally.l + "负";
    $("#anteDisplay").textContent = String(cfg().ante);
    $("#potDisplay").textContent = "底池 " + state.pot;
  }

  function refreshBest() {
    $$("[data-best]").forEach((el) => {
      const v = localStorage.getItem(bestKey(el.dataset.best));
      el.textContent = v ? "🏆 最高筹码 " + v : "尚无纪录";
    });
  }

  function setPhase(phase) {
    state.phase = phase;
    $("#betPanel").classList.toggle("hidden", phase !== "betting");
    $("#actionPanel").classList.toggle("hidden", phase !== "discard");
    $("#hintBtn").classList.toggle("hidden", !cfg().hints || phase !== "discard");
    $("#hintText").classList.add("hidden");
  }

  /* ---------- 弃牌策略 ---------- */
  // 玩家提示:顺子及以上不换;有对子/三条保留并换散牌;无对子弃 J 以下
  function suggestDiscards(hand) {
    const ev = evaluateHand(hand);
    if (ev.cat >= 4) return [];

    const vals = hand.map((c) => RANK_VAL[c.rank]);
    const counts = {};
    vals.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
    const keep = new Set();
    Object.keys(counts).forEach((v) => {
      if (counts[v] >= 2) keep.add(Number(v));
    });

    const indices = [];
    hand.forEach((c, i) => {
      const v = RANK_VAL[c.rank];
      if (keep.size && !keep.has(v)) indices.push(i);
      else if (!keep.size && v < 11) indices.push(i);
    });
    return indices.slice(0, 3);
  }

  function aiChooseDiscards(hand, mode) {
    const ev = evaluateHand(hand);
    if (mode === "solid+" && ev.cat >= 3) return [];
    if (ev.cat >= 4) return [];

    if (mode === "weak") {
      const counts = {};
      hand.forEach((c) => {
        const v = RANK_VAL[c.rank];
        counts[v] = (counts[v] || 0) + 1;
      });
      if (Object.values(counts).some((n) => n >= 2)) {
        return hand
          .map((c, i) => i)
          .filter((i) => counts[RANK_VAL[hand[i].rank]] === 1)
          .slice(0, 3);
      }
      return hand
        .map((c, i) => ({ i, v: RANK_VAL[c.rank] }))
        .sort((a, b) => a.v - b.v)
        .slice(0, 3)
        .map((x) => x.i);
    }

    return suggestDiscards(hand);
  }

  /* ---------- 流程 ---------- */
  function anteAndDeal() {
    const ante = cfg().ante;
    if (state.chips < ante) {
      showSessionOver();
      return;
    }
    state.chips -= ante;
    state.pot = ante * 2;
    state.deck = createDeck();
    state.player = [drawCard(), drawCard(), drawCard(), drawCard(), drawCard()];
    state.ai = [drawCard(), drawCard(), drawCard(), drawCard(), drawCard()];
    state.playerMarked = [];
    state.aiDiscarded = aiChooseDiscards(state.ai, cfg().ai);
    state.hideAi = true;
    updateHud();
    setPhase("discard");
    renderHands();
    sfx.deal();
    $("#statusText").textContent = "点击选择最多 3 张要换掉的牌。";
    $("#resultOverlay").classList.add("hidden");
  }

  function doDraw() {
    if (state.phase !== "discard") return;

    const keepPlayer = state.player.filter((_, i) => !state.playerMarked.includes(i));
    while (keepPlayer.length < 5) keepPlayer.push(drawCard());
    state.player = keepPlayer;
    state.playerMarked = [];

    const keepAi = state.ai.filter((_, i) => !state.aiDiscarded.includes(i));
    while (keepAi.length < 5) keepAi.push(drawCard());
    state.ai = keepAi;
    state.aiDiscarded = [];
    state.hideAi = false;

    setPhase("showdown");
    renderHands();
    sfx.draw();
    settle();
  }

  function settle() {
    const pr = evaluateHand(state.player);
    const ar = evaluateHand(state.ai);
    const cmp = compareHands(pr, ar);
    let title;
    let msg;
    if (cmp > 0) {
      state.chips += state.pot;
      tally.w++;
      title = "你赢了!";
      msg = "「" + pr.name + "」胜 AI 的「" + ar.name + "」,赢得 " + state.pot + " 筹码。";
      sfx.win();
    } else if (cmp < 0) {
      tally.l++;
      title = "AI 获胜";
      msg = "AI 的「" + ar.name + "」胜你的「" + pr.name + "」,损失 " + state.pot + " 筹码。";
      sfx.lose();
    } else {
      state.chips += Math.floor(state.pot / 2);
      tally.d++;
      title = "平局";
      msg = "双方都是「" + pr.name + "」,各自收回底注。";
    }
    localStorage.setItem(KEY + ".tally", JSON.stringify(tally));
    state.pot = 0;

    // 单场最高筹码纪录
    const prevBest = Number(localStorage.getItem(bestKey(level))) || 0;
    const isRecord = state.chips > prevBest && state.chips > LEVELS[level].chips;
    if (state.chips > prevBest) localStorage.setItem(bestKey(level), state.chips);
    if (isRecord) msg += " 🎉 新纪录!";

    updateHud();
    state.phase = "handOver";
    $("#resultTitle").textContent = title;
    $("#resultMsg").textContent = msg;
    $("#nextHandBtn").textContent =
      state.chips < cfg().ante ? "破产 · 重开一局" : "下一局";
    $("#resultOverlay").classList.remove("hidden");
  }

  function showSessionOver() {
    $("#resultTitle").textContent = "筹码耗尽";
    $("#resultMsg").textContent = "筹码不够下底注了,重开一局或换个难度。";
    $("#nextHandBtn").textContent = "重开一局";
    $("#resultOverlay").classList.remove("hidden");
    setPhase("betting");
  }

  function startGame(lv) {
    level = lv;
    localStorage.setItem(KEY + ".diff", lv);
    state.chips = cfg().chips;
    state.pot = 0;
    state.player = [];
    state.ai = [];
    state.playerMarked = [];
    state.aiDiscarded = [];
    state.hideAi = true;
    $("#levelBadge").textContent = cfg().label;
    $("#levelScreen").classList.add("hidden");
    $("#gameScreen").classList.remove("hidden");
    $("#resultOverlay").classList.add("hidden");
    setPhase("betting");
    updateHud();
    renderHands();
    $("#statusText").textContent = "下底注开始一局。";
  }

  function goToLevelScreen() {
    $("#gameScreen").classList.add("hidden");
    $("#resultOverlay").classList.add("hidden");
    refreshBest();
    $$(".level-btn").forEach((btn) =>
      btn.classList.toggle("current", btn.dataset.level === level)
    );
    $("#levelScreen").classList.remove("hidden");
  }

  function nextHand() {
    if (state.chips < cfg().ante) {
      startGame(level);
      return;
    }
    $("#resultOverlay").classList.add("hidden");
    state.player = [];
    state.ai = [];
    state.pot = 0;
    setPhase("betting");
    updateHud();
    renderHands();
    $("#statusText").textContent = "下底注开始一局。";
  }

  document.addEventListener("DOMContentLoaded", () => {
    $$(".level-btn").forEach((btn) => {
      btn.classList.toggle("current", btn.dataset.level === level);
      btn.addEventListener("click", () => startGame(btn.dataset.level));
    });
    refreshBest();

    $("#anteBtn").addEventListener("click", anteAndDeal);
    $("#drawBtn").addEventListener("click", doDraw);
    $("#hintBtn").addEventListener("click", () => {
      const sug = suggestDiscards(state.player);
      state.playerMarked = sug.slice();
      renderHands();
      $("#hintText").textContent =
        sug.length === 0 ? "提示:当前牌型不错,保持不动。" : "提示:弃掉标记的牌。";
      $("#hintText").classList.remove("hidden");
    });
    $("#newGameBtn").addEventListener("click", () => startGame(level));
    $("#changeLevelBtn").addEventListener("click", goToLevelScreen);
    $("#nextHandBtn").addEventListener("click", nextHand);
    $("#changeLevelFromResultBtn").addEventListener("click", goToLevelScreen);

    // 音效开关
    const soundBtn = $("#soundBtn");
    soundBtn.textContent = soundOn ? "🔊" : "🔇";
    soundBtn.addEventListener("click", () => {
      soundOn = !soundOn;
      localStorage.setItem(KEY + ".sound", soundOn ? "1" : "0");
      soundBtn.textContent = soundOn ? "🔊" : "🔇";
    });

    // 帮助面板
    const helpOverlay = $("#helpOverlay");
    const setHelp = (show) => helpOverlay.classList.toggle("hidden", !show);
    $("#helpBtnLevel").addEventListener("click", () => setHelp(true));
    $("#helpBtnGame").addEventListener("click", () => setHelp(true));
    $("#helpClose").addEventListener("click", () => setHelp(false));
    helpOverlay.addEventListener("click", (e) => {
      if (e.target === helpOverlay) setHelp(false);
    });
  });
})();
