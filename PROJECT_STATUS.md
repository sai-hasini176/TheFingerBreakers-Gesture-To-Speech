# The Finger Breakers 2.0 — checkpoint

Completed: renamed/rebuilt UI, shared timed capture for training/inference, automatic selected-voice speech, diagnostics, repeat suppression/re-arm, adjustable bounded tolerance, hand-normalized features, backward-compatible old SignBridge imports, export, opt-in persistent device examples, camera lifecycle and tab-hide cleanup. Runtime vision assets bundled locally with provenance/licenses. Original source preserved in upstream/ for attribution only.

Validation details: TEST_REPORT.md. Real signing accuracy and physical audio on the user's laptop are not established. No pretrained ISL phrase model included. Existing user examples are not in this ZIP.

Run: extract to a fresh folder; stop the old server; START_WINDOWS.bat; open http://127.0.0.1:8000. Export from the old app BEFORE closing it. Import old JSON in this version. Old-format data retains its shoulder-dependent features; new hand-only examples require starting a new empty dataset, not silently mixing formats.

Next: test the user's own exported samples. Use rejection diagnostics, compare true acceptance and false matches on fresh attempts, then tune thresholds using development examples only. Do not equate synthetic engineering tests with ISL validation.

## 2.0.1 Windows module-loading fix
Explicit JavaScript and WebAssembly response types override platform/Windows registry MIME mappings. Regression test simulates incorrect .mjs and .wasm MIME types and verifies correct responses. Other possible causes of the same browser error (missing files, wrong server, extensions) still require checking if the problem persists.
