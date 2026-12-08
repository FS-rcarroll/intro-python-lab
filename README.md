# Classroom Python Fiddle

A tiny Python fiddle for classroom demos. It uses only ordinary HTTP requests (no WebSockets, no CDNs, no dependencies), so it works on restrictive school Wi-Fi.

## Run (teacher)
```
python3 server.py 8000
```
Students open `http://<your-computer's-IP>:8000` in a browser. Their code is saved in their own browser.

## Notes
- Programs stop after 5 seconds and are limited in memory and output. `input()` reads from the "Input" box.
- Code runs on the teacher's machine. Resource limits are NOT a full sandbox; use only on a trusted classroom network (Linux/macOS).
