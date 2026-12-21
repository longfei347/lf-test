(function () {
  "use strict";

  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  const LEVELS = {
    easy: { chips: 1000, minBet: 10, hints: true, label: "简单" },
    medium: { chips: 500, minBet: 25, hints: false, label: "中等" },
    hard: { chips: 200, minBet: 50, hints: false, label: "困难" },
  };

  const HINT_LABEL = { Hit: "要牌", Stand: "停牌" };

  let state = {
    level: "easy",
    chips: 1000,
    bet: 10,
    deck: [],
    player: [],
    dealer: [],
    phase: "betting",
    hideDealer: true,
    busy: false,
    streak: 0,
    record: { win: 0, lose: 0, push: 0 },
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function cfg() {
    return LEVELS[state.level];
  }

  // ---------- 音效:WebAudio 合成 ----------
  let audioCtx = null;

  function beep(freq, duration, delay = 0, type = "sine", volume = 0.09) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const startAt = audioCtx.currentTime + delay;

    oscillator.type = type;
    oscillator.frequency.value = freq;
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

    oscillator.connect(gain);
    gain.connect(audioCtx.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration);
  }

  const playDeal = () => beep(760, 0.05, 0, "triangle", 0.07);
  const playFlip = () => {
    beep(560, 0.06, 0, "triangle", 0.08);
    beep(840, 0.08, 0.07, "triangle", 0.08);
  };
  const playWin = () => {
    beep(523, 0.11);
    beep(659, 0.11, 0.1);
    beep(784, 0.18, 0.2);
  };
  const playBlackjack = () => {
    beep(523, 0.1);
    beep(659, 0.1, 0.09);
    beep(784, 0.1, 0.18);
    beep(1046, 0.26, 0.27);
  };
  const playLose = () => {
    beep(220, 0.16);
    beep(150, 0.28, 0.14);
  };
  const playPush = () => beep(440, 0.14, 0, "sine", 0.07);
  const playChip = () => beep(1250, 0.05, 0, "triangle", 0.06);

  // ---------- 牌堆 ----------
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

  function ensureDeck() {
    if (state.deck.length < 20) state.deck = createDeck();
  }

  function draw() {
    ensureDeck();
    return state.deck.pop();
  }

  function cardValue(rank) {
    if (rank === "A") return 11;
    if (["K", "Q", "J"].includes(rank)) return 10;
    return parseInt(rank, 10);
  }

  function handValue(hand) {
    let total = 0;
    let aces = 0;
    for (const c of hand) {
      total += cardValue(c.rank);
      if (c.rank === "A") aces++;
    }
    while (total > 21 && aces > 0) {
      total -= 10;
      aces--;
    }
    return total;
  }

  function isBlackjack(hand) {
    return hand.length === 2 && handValue(hand) === 21;
  }

  function isRed(suit) {
    return suit === "♥" || suit === "♦";
  }

  // ---------- 渲染 ----------
  function cardEl(card, faceDown, animate) {
    const d = document.createElement("div");
    if (faceDown) {
      d.className = "card face-down" + (animate ? " deal-in" : "");
      return d;
    }
    d.className = "card " + (isRed(card.suit) ? "red" : "black") + (animate ? " deal-in" : "");
    d.innerHTML = '<span class="rank">' + card.rank + '</span><span class="suit">' + card.suit + "</span>";
    return d;
  }

  // revealFlip:庄家暗牌翻开时加翻转动画;最后一手牌带发牌动画
  function renderHands(revealFlip) {
    const dh = $("#dealerHand");
    const ph = $("#playerHand");
    dh.innerHTML = "";
    ph.innerHTML = "";

    state.dealer.forEach((c, i) => {
      const faceDown = state.hideDealer && i === 0;
      const el = cardEl(c, faceDown, i === state.dealer.length - 1);
      if (revealFlip && i === 0) el.classList.add("flip");
      dh.appendChild(el);
    });
    state.player.forEach((c, i) => {
      ph.appendChild(cardEl(c, false, i === state.player.length - 1));
    });

    $("#playerTotal").textContent = state.player.length ? "(" + handValue(state.player) + ")" : "";
    if (state.hideDealer && state.dealer.length) {
      $("#dealerTotal").textContent = "(?)";
    } else {
      $("#dealerTotal").textContent = state.dealer.length ? "(" + handValue(state.dealer) + ")" : "";
    }
  }

  function updateChips() {
    $("#chipCount").textContent = "筹码:" + state.chips;
    $("#betDisplay").textContent = String(state.bet);
  }

  function updateStats() {
    $("#streakCount").textContent = state.streak;
    $("#bestStreak").textContent = bestStreak();
    const r = state.record;
    $("#recordText").textContent = `${r.win}胜 ${r.lose}负 ${r.push}平`;
  }

  function bestStreak() {
    return Number(localStorage.getItem("bj_best_" + state.level) || 0);
  }

  function setBusy(busy) {
    state.busy = busy;
    ["#dealBtn", "#hitBtn", "#standBtn", "#doubleBtn"].forEach((s) => {
      $(s).disabled = busy;
    });
  }

  function setPhase(phase) {
    state.phase = phase;
    $("#betPanel").classList.toggle("hidden", phase !== "betting");
    $("#actionPanel").classList.toggle("hidden", phase !== "playing");
    $("#hintBtn").classList.toggle("hidden", !cfg().hints || phase !== "playing");
    $("#hintText").classList.add("hidden");
    $("#doubleBtn").disabled = !(phase === "playing" && state.player.length === 2 && state.chips >= state.bet);
  }

  function basicHint() {
    const p = handValue(state.player);
    const up = state.hideDealer ? cardValue(state.dealer[1].rank) : handValue(state.dealer);
    if (p >= 17) return "Stand";
    if (p <= 11) return "Hit";
    if (p >= 12 && p <= 16 && up >= 7) return "Hit";
    if (p >= 12 && p <= 16 && up <= 6) return "Stand";
    return p < 17 ? "Hit" : "Stand";
  }

  // ---------- 特效 ----------
  function chipFloat(text, gain) {
    const el = document.createElement("div");
    el.className = "chip-float " + (gain ? "gain" : "lose");
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function glowPlayerHand() {
    $$("#playerHand .card").forEach((c) => {
      c.classList.remove("win-glow");
      void c.offsetWidth;
      c.classList.add("win-glow");
    });
  }

  function throwConfetti() {
    const colors = ["#FFD166", "#FF6B6B", "#4CC9F0", "#7BE495", "#B388FF", "#fff"];
    for (let i = 0; i < 34; i++) {
      const piece = document.createElement("span");
      piece.className = "confetti";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDuration = 1.4 + Math.random() * 1.2 + "s";
      piece.style.animationDelay = Math.random() * 0.4 + "s";
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 3200);
    }
  }

  // ---------- 对局流程 ----------
  async function deal() {
    if (state.busy || state.phase !== "betting") return;
    if (state.chips < state.bet) {
      $("#statusText").textContent = "筹码不足,降低下注或重新开局。";
      return;
    }

    setBusy(true);
    state.chips -= state.bet;
    state.player = [];
    state.dealer = [];
    state.hideDealer = true;
    updateChips();
    renderHands();
    $("#statusText").textContent = "";
    $("#resultOverlay").classList.add("hidden");

    // 逐张发牌,营造真实节奏
    await sleep(160);
    state.player.push(draw());
    renderHands();
    playDeal();
    await sleep(280);
    state.dealer.push(draw());
    renderHands();
    playDeal();
    await sleep(280);
    state.player.push(draw());
    renderHands();
    playDeal();
    await sleep(280);
    state.dealer.push(draw());
    renderHands();
    playDeal();
    await sleep(300);

    if (isBlackjack(state.player) || isBlackjack(state.dealer)) {
      settle(true);
      return;
    }
    setPhase("playing");
    setBusy(false);
  }

  function hit() {
    if (state.phase !== "playing" || state.busy) return;
    state.player.push(draw());
    renderHands();
    playDeal();
    $("#doubleBtn").disabled = true;
    if (handValue(state.player) > 21) settle(false);
  }

  function stand() {
    if (state.phase !== "playing" || state.busy) return;
    playDealer();
  }

  async function doubleDown() {
    if (state.phase !== "playing" || state.busy || state.player.length !== 2 || state.chips < state.bet) return;
    setBusy(true);
    state.chips -= state.bet;
    state.bet *= 2;
    updateChips();
    playChip();
    state.player.push(draw());
    renderHands();
    playDeal();
    await sleep(420);
    if (handValue(state.player) > 21) settle(false);
    else playDealer();
  }

  // 庄家逐张揭牌、逐张补牌,把悬念拉满
  async function playDealer() {
    setBusy(true);
    state.hideDealer = false;
    renderHands(true);
    playFlip();
    await sleep(720);

    while (handValue(state.dealer) < 17) {
      state.dealer.push(draw());
      renderHands();
      playDeal();
      await sleep(700);
    }
    settle(false);
  }

  function settle(checkNatural) {
    state.hideDealer = false;
    renderHands();
    setPhase("settled");

    const pv = handValue(state.player);
    const dv = handValue(state.dealer);
    const pBJ = isBlackjack(state.player);
    const dBJ = isBlackjack(state.dealer);
    let title = "";
    let msg = "";
    let payout = 0;
    let outcome = "lose";

    if (checkNatural && pBJ && dBJ) {
      title = "🤝 双方 Blackjack";
      msg = "平局,退还赌注。";
      payout = state.bet;
      outcome = "push";
    } else if (pBJ) {
      title = "🎉 Blackjack!";
      msg = "天牌!赔付 3:2,赢得 " + Math.floor(state.bet * 1.5) + " 筹码。";
      payout = state.bet + Math.floor(state.bet * 1.5);
      outcome = "win";
    } else if (checkNatural && dBJ) {
      title = "😱 庄家 Blackjack";
      msg = "庄家天牌,这局输了。";
      payout = 0;
    } else if (pv > 21) {
      title = "💥 爆牌";
      msg = "你超过了 21 点(" + pv + ")。";
      payout = 0;
    } else if (dv > 21) {
      title = "🎉 你赢了!";
      msg = "庄家爆牌(" + dv + "),赢得 " + state.bet + " 筹码。";
      payout = state.bet * 2;
      outcome = "win";
    } else if (pv > dv) {
      title = "🎉 你赢了!";
      msg = pv + " 点胜庄家 " + dv + " 点,赢得 " + state.bet + " 筹码。";
      payout = state.bet * 2;
      outcome = "win";
    } else if (pv < dv) {
      title = "😬 庄家胜";
      msg = "庄家 " + dv + " 点胜你的 " + pv + " 点。";
      payout = 0;
    } else {
      title = "🤝 平局";
      msg = "同为 " + pv + " 点,退还赌注。";
      payout = state.bet;
      outcome = "push";
    }

    // 连胜与战绩
    if (outcome === "win") {
      state.streak++;
      state.record.win++;
      if (state.streak > bestStreak()) localStorage.setItem("bj_best_" + state.level, state.streak);
    } else if (outcome === "push") {
      state.record.push++;
    } else {
      state.streak = 0;
      state.record.lose++;
    }
    updateStats();

    const gained = payout - state.bet;
    state.chips += payout;
    updateChips();

    $("#resultTitle").textContent = title;
    $("#resultMsg").textContent = msg;
    $("#resultOverlay").classList.remove("hidden");

    // 音效与特效
    if (outcome === "win") {
      playWin();
      glowPlayerHand();
      if (pBJ) playBlackjack();
      if (pBJ || state.streak >= 3) throwConfetti();
      chipFloat("+" + gained, true);
    } else if (outcome === "push") {
      playPush();
      chipFloat("退注", true);
    } else {
      playLose();
      chipFloat("−" + state.bet, false);
    }

    if (state.chips < cfg().minBet) {
      $("#resultMsg").textContent += " 筹码不足以继续这个难度,下一局将重新开局。";
      $("#nextRoundBtn").textContent = "重新开局";
    } else {
      $("#nextRoundBtn").textContent = "下一局";
    }
    setBusy(false);
  }

  function resetRound() {
    const c = cfg();
    if (state.chips < c.minBet) {
      state.chips = c.chips;
      state.bet = c.minBet;
    }
    state.bet = Math.min(Math.max(state.bet, c.minBet), state.chips);
    if (state.bet > state.chips) state.bet = c.minBet;
    state.player = [];
    state.dealer = [];
    state.hideDealer = true;
    updateChips();
    renderHands();
    setPhase("betting");
    $("#statusText").textContent = "";
    $("#resultOverlay").classList.add("hidden");
  }

  function startSession() {
    const c = cfg();
    state.chips = c.chips;
    state.bet = c.minBet;
    state.deck = createDeck();
    resetRound();
  }

  function startGame(level) {
    state.level = level;
    state.streak = 0;
    state.record = { win: 0, lose: 0, push: 0 };
    $("#levelScreen").classList.add("hidden");
    $("#gameScreen").classList.remove("hidden");
    $("#levelBadge").textContent = cfg().label;
    updateStats();
    startSession();
  }

  function goToLevelScreen() {
    $("#gameScreen").classList.add("hidden");
    $("#resultOverlay").classList.add("hidden");
    $("#levelScreen").classList.remove("hidden");
  }

  function showHelp() {
    $("#helpOverlay").classList.remove("hidden");
    $("#helpOverlay").setAttribute("aria-hidden", "false");
  }
  function hideHelp() {
    $("#helpOverlay").classList.add("hidden");
    $("#helpOverlay").setAttribute("aria-hidden", "true");
  }

  document.addEventListener("DOMContentLoaded", () => {
    $$(".level-btn").forEach((btn) => btn.addEventListener("click", () => startGame(btn.dataset.level)));
    $("#newGameBtn").addEventListener("click", startSession);
    $("#changeLevelBtn").addEventListener("click", goToLevelScreen);
    $("#dealBtn").addEventListener("click", deal);
    $("#hitBtn").addEventListener("click", hit);
    $("#standBtn").addEventListener("click", stand);
    $("#doubleBtn").addEventListener("click", doubleDown);
    $("#hintBtn").addEventListener("click", () => {
      $("#hintText").textContent = "建议:" + HINT_LABEL[basicHint()];
      $("#hintText").classList.remove("hidden");
    });
    $("#betPlus").addEventListener("click", () => {
      state.bet = Math.min(state.bet + cfg().minBet, state.chips);
      playChip();
      updateChips();
    });
    $("#betMinus").addEventListener("click", () => {
      state.bet = Math.max(state.bet - cfg().minBet, cfg().minBet);
      playChip();
      updateChips();
    });
    $("#nextRoundBtn").addEventListener("click", () => {
      if (state.chips < cfg().minBet) startSession();
      else {
        const half = Math.floor(state.bet / 2);
        if (half >= cfg().minBet && half * 2 === state.bet) state.bet = Math.max(half, cfg().minBet);
        state.bet = Math.min(Math.max(state.bet, cfg().minBet), state.chips);
        resetRound();
      }
    });
    $("#changeLevelFromResultBtn").addEventListener("click", goToLevelScreen);
    $("#helpBtnLevel").addEventListener("click", showHelp);
    $("#helpBtnGame").addEventListener("click", showHelp);
    $("#helpClose").addEventListener("click", hideHelp);
    $("#helpOverlay").addEventListener("click", (e) => {
      if (e.target.id === "helpOverlay") hideHelp();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideHelp();
    });
  });
})();
