# Security boundaries

Run on loopback (127.0.0.1) only. No public deployment hardening is claimed. Imported JSON never executes code and is bounded by 4 MB, 150 samples, 24 frames, 141 finite bounded coordinates per frame, and 80-character labels. Labels are inert text. Threshold dictionaries avoid object-prototype collisions. Bundled trackers and JavaScript are served locally with self-only script/connect policy (WASM compilation explicitly permitted). No-framing and microphone-denial policies apply. The selected speech provider can still contact the network independently of application fetches.

Coordinates are personal motion data. Opt-in device saving uses localStorage without encryption. Anyone with access to that browser profile can access them. Clear/Delete removes local copies but cannot delete separately exported files. Do not record others without consent. No external error reporting is configured. Avoid sensitive phrase labels on shared computers.

Remote development tooling and Python packages remain dependency trust boundaries. Dependency auditing reports known vulnerabilities only and does not prove security. Host validation permits localhost, 127.0.0.1 and the testclient host. No API accepts camera uploads or arbitrary URLs.

Report issues privately to your own project maintainer; no contact address is invented here.
