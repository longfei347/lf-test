/* 猜单词(上吊小人)· 中文化修复版
 * 原版问题:输入监听用已废弃的 keypress 事件 —— 中文输入法开启时,
 * 第一个键之后按键进入拼音组合状态,keypress 不再触发,表现为"只能输入一次"。
 * 修复与新特性:
 *  - 改用 keydown 并忽略输入法组合事件(e.isComposing / keyCode 229)
 *  - 新增屏幕字母键盘(点击即猜),彻底不受输入法影响;字母按 猜对(绿)/猜错(灰) 着色
 *  - 剩余机会 ❤️ 显示、胜/负战绩持久化、Web Audio 音效、全中文文案
 */
(() => {
  "use strict";

  const wordElement = document.getElementById("word");
  const wrongLettersElement = document.getElementById("wrong-letters");
  const playAgainButton = document.getElementById("play-button");
  const popup = document.getElementById("popup-container");
  const notification = document.getElementById("notification-container");
  const finalMessage = document.getElementById("final-message");
  const finalMessageRevealWord = document.getElementById("final-message-reveal-word");
  const figureParts = document.querySelectorAll(".figure-part");
  const keyboardEl = document.getElementById("keyboard");
  const livesEl = document.getElementById("lives");
  const statsEl = document.getElementById("stats");

  const words = [
    "application", "programming", "interface", "wizard", "element",
    "prototype", "callback", "undefined", "arguments", "settings",
    "selector", "container", "instance", "response", "console",
    "constructor", "token", "function", "return", "length",
    "type", "node",
  ];

  const MAX_WRONG = figureParts.length;   // 6

  // ===== 音效(Web Audio 合成) =====
  const sound = {
    ctx: null,
    muted: localStorage.getItem("lf.hangman.muted") === "1",
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return !this.muted && this.ctx;
    },
    tone(freq, dur, type = "square", vol = 0.1, delay = 0) {
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    hit() { this.tone(660, 0.08, "triangle", 0.12); },
    miss() { this.tone(180, 0.12, "sawtooth", 0.1); },
    win() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.13, i * 0.1)); },
    lose() { [330, 262, 208, 165].forEach((f, i) => this.tone(f, 0.18, "sawtooth", 0.1, i * 0.14)); },
  };

  let selectedWord = words[Math.floor(Math.random() * words.length)];
  let playable = true;
  const correctLetters = [];
  const wrongLetters = [];

  // ===== 战绩 =====
  const getStat = (k) => Number(localStorage.getItem(`lf.hangman.${k}`) || 0);
  const setStat = (k, v) => localStorage.setItem(`lf.hangman.${k}`, String(v));

  function updateStats() {
    statsEl.textContent = `🏆 战绩:胜 ${getStat("wins")} · 负 ${getStat("losses")}`;
  }

  function updateLives() {
    const left = MAX_WRONG - wrongLetters.length;
    livesEl.innerHTML = "❤️".repeat(Math.max(0, left)) + "🖤".repeat(wrongLetters.length);
  }

  // ===== 屏幕键盘 =====
  function buildKeyboard() {
    keyboardEl.innerHTML = "";
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(97 + i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = letter.toUpperCase();
      btn.dataset.key = letter;
      btn.addEventListener("click", () => guess(letter));
      keyboardEl.appendChild(btn);
    }
  }

  function paintKeyboard() {
    keyboardEl.querySelectorAll("button").forEach((btn) => {
      const k = btn.dataset.key;
      btn.classList.toggle("hit", correctLetters.includes(k));
      btn.classList.toggle("miss", wrongLetters.includes(k));
    });
  }

  // ===== 游戏逻辑 =====
  function displayWord() {
    wordElement.innerHTML = selectedWord
      .split("")
      .map((letter) => `<span class="letter">${correctLetters.includes(letter) ? letter : ""}</span>`)
      .join("");
    const innerWord = wordElement.innerText.replace(/\n/g, "");
    if (innerWord === selectedWord) {
      finalMessage.innerText = "🎉 恭喜,猜对了!";
      finalMessageRevealWord.innerText = "";
      popup.style.display = "flex";
      playable = false;
      setStat("wins", getStat("wins") + 1);
      updateStats();
      sound.win();
    }
  }

  function updateWrongLettersElement() {
    wrongLettersElement.innerHTML = `
      ${wrongLetters.length > 0 ? "<p>猜错的字母</p>" : ""}
      ${wrongLetters.map((letter) => `<span>${letter.toUpperCase()}</span>`).join("")}
    `;
    figureParts.forEach((part, index) => {
      part.style.display = index < wrongLetters.length ? "block" : "none";
    });
    if (wrongLetters.length === MAX_WRONG) {
      finalMessage.innerText = "😕 很遗憾,小人画完了";
      finalMessageRevealWord.innerText = `答案是:${selectedWord}`;
      popup.style.display = "flex";
      playable = false;
      setStat("losses", getStat("losses") + 1);
      updateStats();
      sound.lose();
    }
  }

  function showNotification() {
    notification.classList.add("show");
    setTimeout(() => notification.classList.remove("show"), 1600);
  }

  function guess(letter) {
    if (!playable || !/^[a-z]$/.test(letter)) return;
    if (selectedWord.includes(letter)) {
      if (correctLetters.includes(letter)) return showNotification();
      correctLetters.push(letter);
      sound.hit();
      displayWord();
    } else {
      if (wrongLetters.includes(letter)) return showNotification();
      wrongLetters.push(letter);
      sound.miss();
      updateWrongLettersElement();
    }
    paintKeyboard();
    updateLives();
  }

  // 键盘输入:用 keydown(而非废弃的 keypress),并跳过输入法组合过程,
  // 中文输入法开着也不会"吃掉"按键;真正的字母输入仍走这里。
  window.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;   // 输入法组合中,忽略
    if (e.key === "Enter" && !playable) return playAgain();
    const letter = (e.key || "").toLowerCase();
    if (/^[a-z]$/.test(letter)) guess(letter);
  });

  function playAgain() {
    playable = true;
    correctLetters.splice(0);
    wrongLetters.splice(0);
    selectedWord = words[Math.floor(Math.random() * words.length)];
    popup.style.display = "none";
    displayWord();
    updateWrongLettersElement();
    paintKeyboard();
    updateLives();
  }

  playAgainButton.addEventListener("click", playAgain);

  // ===== 启动 =====
  buildKeyboard();
  displayWord();
  updateWrongLettersElement();
  updateLives();
  updateStats();
})();
