# Sundara Wings — Archipelago Ring Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Mumet69/best-flight-game-20261219-1200/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Mumet69/best-flight-game-20261219-1200/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

You are the mail pilot of the Sundara archipelago. Thread your little
cream-and-vermilion taildragger through glowing courier rings strung over
rice terraces, a smoking volcano, a lighthouse and fishing villages; grab
parachute parcels for bonus points; skirt live storm cells; then bring her
home and land on Sundara Strip 36 before the clock runs out.

## How to play

Open `game/index.html` in a desktop browser (or serve the `game/` folder
with any static server). Pick a route on the title screen and take off.

| Control | Action |
| --- | --- |
| `A` / `D` or `←` / `→` | Bank left / right (banking is what turns the plane) |
| `W` / `S` or `↑` / `↓` | Climb / descend |
| `Shift` / `Ctrl` | Throttle up / down |
| `Space` | Boost |
| Hold mouse + move | Steer like a yoke |
| `C` | Chase / cockpit camera |
| `P` | Pause |
| `M` | Mute |
| `R` | Restart route |
| `1`–`3`, `Enter` | Choose route, take off |

## The three routes

1. **Dawn Courier** — eight wide rings over calm golden-hour water.
2. **Storm Post** — twelve rings, live storm cells and a crosswind.
3. **Night Mail** — fourteen tight rings at dusk; trust the instruments.

Threading a ring pays more the closer to dead centre you pass, and quick
rings build a combo multiplier up to ×8. Parcels are worth a detour, storm
skims pay a near-miss bonus, and the final landing is judged on alignment,
sink rate and speed — with hull and time bonuses on top. Stall too slow,
hit terrain, cook the hull in a storm or run out of light and the mail
does not get through.

## What's inside

- A hand-drawn pseudo-3D archipelago on one canvas: layered islands with
  rice terraces and flooded paddies, a volcano with a drifting smoke
  column and lava threads at dusk, a lighthouse with a rotating beam,
  villages whose windows light up, karst teeth, an atoll lagoon, boats,
  bird flocks, drifting clouds and sun glitter on the sea.
- A detailed chase-view aircraft — spinning prop disc, glass canopy with
  pilot and scarf, wing struts, spatted wheels, blinking nav lights,
  contrails, exhaust and damage soot — plus a cockpit camera with a lit
  instrument panel.
- A full HUD: compass tape with numeric heading, airspeed and altitude
  tapes, vertical speed, artificial horizon, throttle and hull bars, wind
  readout, mission card with ring pips / score / combo / clock, a chart
  minimap with the route line, target guide arrow and warning banners.
- Procedural WebAudio sound: radial engine, slipstream wind, ring chimes
  that climb with your combo, parcel pops, thunder, stall warnings and a
  victory fanfare. No audio files.
- Source split by job under `game/src/`: `world.js` (archipelago and
  routes), `terrain.js` (camera and landscape painting), `aircraft.js`,
  `hud.js`, `missions.js` (scoring and landing rules), `particles.js`,
  `audio.js`, `input.js`, `util.js`, orchestrated by `main.js`.

Static files only — no network, no external assets, no libraries.
`main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` via the kit's `buildDossier`.
