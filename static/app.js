"use strict";

const START = '# Welcome! Press Run to try it.\nname = "Python"\nprint("Hello,", name)\n\nfor i in range(3):\n    print("Count:", i)\n';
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
