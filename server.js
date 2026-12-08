"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {createHash, timingSafeEqual} = require("node:crypto");

const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/python-worker.js", ["python-worker.js", "text/javascript; charset=utf-8"]],
  ["/pyodide/pyodide.js", ["pyodide/pyodide.js", "text/javascript; charset=utf-8"]],
  ["/pyodide/pyodide.asm.js", ["pyodide/pyodide.asm.js", "text/javascript; charset=utf-8"]],
  ["/pyodide/pyodide.asm.wasm", ["pyodide/pyodide.asm.wasm", "application/wasm"]],
  ["/pyodide/pyodide-lock.json", ["pyodide/pyodide-lock.json", "application/json"]],
  ["/pyodide/python_stdlib.zip", ["pyodide/python_stdlib.zip", "application/zip"]],
]);

function createServer(password) {
  if (!password || password.length < 16) {
    throw new Error("CLASSROOM_PASSWORD must contain at least 16 characters.");
  }
  const expected = createHash("sha256").update(`classroom:${password}`).digest();

  return http.createServer((request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    const pathname = request.url.split("?", 1)[0];
    if (pathname === "/healthz" && request.method === "GET") {
      response.writeHead(200, {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"});
      response.end("OK");
      return;
    }

    const auth = request.headers.authorization || "";
    const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(auth);
    const supplied = match ? Buffer.from(match[1], "base64") : Buffer.alloc(0);
    const actual = createHash("sha256").update(supplied).digest();
    if (!timingSafeEqual(expected, actual)) {
      response.writeHead(401, {
        "WWW-Authenticate": 'Basic realm="Classroom Python", charset="UTF-8"',
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end("Classroom password required.");
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, {"Allow": "GET, HEAD"});
      response.end();
      return;
    }
    const file = files.get(pathname);
    if (!file) {
      response.writeHead(404, {"Content-Type": "text/plain; charset=utf-8"});
      response.end("Not found");
      return;
    }

    const filePath = path.join(__dirname, "static", file[0]);
    fs.stat(filePath, (error, info) => {
      if (error || !info.isFile()) {
        console.error(`Unable to serve ${file[0]}:`, error || "not a file");
        response.writeHead(500, {"Content-Type": "text/plain; charset=utf-8"});
        response.end("Site file unavailable. Check the deployment build.");
        return;
      }
      const etag = `W/"${info.size}-${Math.floor(info.mtimeMs)}"`;
      const headers = {
        "Content-Type": file[1],
        "Content-Length": info.size,
        "Cache-Control": "private, no-cache",
        "ETag": etag,
      };
      if (request.headers["if-none-match"] === etag) {
        delete headers["Content-Length"];
        response.writeHead(304, headers);
        response.end();
        return;
      }
      response.writeHead(200, headers);
      if (request.method === "HEAD") {
        response.end();
        return;
      }
      const stream = fs.createReadStream(filePath);
      stream.on("error", streamError => {
        console.error(`Unable to read ${file[0]}:`, streamError);
        response.destroy(streamError);
      });
      stream.pipe(response);
    });
  });
}

if (require.main === module) {
  let server;
  try {
    server = createServer(process.env.CLASSROOM_PASSWORD);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  server.listen(process.env.PORT || 8080, "0.0.0.0", () => {
    console.log("Classroom Python Fiddle server started.");
  });
}

module.exports = {createServer};
