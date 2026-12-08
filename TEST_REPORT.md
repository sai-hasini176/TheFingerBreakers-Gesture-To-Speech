# Verification report — The Finger Breakers 2.0

Date: 8 December 2026.

## Passed

- **21 JavaScript unit/regression/integration tests.** Covers capture timing, short tracking gaps, insufficient coverage, DTW matching, fresh-attempt tolerance, unknown/ambiguous rejection, repeated-sign suppression/re-arm, exact-label speech, selected voice URI, mute, voice errors, malformed imports, old-format compatibility, feature normalization, and object-prototype-like labels.
- **FastAPI smoke suite.** Homepage, JS/CSS/health routes, headers, absent upload/prediction endpoint and traversal handling. Latest server dependencies were installed into a clean verification virtual environment.
- **Browser end-to-end workflow using controlled inputs.** Six recordings made through the actual UI; build model; perform a new capture; exact accepted phrase passed to the selected mocked Microsoft Ravi voice; same-phrase repetition blocked; a different phrase spoken; missing-hand attempts silent. Captions, opt-in storage, camera stop, mobile overflow and legacy SignBridge JSON import -> rebuilt model -> speech also checked. This uses synthetic landmarks and mocked speech, not real signing or physical audio playback.
- **Real runtime browser smoke.** Bundled, unmodified MediaPipe runtime/WASM and actual Google hand/pose trackers initialize, process a browser-generated test-camera feed and shut down. This uses a generated camera, not an actual signer.
- **JavaScript syntax checks.**
- **Python dependency audit.** pip-audit reported no known vulnerabilities in resolved runtime requirements at build time. This does not audit bundled WASM or prove security.
- Desktop and 390-pixel mobile screenshots inspected for layout. Camera is alongside the live controls on desktop; stacked on mobile.

## Verification environment

Python 3.12.16 on Linux; FastAPI 0.165.2, Uvicorn 0.56.0, Starlette 1.10.0, Pydantic 2.14.4; Node 24.22.3; Playwright 1.62.1; headless Chromium 131. Package metadata supports Python 3.11. Actual Windows execution was not performed here.

## Not established

No claim of measured real-user ISL accuracy, universal phrase recognition, physical speaker playback, or flawless operation on the user's particular Windows webcam. The user's prior voice test confirms their previous browser voice output worked, but does not validate this build's live signing accuracy. Existing personal recordings were not supplied, so acceptance of those exact examples cannot be guaranteed. The old model is not embedded in this ZIP: import the user's exported examples.

## Reproduction

Run the server locally. `node --test tests/*.test.js` runs the deterministic tests. Python server tests use `python -m unittest discover -s tests -p test_server.py -v` after installing runtime + development requirements. Browser tests use `npm install`, `npx playwright install chromium`, then `npm run test:browser` or `npm run test:runtime` with APP_URL as needed. CHROME_BIN can point to an existing Chromium binary. No development dependencies are required to use the app.

## 2.0.1 Windows module-loading fix
Explicit JavaScript and WebAssembly response types override platform/Windows registry MIME mappings. Regression test simulates incorrect .mjs and .wasm MIME types and verifies correct responses. Other possible causes of the same browser error (missing files, wrong server, extensions) still require checking if the problem persists.
