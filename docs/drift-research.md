# Drift handling research (2026-11-30)

Behavioural traits of popular drift games and real drifting, used as tuning targets for Slip Angle.
No game publishes its handling internals; numbers below are real-world data or community descriptions.

## Real world (Formula Drift, research)
- Steering lock: stock ~20-25 deg, angle kits ~60-70 deg (pros ~60, some ~70).
  [FD: evolution of steering angle](https://news.formulad.com/2015/behind-the-scenes/the-evolution-of-steering-angle-by-larry-chen/)
- Entry speeds up to ~130 km/h (Long Beach, Irwindale).
  [Driving Line: Long Beach recap](https://www.drivingline.com/articles/formula-drift-long-beach-2018-recap/)
- Judged on angle held smoothly and smooth lock-to-lock transitions.
  [Racer: FD 2026 format](https://racer.com/2026/04/08/formula-drift-announces-major-competition-format-changes-in-partnership-with-race-data-labs)
- A drift is an unstable equilibrium: rear tyres saturated, counter-steer applied, throttle steers the car.
  [Stanford DDL thesis](https://ddl.stanford.edu/publications/thesis/dynamics-and-control-drifting-automobiles)

## Games
- CarX Drift Racing Online: keyboard tunes max steering lock 56-60 deg; hidden auto-countersteer;
  keyboard players complain it wiggles. [tuning](https://steamah.com/carx-drift-racing-online-tuning-guide-for-keyboard-all-cars/),
  [wiggle complaint](https://steamcommunity.com/app/635260/discussions/0/1470841715932979916)
- Assetto Corsa gamepad assist mod: steering targets the front tyres' peak slip, self-steer imitates caster,
  steering rate 30-60% (lower for keyboard), warns strong countersteer overcorrects into spins.
  [AC Advanced Gamepad Assist](https://github.com/adam10603/AC-Advanced-Gamepad-Assist)
- Forza Horizon: "Normal" steering assists countersteer; players complain of too much grip in 1st, over-rotation in 2nd/3rd.
  [Forza forums](https://forums.forza.net/t/steering-normal-or-simulation/98148)
- Gran Turismo 7: controller countersteer assist keeps angle in check.
  [GTPlanet](https://www.gtplanet.net/forum/threads/counter-steering-assistance-controller.406625)
- Need for Speed: brake-to-drift (2015), gas-to-drift lift-and-reapply (Heat).
  [Gamer Matters](https://gamermatters.com/thank-god-need-for-speed-heats-handling-model-is-as-good-as-it-was-promised-to-be/)
- Inertial Drift: four pillars: entry, exit, transition, gaining angle; avoids railroading assists.
  [GamingBolt interview](https://gamingbolt.com/inertial-drift-interview-twin-stick-drifts)
- BeamNG: separate keyboard grip/drift steering filters; speed-based steering limiting hurt countersteer.
  [BeamNG forum](https://www.beamng.com/threads/remove-the-slower-pad-and-keyboard-steering-when-using-a-filter.83377)
- Arcade pattern (dev write-ups): keys set a target yaw rate in a drift, counter-steer assist, capped angular acceleration.
  [Unity forum](https://forum.unity.com/threads/how-would-you-implement-a-car-drifting-arcade-game-mechanic.1466441/)

## Where Slip Angle stands (test/drift-bench.mjs)
| Target | Slip Angle |
| --- | --- |
| Counter-steer lock 55-65 deg | 65 deg |
| Wheels follow the slide hands-off, no wiggle | yes, 0 oscillations |
| Transition right->left 0.6-1.2 s, no big overshoot | 0.8-0.9 s, no overshoot |
| Lifting off reduces angle and tightens the line | 35 -> 21 deg, tighter |
| Handbrake tap at 60 km/h: 20 deg within ~0.5 s, little speed loss | 0.53 s, no speed loss |
| Brake-tap / lift-off entry at 110 km/h | 0.53 s / 0.60 s |
| Grip recovery without snap | 1.3 deg snap |
| 40 deg drift held at 130 km/h | yes |

Deliberately different, at the owner's request: no settle/limit on rotation (deep-angle control lets the
driver rotate past 90 deg by hand), drifts keep their speed, and 1st/2nd have extra grip and power.
