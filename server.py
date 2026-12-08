"""Classroom Python fiddle. Plain HTTP only (no WebSockets), standard library only.

Run:  python3 server.py [port]
Students open  http://<teacher-ip>:8000
"""
import json
import os
import resource
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
TIMEOUT = 5          # seconds a script may run
MAX_OUTPUT = 20000   # characters returned
MAX_CODE = 50000     # bytes accepted


def limit_resources():
    resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024,) * 2)


def run_code(code, stdin_text):
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "main.py")
        with open(path, "w") as f:
            f.write(code)
        try:
            p = subprocess.run(
                [sys.executable, "-I", path],
                input=stdin_text, capture_output=True, text=True,
                timeout=TIMEOUT, cwd=tmp, preexec_fn=limit_resources,
                env={"PYTHONIOENCODING": "utf-8"},
            )
            out, err = p.stdout, p.stderr.replace(tmp + os.sep, "")
        except subprocess.TimeoutExpired:
            out = ""
            err = f"Stopped: your program ran longer than {TIMEOUT} seconds (infinite loop?)"
    return out[:MAX_OUTPUT], err[:MAX_OUTPUT]


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, body, ctype):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/index.html"):
            with open(os.path.join(HERE, "static", "index.html"), "rb") as f:
                self._send(200, f.read(), "text/html; charset=utf-8")
        else:
            self._send(404, b"Not found", "text/plain")

    def do_POST(self):
        if self.path != "/run":
            return self._send(404, b"Not found", "text/plain")
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n > MAX_CODE:
                raise ValueError("Code too long")
            data = json.loads(self.rfile.read(n))
            out, err = run_code(str(data.get("code", "")), str(data.get("stdin", "")))
        except Exception as e:
            out, err = "", f"Bad request: {e}"
        self._send(200, json.dumps({"output": out, "error": err}).encode(), "application/json")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"Python fiddle running on port {port}. Students visit http://<this-computer's-IP>:{port}")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
