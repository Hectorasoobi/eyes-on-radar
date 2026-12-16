# Audio Credits & License Log — EYES ON RADAR

All in-game aircraft engines, weaponry, mechanical SFX, airflow, and explosion recordings in `public/audio/` are derived from **FlightGear Official FGAddon** open-source aircraft packages (`https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/`) and bundled cleanly via **Howler.js** (`howler` ^2.2.4, MIT).

- **Source Repository:** `https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/`
- **License:** GNU General Public License v2 or later (**GPLv2+**)
- **Format:** Transcoded to mono `.mp3` (96–128 kbps, 44.1 kHz) via `ffmpeg` for fast web & mobile loading (`507.6 KB` total across 17 files).

---

## Audio Asset Mapping Table

| Output File (`public/audio/`) | Size | FGAddon Source Path | Original Duration | Used By (Aircraft / Event) |
|---|---:|---|---:|---|
| `engine_db605.mp3` | 54.7 KB | `bf109/Sounds/merlin_rpm2.wav` | 3.94 s | **Bf 109 G-14** (`bf109_g14`) — Lobby idle & in-flight engine |
| `engine_radial.mp3` | 82.5 KB | `P47/Sound/doublewasp.wav` | 5.98 s | **Fw 190 A-8** (`fw190_a8`) — Lobby idle & heavy radial flight engine |
| `engine_stuka.mp3` | 79.7 KB | `Ju-87/Sounds/rpm2.wav` | 5.76 s | **Ju 87 B-2 Stuka** (`ju87_stuka`) — Lobby idle & dive-bomber engine |
| `engine_do335.mp3` | 62.2 KB | `DO-335/Sounds/running.wav` | 4.49 s | **Do 335 A-0 Pfeil** (`do335_pfeil`) — Lobby idle & tandem piston engine |
| `engine_me262.mp3` | 51.8 KB | `ME-262/Sounds/running-high.wav` | 3.72 s | **Me 262 A-1a** (`me262_schwalbe`) — Lobby idle & Jumo 004 turbojet |
| `gun_mg.mp3` | 5.3 KB | `bf109/Sounds/gunfire_1.wav` | 3.76 s (trimmed to 0.28 s) | **Bf 109 G-14**, **Ju 87 B-2 Stuka** — Nose/wing machine gun fire |
| `gun_cannon20.mp3` | 6.6 KB | `ME-262/Sounds/gunfire.wav` | 1.59 s (trimmed to 0.34 s) | **Fw 190 A-8**, **Do 335 A-0**, **Me 262 A-1a** — Heavy 20mm/30mm cannons |
| `explosion.mp3` | 34.0 KB | `f-14b/Sounds/aircraft-explode.wav` | 2.10 s | Target destruction, bomb blast & aircraft crash (distance attenuated) |
| `flak.mp3` | 7.9 KB | `F6F-Hellcat/Sounds/bomb.wav` | 0.50 s | Enemy & shipboard AA flak bursts (distance attenuated) |
| `gear.mp3` | 21.8 KB | `bf109/Sounds/gear.wav` | 9.17 s (trimmed to 1.80 s) | Landing gear deploy/retract (`[G]` / auto-gear) & bomb latch release |
| `touchdown.mp3` | 4.1 KB | `f-14b/Sounds/tyre-squeal.wav` | 0.28 s | Runway wheel touchdown impact |
| `wind.mp3` | 18.1 KB | `Ju-87/Sounds/wind.wav` | 1.47 s | Airborne cockpit airflow loop (airspeed modulated) |
| `stall.mp3` | 34.0 KB | `Ju-87/Sounds/stall.wav` | 2.85 s | Aerodynamic stall shudder warning loop |
| `hit_impact.mp3` | 5.0 KB | `f-14b/Sounds/fuselage-strike.wav` | 0.44 s (trimmed to 0.35 s) | Bullet/cannon hit confirmation |
| `ui_click.mp3` | 2.5 KB | `bf109/Sounds/click.wav` | 0.15 s | Radar switch & mission contact selection |
| `rumble.mp3` | 13.8 KB | `ME-262/Sounds/rumble.wav` | 3.84 s (trimmed to 1.10 s) | Scramble & GTA transition beats |
| `siren.mp3` | 23.6 KB | `P47/Sound/energizer.wav` | 1.95 s | Airfield Scramble defense klaxon |
