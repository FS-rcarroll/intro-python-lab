"use strict";

const START = 'greeting = "hello world"\n';
const code = document.getElementById("code");
const input = document.getElementById("stdin");
const inputForm = document.getElementById("input-form");
const inputError = document.getElementById("input-error");
const output = document.getElementById("out");
const runButton = document.getElementById("run");
const stopButton = document.getElementById("stop");
const retryButton = document.getElementById("retry");
const progress = document.getElementById("progress");
const status = document.getElementById("status");
const storageStatus = document.getElementById("storage-status");
let worker;
let state = "loading";
let timer;
let inputBuffer;
let remainingTime;
let runningSince;

try {
  code.value = localStorage.getItem("fiddle-code") ?? START;
} catch {
  code.value = START;
  storageStatus.textContent = "Browser storage is unavailable; your code will not be saved.";
}

function setStatus(message, busy) {
  status.textContent = message;
  progress.hidden = !busy;
}

code.addEventListener("input", () => {
  try {
    localStorage.setItem("fiddle-code", code.value);
  } catch {
    storageStatus.textContent = "Browser storage is unavailable; your code will not be saved.";
  }
});
code.addEventListener("keydown", event => {
  if (event.key === "Tab") {
    event.preventDefault();
    document.execCommand("insertText", false, "    ");
  } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    run();
  }
});
document.getElementById("reset").addEventListener("click", () => {
  if (confirm("Replace your code with the starter code?")) {
    code.value = START;
    code.dispatchEvent(new Event("input"));
  }
});

document.getElementById("clear-output").addEventListener("click", () => {
  output.textContent = "";
});
document.getElementById("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([code.value], {type: "text/plain;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-code.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

const highlight = document.getElementById("highlight");
const KEYWORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "));
const BUILTINS = new Set("print input len range int float str bool list dict set tuple abs min max sum round sorted reversed enumerate zip map filter type isinstance open format any all chr ord".split(" "));
const TOKEN = /(#[^\n]*)|([rRbBfFuU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_]\w*\b)/g;

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderHighlight() {
  const text = code.value;
  let html = "";
  let last = 0;
  let previousWord = "";
  TOKEN.lastIndex = 0;
  for (let match; (match = TOKEN.exec(text));) {
    html += escapeHtml(text.slice(last, match.index));
    last = TOKEN.lastIndex;
    const [token, comment, string, number, word] = match;
    let kind = "";
    if (comment) kind = "tok-comment";
    else if (string) kind = "tok-string";
    else if (number) kind = "tok-number";
    else if (KEYWORDS.has(word)) kind = "tok-keyword";
    else if (previousWord === "def" || previousWord === "class") kind = "tok-def";
    else if (BUILTINS.has(word)) kind = "tok-builtin";
    if (word) previousWord = word;
    html += kind ? `<span class="${kind}">${escapeHtml(token)}</span>` : escapeHtml(token);
  }
  html += escapeHtml(text.slice(last));
  highlight.innerHTML = html + "\n";
  syncScroll();
}

function syncScroll() {
  highlight.scrollTop = code.scrollTop;
  highlight.scrollLeft = code.scrollLeft;
}

code.addEventListener("input", renderHighlight);
code.addEventListener("scroll", syncScroll);
renderHighlight();

function appendOutput(text, error = false) {
  const span = document.createElement("span");
  if (error) span.className = "err";
  span.textContent = text;
  output.appendChild(span);
}

function loadPython() {
  clearTimeout(timer);
  if (worker) worker.terminate();
  inputForm.hidden = true;
  input.value = "";
  inputError.textContent = "";
  state = "loading";
  runButton.disabled = true;
  stopButton.disabled = true;
  retryButton.hidden = true;
  setStatus("Loading Python. This may take a little while...", true);
  if (!crossOriginIsolated || typeof SharedArrayBuffer === "undefined") {
    failLoading("Interactive input requires a compatible browser and HTTPS. Check your browser and hosting settings.");
    return;
  }
  try {
    worker = new Worker("python-worker.js");
  } catch (error) {
    failLoading("Could not start Python: " + error.message);
    return;
  }
  const currentWorker = worker;
  timer = setTimeout(() => failLoading("Python took too long to load. Check your connection and try again."), 60000);
  currentWorker.onmessage = event => {
    if (worker !== currentWorker) return;
    const message = event.data;
    if (message.type === "ready") {
      clearTimeout(timer);
      state = "ready";
      runButton.disabled = false;
      setStatus("Ready to run!", false);
    } else if (message.type === "output") {
      appendOutput(message.text, message.error);
    } else if (message.type === "input-request") {
      clearTimeout(timer);
      remainingTime -= performance.now() - runningSince;
      state = "waiting";
      inputForm.hidden = false;
      setStatus("Waiting for your answer.", false);
      input.focus();
    } else if (message.type === "done") {
      clearTimeout(timer);
      if (!output.textContent) output.textContent = "(no output)";
      loadPython();
    } else if (message.type === "load-error") {
      failLoading("Could not load Python. Check your connection and try again.");
    }
  };
  currentWorker.onerror = () => {
    if (worker !== currentWorker) return;
    if (state === "running" || state === "waiting") {
      appendOutput("\nPython stopped unexpectedly.\n", true);
      loadPython();
    } else {
      failLoading("Could not load Python. Check your connection and try again.");
    }
  };
}

function failLoading(message) {
  clearTimeout(timer);
  if (worker) worker.terminate();
  worker = null;
  state = "error";
  runButton.disabled = true;
  stopButton.disabled = true;
  retryButton.hidden = false;
  setStatus(message, false);
}

function run() {
  if (state !== "ready") return;
  inputBuffer = new SharedArrayBuffer(8 + 65536);
  remainingTime = 5000;
  state = "running";
  output.textContent = "";
  runButton.disabled = true;
  stopButton.disabled = false;
  worker.postMessage({code: code.value, inputBuffer});
  startTimer();
}

function startTimer() {
  runningSince = performance.now();
  setStatus("Running your code...", true);
  timer = setTimeout(() => stop("Stopped after 5 seconds. Check for an infinite loop."), Math.max(0, remainingTime));
}

function stop(message) {
  if (state !== "running" && state !== "waiting") return;
  appendOutput("\n" + message + "\n", true);
  loadPython();
}

inputForm.addEventListener("submit", event => {
  event.preventDefault();
  if (state !== "waiting") return;
  const bytes = new TextEncoder().encode(input.value);
  const data = new Uint8Array(inputBuffer, 8);
  if (bytes.length > data.length) {
    inputError.textContent = "Your answer is too long. Please shorten it.";
    return;
  }
  data.set(bytes);
  const control = new Int32Array(inputBuffer, 0, 2);
  Atomics.store(control, 1, bytes.length);
  appendOutput(input.value + "\n");
  input.value = "";
  inputError.textContent = "";
  inputForm.hidden = true;
  state = "running";
  startTimer();
  Atomics.store(control, 0, 1);
  Atomics.notify(control, 0);
});

runButton.addEventListener("click", run);
stopButton.addEventListener("click", () => stop("Stopped."));
retryButton.addEventListener("click", loadPython);
loadPython();
