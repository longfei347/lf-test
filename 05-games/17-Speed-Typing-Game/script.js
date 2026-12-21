const quoteDisplayElement = document.querySelector("#quoteDisplay");
const quoteInputElement = document.querySelector("#quoteInput");
const timerElement = document.querySelector("#timer");
const wordsPerMinuteElement = document.querySelector("#wpm");
const divider = document.querySelector("hr");

// 原先依赖的 https://api.quotable.io 已停止服务,改用本地名言库,离线可用
const QUOTES = [
  "The only way to do great work is to love what you do.",
  "In the middle of difficulty lies opportunity.",
  "Simplicity is the ultimate sophistication.",
  "The journey of a thousand miles begins with a single step.",
  "Life is what happens when you are busy making other plans.",
  "Success is not final, failure is not fatal: it is the courage to continue that counts.",
  "The best time to plant a tree was twenty years ago. The second best time is now.",
  "It does not matter how slowly you go as long as you do not stop.",
  "The future belongs to those who believe in the beauty of their dreams.",
  "Don't let yesterday take up too much of today.",
  "You miss one hundred percent of the shots you don't take.",
  "Whether you think you can or you think you cannot, you are right.",
  "Everything you can imagine is real.",
  "Do what you can, with what you have, where you are.",
  "The secret of getting ahead is getting started.",
  "Well done is better than well said.",
  "What we think, we become.",
  "Fall seven times and stand up eight.",
  "If you want to lift yourself up, lift up someone else.",
  "The best preparation for tomorrow is doing your best today.",
  "Quality is not an act, it is a habit.",
  "A journey is best measured in friends rather than miles.",
  "Creativity is intelligence having fun.",
  "Time you enjoy wasting is not wasted time.",
  "Change your thoughts and you change your world.",
  "The mind is everything. What you think you become.",
  "Action is the foundational key to all success.",
  "Happiness depends upon ourselves.",
  "Try to be a rainbow in someone's cloud.",
  "Nothing is impossible, the word itself says I am possible.",
];

function getRandomQuote() {
  return QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

quoteInputElement.addEventListener("input", () => {
  const quoteArray = quoteDisplayElement.querySelectorAll("span");
  const valueArray = quoteInputElement.value.split("");
  let right = true;
  let count = 0;

  quoteArray.forEach((characterSpan, i) => {
    const character = valueArray[i];

    if (character == null) {
      characterSpan.classList.remove("right");
      characterSpan.classList.remove("wrong");
      right = false;
    } else if (character === characterSpan.textContent) {
      characterSpan.classList.add("right");
      characterSpan.classList.remove("wrong");
      divider.classList.remove("halp");
      count++;
    } else {
      characterSpan.classList.remove("right");
      characterSpan.classList.add("wrong");
      divider.classList.add("halp");
      right = false;
    }
  });

  const seconds = Math.max(1, getTimerTime());
  const wpm = Math.round(((count / 5) * (60 / seconds)) * 10) / 10;

  if (!isFinite(wpm)) {
    wordsPerMinuteElement.textContent = "0";
  } else {
    wordsPerMinuteElement.textContent = wpm;
  }

  if (right) getNextQuote();
});

async function getNextQuote() {
  const quote = getRandomQuote();
  quoteDisplayElement.innerHTML = "";
  quote.split("").forEach((character) => {
    const characterSpan = document.createElement("span");
    characterSpan.textContent = character;
    quoteDisplayElement.appendChild(characterSpan);
  });
  quoteInputElement.value = null;
  startTimer();
}

let startTime;
let timerId = null;
function startTimer() {
  timerElement.textContent = 0;
  startTime = new Date();
  clearInterval(timerId);
  timerId = setInterval(() => {
    timerElement.textContent = getTimerTime();
  }, 1000);
}

function getTimerTime() {
  return Math.floor((new Date() - startTime) / 1000);
}

getNextQuote();
