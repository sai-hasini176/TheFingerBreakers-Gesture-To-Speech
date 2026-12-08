# The Finger Breakers

**Sign it. Say it.** A personal, trainable gesture-to-speech app. Teach a small vocabulary with your camera, then accepted signing attempts speak automatically in your selected voice. Renamed and rebuilt from the earlier SignBridge ISL Practice ZIP.

## Upgrade without losing your examples

**Before closing the old app, click Export examples.** Its training data lives in that browser tab and is not included in this ZIP. Keep your exported JSON. Do not copy virtual environments across projects.

Extract this ZIP into a NEW folder. Stop the old server with Ctrl+C. Start this version, then use **Import examples** to select your previous SignBridge JSON. The app preserves its legacy feature format and automatically rebuilds a valid imported model. Old-format examples require shoulders and hands visible, because that is how they were originally recorded. If no export exists, you must record new examples.

## Windows launch (Python 3.11)

1. Extract the complete ZIP; open `The-Finger-Breakers`.
2. Double-click `START_WINDOWS.bat`. It creates a private `.venv`, installs pinned Python packages, and starts the server. Internet is required for Python package installation.
3. Open http://127.0.0.1:8000 in Chrome or Edge. Keep the terminal open. Never open `index.html` directly.
4. First click **Test voice**. Select a local installed voice if possible.
5. If you see the OLD interface, stop its server, check the terminal working folder, and refresh. This release's header says THE FINGER BREAKERS.

Manual PowerShell commands in this project's root:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

If port 8000 is occupied, stop the old app or use `--port 8001` and open http://127.0.0.1:8001 instead. Browser storage is tied to the port: import your JSON if moving ports.

## Teach phrases

1. In **Teach phrases**, type the exact text to speak.
2. Press **Record an example** (it starts the camera if needed).
3. Follow the preview countdown. When it says **SIGN NOW**, perform the entire gesture during the 3-second round. Recording and inference use the SAME timed flow. Do not require a separate microphone.
4. Record at least 3 examples for each of 2 different phrases. Use natural variation while keeping framing, signing hand, and timing consistent. Prefer 5–10 examples over multiple sessions for practical testing.
5. Click **Build model**. It switches to **Sign & speak**.

New recordings track hands only; continuously visible shoulders are no longer required. One- and two-handed movements are supported within the limits of hand tracking. Verify genuine ISL with a fluent signer before calling your gestures ISL. Custom gestures can be used, but should be labelled custom gestures.

## Sign and speak automatically

1. Select the voice. Click **Start signing** next to the SAME camera preview.
2. Wait for **SIGN NOW**. Reproduce one trained gesture during the 3-second capture round. You do not need to hold perfectly still at the end.
3. The accepted label is sent directly to the chosen voice. No text confirmation or Speak button is needed.
4. Continuous mode starts another round after a short gap. Lower hands out of frame for at least 0.6 seconds before repeating the SAME phrase, or click **Allow same phrase again**.
5. **Pause signing** stops rounds; **Stop camera** releases the camera. Hiding this browser tab also stops the camera.

**Try one round** runs a single timed recognition attempt, useful for debugging. **Repeat last phrase** checks the last accepted text. **Mute speech** suppresses output while retaining captions. The microphone is never requested.

## If it does not speak

- If **Test voice** is silent: check voice choice, tab mute, system volume, browser voice support, and Mute speech.
- If Test voice works but no phrase is spoken, read the status and expand **Why was that match accepted or rejected?**
- “Tracking incomplete”: keep hands visible; old-format imports also require shoulders. Short tracking gaps are tolerated.
- “No match”: use the same hand, gesture, and timing as recording. Try Flexible tolerance, understanding this can increase false matches.
- “Two phrases look too similar”: record more distinct movements; the app cannot infer a different meaning from identical gestures.
- “Same phrase already spoken”: lower hands briefly or use the re-arm button.
- Old recordings that remain unreliable can be replaced with new hand-only recordings: export a backup, Delete all, then record again.

## Keep your examples

Export JSON before closing or replacing this app. Optional **Save examples on this device** stores coordinate examples in this browser's localStorage only after you opt in. Reload rebuilds a valid saved model. Uncheck to remove the saved device copy. Delete all removes both in-memory and saved examples. Imported data replaces current examples only after confirmation. Exported files remain on disk until you delete them yourself.

## What changed

- Replaced hidden rolling-window + very strict stillness gate with explicit timed signing rounds.
- Training and inference now use the same preparation/capture duration.
- No complete reset on a short tracking gap.
- Added a practical minimum tolerance, class-separation bounds, ambiguity rejection, and adjustable tolerance. These are engineering heuristics, not calibrated probabilities.
- New hand-local normalization improves tolerance to hand size and framing. Original 141-dimensional exports retain their old feature pipeline.
- Automatic speech is wired through a tested RecognitionSession -> VoicePlayer path, with selected voice preserved by voice URI.
- Clear Train/Live workflow, live tracking indicators, progress bar, reasons for rejection, and duplicate protection.
- Bundled MediaPipe JavaScript, WASM and tracker assets. No CDN/model network calls are needed for runtime tracking.

## Important limits

This is a personal template-matching prototype, not a pretrained or universal ISL interpreter. It cannot verify phrase meanings or ISL grammar. No user training examples are bundled. Hand tracking uses Google's pretrained vision models; your phrase model uses recorded coordinate sequences and dynamic time warping, not a newly trained neural network. New features do not model face grammar or full body-language context. Similar/unsupported movements can still be accepted. A fixed signing round does not provide free-form continuous sentence translation. Real signer accuracy has NOT been measured here. Not for emergency or consequential communication.

## Security and privacy

Camera frames are neither recorded nor sent to this server. Coordinates remain in memory unless explicitly saved/exported. Browser voices may use network services; local voices avoid that when supported. Runtime tracking assets are bundled and served from localhost. No account, key, database, executable imported model, or telemetry. Imported JSON is bounded by size, sample count, dimensions and finite-number checks. User labels use textContent. Host validation, CSP, no-framing, no-sniff, permissions and no-store headers are included. Run on loopback only; not a public deployment.

## Tests

See `TEST_REPORT.md` for checks actually run and their limits.

```powershell
node --test tests/*.test.js
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_server.py -v
```

Browser tests require Node + Playwright (`npm install`) and Chromium (`npx playwright install chromium`), plus the running server. `npm run test:browser` uses controlled landmark inputs and mocked speech. It is not a real ISL accuracy test. `npm run test:runtime` uses actual bundled tracking assets and a browser-generated test-camera feed. Optionally set `CHROME_BIN` to an installed headless Chromium and `APP_URL` to your server URL. Tests require development dependencies, not runtime use.

## Attribution

Based on VeliationAI/SignBridge, MIT. Original code is preserved under `upstream/` for reference only; active app code is at root and `web/`. Preserve `LICENSE` and `THIRD_PARTY_NOTICES.md`. Original synthetic classifier is NOT used. Google MediaPipe tracker/runtime assets retain their own Apache-2.0 terms and source metadata under `web/vendor/`. These trackers do not recognise ISL phrase meanings.
