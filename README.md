# Classroom Python Fiddle

A browser-based Python editor for classroom demonstrations. Each student runs
Python in their own browser using Pyodide; no code runs on the hosting server,
and no WebSockets are used. The runtime is served from the same site, not a CDN.

## Deploy on DigitalOcean App Platform

Create a **web service** from this repository (not a static site) and configure:

- Build command: `sh build.sh`
- Run command: `npm start`
- HTTP port: `8080`
- HTTP health-check path: `/healthz`
- Runtime environment variable `CLASSROOM_PASSWORD`: a unique password of at
  least 16 characters. Mark it **encrypted/secret** in App Platform.

The service will not start without a sufficiently long password. Never commit
the password to this repository. A random password can be generated with
`openssl rand -hex 16`; share it privately with students. When prompted, use
the username `classroom` and the shared password.

The build downloads the pinned Pyodide runtime from GitHub and verifies its
checksum. App Platform serves the site over HTTPS. Students visit its HTTPS
address; they do not need access to a port on the teacher's computer. A web
service can incur monthly charges; check App Platform pricing before creating it.
If you previously deployed this repository as a static site, remove that
deployment: a static site does not provide password protection.

The password protects the site and runtime files, but is shared by the whole
class: anyone who learns it can pass it on. Change the secret to revoke it and
redeploy. This is not individual student authentication and does not provide
account recovery or built-in brute-force protection.

Interactive input requires a modern browser with WebAssembly and
cross-origin isolation support. The web service sets the required headers;
make sure any proxy in front of it preserves them. School filters may still
block the site, WebAssembly, or the runtime download.
Test the deployed address on a student device and school Wi-Fi before class;
ask school IT to allow the site if needed. The first visit downloads several
megabytes, so loading may take a while.

## Run locally

Run `sh build.sh` once (requires `curl`, `sha256sum`, and `tar`). Set
`CLASSROOM_PASSWORD` in your environment to a password of at least 16
characters, then run `npm start` and open `http://localhost:8080`. Use this
unencrypted HTTP address only on your own computer; use the hosted HTTPS
address for students. Don't open the HTML file directly.

## Using the fiddle

Enter code and press Run or Ctrl+Enter (Cmd+Enter on Mac). When the program
calls `input()`, type an answer in the box that appears and press Send. The
five-second execution limit pauses while students are answering. Programs can
also be stopped manually. Each run starts a fresh Python interpreter. Output is
limited to 20,000 characters.

Code is saved only in the current browser profile, not in an account or shared
with the teacher. Clearing browser data removes it. Pyodide supports basic
Python and much of its standard library, but not every package or system
feature available in desktop Python.
