"use strict";

const {after, before, test} = require("node:test");
const assert = require("node:assert/strict");
const {createServer} = require("../server");

const password = "a-long-test-password";
const authorization = `Basic ${Buffer.from(`classroom:${password}`).toString("base64")}`;
let server;
let origin;

before(async () => {
  server = createServer(password);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("refuses to start without a sufficiently long password", () => {
  assert.throws(() => createServer(), /CLASSROOM_PASSWORD/);
  assert.throws(() => createServer("short"), /CLASSROOM_PASSWORD/);
});

test("health check is public but application files require authentication", async () => {
  const health = await fetch(`${origin}/healthz`);
  assert.equal(health.status, 200);
  for (const path of ["/", "/app.js", "/python-worker.js", "/pyodide/pyodide.js", "/missing"]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 401, path);
    assert.match(response.headers.get("www-authenticate"), /^Basic /);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("rejects incorrect credentials and accepts the classroom password", async () => {
  const wrong = `Basic ${Buffer.from("classroom:incorrect-password").toString("base64")}`;
  assert.equal((await fetch(origin, {headers: {authorization: wrong}})).status, 401);
  const response = await fetch(origin, {headers: {authorization}});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(response.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.match(await response.text(), /Python Fiddle/);
});

test("only serves permitted files using read-only methods", async () => {
  const options = {headers: {authorization}};
  const script = await fetch(`${origin}/app.js`, options);
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type"), /javascript/);
  assert.equal((await fetch(`${origin}/server.js`, options)).status, 404);
  assert.equal((await fetch(`${origin}/%2e%2e/server.js`, options)).status, 404);
  assert.equal((await fetch(origin, {...options, method: "POST"})).status, 405);
  const head = await fetch(`${origin}/`, {...options, method: "HEAD"});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("cached files are revalidated only after authentication", async () => {
  const first = await fetch(`${origin}/app.js`, {headers: {authorization}});
  const etag = first.headers.get("etag");
  assert.ok(etag);
  assert.equal(first.headers.get("cache-control"), "private, no-cache");
  const cached = await fetch(`${origin}/app.js`, {headers: {authorization, "if-none-match": etag}});
  assert.equal(cached.status, 304);
  const unauthenticated = await fetch(`${origin}/app.js`, {headers: {"if-none-match": etag}});
  assert.equal(unauthenticated.status, 401);
});
