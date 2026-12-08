"use strict";

const MAX_OUTPUT = 20000;
let pyodide;

async function initialize() {
  try {
    importScripts("pyodide/pyodide.js");
    pyodide = await loadPyodide({indexURL: "pyodide/"});
    postMessage({type: "ready"});
  } catch (error) {
    console.error("Python initialization failed:", error);
    postMessage({type: "load-error"});
  }
}

self.onmessage = async event => {
  const {code, input} = event.data;
  let remaining = MAX_OUTPUT;
  let truncated = false;
  function write(text, error = false) {
    const overflow = text.length > remaining;
    if (remaining > 0) {
      const part = text.slice(0, remaining);
      remaining -= part.length;
      postMessage({type: "output", text: part, error});
    }
    if (overflow && !truncated) {
      truncated = true;
      postMessage({type: "output", text: "\n[Output truncated]\n", error: true});
    }
  }
  const lines = input === "" ? [] : input.split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  pyodide.setStdin({stdin: () => lines.length ? lines.shift() : null});
  const stdoutDecoder = new TextDecoder();
  const stderrDecoder = new TextDecoder();
  pyodide.setStdout({write: bytes => {
    write(stdoutDecoder.decode(bytes, {stream: true}));
    return bytes.length;
  }});
  pyodide.setStderr({write: bytes => {
    write(stderrDecoder.decode(bytes, {stream: true}), true);
    return bytes.length;
  }});
  try {
    await pyodide.runPythonAsync(code);
  } catch (error) {
    write(String(error) + "\n", true);
  } finally {
    write(stdoutDecoder.decode());
    write(stderrDecoder.decode(), true);
    postMessage({type: "done"});
  }
};

initialize();
