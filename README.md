# Slip Angle

A browser drift game. The handling is a tyre-force car model (two axles, combined-slip tyres, driven rear wheels,
engine and 6-speed gearbox, self-aligning steering). It started as Drift Network's `carDriveStep` (tuned against
Drift Hunters MAX footage) and was retuned for Slip Angle: sharp turn-in that breaks the rear loose, taps for small
corrections, counter-steer that holds a drift through a long corner, instant shifts, and a manual gear that holds.
Nothing scripts the drift: slides come from what the tyres do.
Name, car, maps, UI and sounds are original.

## Play

Double-click `Play.cmd`, or run `npm start` and open http://127.0.0.1:5173 (Node 18+; no install step: Three.js is in `vendor/`).

| Key | Action |
| --- | --- |
| ↑ / W | throttle |
| ↓ / S | brake, then reverse |
| ← → / A D | steer |
| Space | handbrake |
| Left Shift / E, Left Option (Mac) or Left Ctrl (Windows) / Q | shift up / down once (the gearbox stays automatic) |
| C | camera (chase, far chase, hood, bumper) |
| R | reset car onto the road |
| T | drift settings panel: live physics sliders, each with a ? explaining it |
| M | sound on/off, U km/h / mph, H controls, Esc menu |

Drift technique: turn in with gas (or flick with the handbrake) and the rear steps out; tap the keys to adjust the
angle, tap the opposite way to counter-steer, hold the opposite way to switch the drift to the other side. Letting go
of the steering counter-steers by itself (caster). The gearbox is always automatic (up as speed rises, down as a drift
scrubs speed); a paddle shift just changes gear once, e.g. drop a gear mid-drift for more revs and push. No gear has its own top speed: drop to 1st or 2nd at any speed and the car keeps pulling at full power (the engine sits at the limiter), with extra low-gear punch and traction.

## Scoring

A chain starts when the car slides over 12° above 20 km/h. Points flow with angle × speed; the multiplier rises by
0.25 every 1.4 s of continuous drifting (up to ×5). Bonuses: ENTRY SPEED, TRANSITION, DEEP ANGLE, MAX LOCK, HIGH SPEED.
A chain banks 1.6 s after the last slide; a hard wall hit loses it. Points level you up; best chains and lap times are
saved in the browser.

## Maps

- **Ridgeback Raceway**: 2.7 km circuit in the hills: hairpins, esses, sweepers, kerbs, guardrails, lap timer.
- **Harbor District**: city grid with parks and parking lots, plus a 3 km expressway loop for top speed.
- **Proving Ground**: open skidpad with painted circles and knock-over cones.

## Code

- `src/physics.js`: the car model (retuned; `test/make-physics.mjs` would re-port Drift Network's version and undo that).
- `src/world.js`: wall segments, road queries, wall impulses. `src/layouts.js`: maps as data.
- `src/scenery.js`, `src/car.js`, `src/fx.js` (smoke, skid marks, sparks), `src/audio.js`, `src/score.js`, `src/main.js`.

## Tuning the feel

`node test/feel.mjs` measures what the handling should do (seconds to start a drift at 60/90/120 km/h, how far a tap
turns the car, a tapping driver holding 30/45-degree drifts for 8 s, counter-steer, downshift drive, no spin from a
held key, acceleration) and prints a penalty (0 = every target met). `node test/tune.mjs 40000 start.json` searches the
CAR_DRIVE numbers in parallel against those targets (about a minute); `node test/apply-tune.mjs test/out/tune-best.json`
writes them into `src/physics.js` (then `node test/physics-port.mjs --update`). Change a target, not the model, when the
feel is wrong. Try values without editing: `SET='{"muRear":1.5}' node test/feel.mjs`.

## Tests

- `npm test`: golden physics drive, handling checks, feel targets, map sanity.
- `npm run shots [circuit,city,skidpad|menu]`: headless, muted Edge drives each map and saves screenshots to `test/out/`.
- `?debug=1` exposes `window.__slip` (place, autopilot, step, hold).

