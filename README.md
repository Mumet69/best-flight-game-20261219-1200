# Aurora Skimmer — Dawn Patrol over the Shattered Coast

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Mumet69/best-flight-game-20261219-1200/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Mumet69/best-flight-game-20261219-1200/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A complete, original flight game that runs offline in a desktop browser from
its own static files. You fly the **KS-7 Aurora Skimmer**, a little twin-engine
courier plane, over the Shattered Coast at dawn — aurora ribbons overhead,
village lights below, a lighthouse sweeping the sea, and Mount Vesper smoking
on the horizon.

![Aurora Skimmer threading the dawn rings](screenshots/01-ring-run-dawn.jpg)

## Four sorties, four different kinds of flying

| Route | The job | The decision it forces |
| --- | --- | --- |
| **1 · Dawn Ring Run** | Thread 8 glowing aurora rings | Bank early, manage energy, chase the combo |
| **2 · Cargo Coast** | Drop 5 supply crates onto island beacons | Fly low and slow; lead the drop, mind the drift |
| **3 · Storm Rescue** | Reach 4 rescue beacons in gusting crosswinds and rain | Crab into the wind, protect the hull |
| **4 · Final Approach** | One runway, one crosswind, one clean landing | Gear, flaps, flare — or go around |

Every sortie ends the same honest way: bring her home to **Home Field**.
Landing with fuel and hull to spare pays a bonus; arriving as a fireball does
not. Scores are graded S/A/B/C/D on the debrief board.

![Cockpit final approach, instruments lit](screenshots/02-cockpit-final-approach.jpg)

## Flying her

- **W / S** throttle · **A D / ← →** bank and turn · **↑ ↓** pitch
- **Mouse** gentle steering · **SHIFT** boost (burns fuel fast)
- **SPACE** drop cargo · **G** gear · **F** flaps (up / takeoff / landing)
- **C** chase ⇄ cockpit camera · **P** pause · **R** restart · **M** mute
- **1–4** pick a route · **ENTER** take off · **ESC** route board

The flight model trades throttle, pitch and bank against each other: climb
steeply and she bleeds speed toward the stall; dive and the wind rush builds.
Fuel, hull damage, crosswind gusts and a combo timer turn every sortie into a
chain of small decisions.

## What's on the panel

A full glass-and-brass cockpit: compass tape with heading bug, airspeed and
altitude tapes, artificial horizon, throttle and vertical-speed gauges, fuel
and hull meters, GEAR / FLAP / BOOST / STALL lamps, a moving map of the
Shattered Coast, mission card with objective pips, and a target diamond that
calls the turn when the next objective is off your nose.

![Cargo drop over the island beacons](screenshots/03-cargo-coast-drop.jpg)

## The world

Deterministic procedural terrain — ten islands, beaches, ridges, a flattened
home field with a lit runway, threshold keys, approach lights and PAPI-style
edge lighting — under a dawn sky with aurora, fading stars, a sunrise fixed to
the east, drifting cloud puffs, hot-air balloons and birds. Engine hum, wind
rush and mission chimes are synthesised live with WebAudio; there are no
asset files at all.

![Storm rescue in gusting rain](screenshots/04-storm-rescue-gusts.jpg)

## Run it

Serve the `game/` folder with any static file server and open it in desktop
Chrome, or open `game/index.html` through a local server. No network request,
no build step, no dependencies.

## Structure

- `game/src/config.js` — routes, scoring and flight constants
- `game/src/world.js` — Shattered Coast terrain, targets, clouds, landmarks
- `game/src/aircraft.js` — the Skimmer's flight model
- `game/src/render.js` — sky, terrain, runway, rings and the aircraft
- `game/src/hud.js` — tapes, gauges, moving map, menu and debrief
- `game/src/input.js` — keyboard and mouse controls
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/main.js` — game loop and mission logic
- `main.ts` — hands the game in: copies `game/` + `screenshots/` and writes
  the dossier with the kit's vendor library

Built for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261219-1200).
MIT licensed.
