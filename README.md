# Classroom Python Fiddle

A browser-based Python editor for classroom demonstrations. Each student runs
Python in their own browser using Pyodide; no code runs on the hosting server,
and no WebSockets are used. The runtime is served from the same site, not a CDN.

## Deploy on DigitalOcean App Platform

Create a **static site** from this repository and configure:

- Build command: `sh build.sh`
- Output directory: `static`

The build downloads the pinned Pyodide runtime from GitHub and verifies its
checksum. App Platform serves the resulting site over HTTPS. Students visit its
HTTPS address; they do not need access to a port on the teacher's computer.

School filters may still block the site, WebAssembly, or the runtime download.
Test the deployed address on a student device and school Wi-Fi before class;
ask school IT to allow the site if needed. The first visit downloads several
megabytes, so loading may take a while.

## Run locally

Run `sh build.sh` once (requires `curl`, `sha256sum`, and `tar`), then run
`python3 -m http.server 8000 --directory static` and open
`http://localhost:8000`. Don't open the HTML file directly.

## Using the fiddle

Enter code and press Run or Ctrl+Enter (Cmd+Enter on Mac). Put answers for
`input()` in the input box, one per line. Programs stop after five seconds, or
can be stopped manually. Each run starts a fresh Python interpreter. Output is
limited to 20,000 characters.

Code is saved only in the current browser profile, not in an account or shared
with the teacher. Clearing browser data removes it. Pyodide supports basic
Python and much of its standard library, but not every package or system
feature available in desktop Python.
