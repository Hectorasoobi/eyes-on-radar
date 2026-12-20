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
| `ui_click.mp3` | 2.5 KB | `bf109/Sounds/click.wav` | 0.15 s | Radar switch, dial/help toggle & pause click |
| `rumble.mp3` | 13.8 KB | `ME-262/Sounds/rumble.wav` | 3.84 s (trimmed to 1.10 s) | Scramble & GTA transition beats |
| `siren.mp3` | 23.6 KB | `P47/Sound/energizer.wav` | 1.95 s | Airfield Scramble defense klaxon |
| `starter.mp3` | 26.7 KB | `bf109/Sounds/merlin_starter.wav` | trimmed to 2.20 s | Engine crank/ignition on initial runway throttle-up |
| `runway_roll.mp3` | 31.7 KB | `Douglas-Dc3/Sounds/Roulage.wav` | trimmed to 3.50 s | Tarmac wheel/airframe roll loop on runway |
| `bomb_whistle.mp3` | 19.6 KB | `F6F-Hellcat/Sounds/missile.wav` | trimmed to 1.60 s | Falling bomb ordnance release whistle |
| `flaps.mp3` | 16.0 KB | `bf109/Sounds/flaps.wav` | trimmed to 1.30 s | Flaps toggle (`[V]`) actuator |
| `airframe_hit.mp3` | 8.3 KB | `Ju-87/Sounds/airframe-torsion.wav` | trimmed to 0.65 s | Player airframe impact / flak hit crunch |
| `rain_storm.mp3` | 20.2 KB | `707/Sounds/rain.wav` | 8.0 s loop | Torrential storm rain ambience (Lobby & Flight `RAINY` weather) |
| `thunder.mp3` | 36.1 KB | `f-14b/Sounds/aircraft-explode.wav` | 3.6 s (down-pitched & echoed) | Distant rolling thunderclap synced to storm lightning flashes |
| `blizzard_wind.mp3` | 39.7 KB | `Douglas-Dc3/Sounds/Vent.wav` | 8.0 s loop | Howling winter blizzard wind ambience (`SNOWY` weather) |
| `bomber_drone.mp3` | 20.5 KB | `B-17/Sounds/running.wav` | 7.0 s loop | Heavy multi-engine B-17 formation drone (proximity modulated) |
| `gun_spitfire.mp3` | 12.5 KB | `Spitfire/Sounds/gunfire_1.wav` | 1.2 s | Enemy Spitfire Mk II wing machine gun fire |
| `gun_b17.mp3` | 6.2 KB | `B-17/Sounds/gunfire.wav` | 1.2 s | Enemy B-17 defensive waist/tail turret gunfire |

---

## Historical Squadron Livery Textures (`public/textures/liveries/`)

Resized to `256px` crisp PS1 nearest-neighbor PNGs from FlightGear FGAddon under GNU GPLv2+:

| Output File (`public/textures/liveries/`) | Size | FGAddon Source Path | Used By |
|---|---:|---|---|
| `bf109_jg53.png` | 56.3 KB | `bf109/Models/Liveries/bf109g2.png` | Bf 109 G-14 (`FGAddon Ace Livery`) |
| `bf109_trop.png` | 55.0 KB | `bf109/Models/Liveries/bf109g3.png` | Bf 109 G-14 (`FGAddon Frontline Camo`) |
| `fw190_jg2.png` | 120.8 KB | `fw190/Models/Liveries/fw190-1b.png` | Fw 190 A-8 (`FGAddon Ace Livery`) |
| `fw190_winter.png` | 90.5 KB | `fw190/Models/Liveries/fw190-1d.png` | Fw 190 A-8 (`FGAddon Frontline Camo`) |
| `ju87_trop.png` | 119.5 KB | `Ju-87/Models/Liveries/2048x2048/S2+HU.png` | Ju 87 B-2 Stuka (`FGAddon Ace Livery`) |
| `me262_kg54.png` | 72.6 KB | `ME-262/Models/Liveries/2048x2048/KG54.png` | Me 262 A-1a (`FGAddon Ace Livery`) |
| `b17_memphis.png` | 79.2 KB | `B-17/Models/Liveries/2048x2048/Memphis-Belle.png` | B-17 Flying Fortress Combat Box Lead/Wing |
| `b17_398bg.png` | 131.5 KB | `B-17/Models/Liveries/2048x2048/398bg.png` | B-17 Flying Fortress Combat Box Alt Wing |

---

## 1940s Cockpit Instrument Dial Textures (`public/textures/instruments/`)

Resized to `256×256` RGBA PNGs from FlightGear FGAddon under GNU GPLv2+:

| Output File (`public/textures/instruments/`) | Size | FGAddon Source Path | HUD Gauge |
|---|---:|---|---|
| `asi.png` | 93.2 KB | `bf109/Models/Instruments/asi750-ger/asi750.png` | Airspeed Indicator (`IAS km/h`) |
| `alt.png` | 28.1 KB | `bf109/Models/Instruments/alt-ger/alt-ger.png` | Dual-Hand Altimeter (`ALT m`) |
| `compass.png` | 43.6 KB | `Spitfire/Models/compass-p11.png` | Rotating Magnetic Compass (`HDG°`) |
| `attitude.png` | 34.2 KB | `bf109/Models/Instruments/att-ger/att-ger.png` | Artificial Horizon (`ATT` Pitch/Bank) |

---

## Aircraft Historical Spec Metadata (`*-set.xml`)

Verified designations & engine metadata referenced from:
- `bf109/bf109g-set.xml` (Detlef Faber, Marco Schüle)
- `fw190/fw190a8-set.xml` (Detlef Faber)
- `Ju-87/ju87-set.xml` (Emmanuel Baranger)
- `DO-335/do335-set.xml` (Emmanuel Baranger)
- `ME-262/me262-set.xml` (Emmanuel Baranger)

---

## Environment & Terrain PBR Textures (`public/textures/`)

| Output File (`public/textures/`) | Size | Source & License | Used By |
|---|---:|---|---|
| `waternormals.jpg` | 243.0 KB | Three.js `examples/textures/waternormals.jpg` (**MIT**) | Reflective animated ocean (`Water.js`) |
| `terrain_normal.jpg` | 205.7 KB | Poly Haven `rock_ground` (`nor_gl_1k`, resized 512×512) (**CC0**) | Legacy/shared rock micro-relief normal map |
| `runway_asphalt.jpg` | 67.8 KB | Poly Haven `asphalt_02` (`diff_1k`, resized 512×512) (**CC0**) | Weathered 1,200 m airfield runway surface |
| `runway_normal.jpg` | 81.7 KB | Poly Haven `asphalt_02` (`nor_gl_1k`, resized 512×512) (**CC0**) | 1,200 m runway tarmac surface normal detail |
| `terrain/cliff_diff.jpg`, `cliff_nor.jpg` | 39.5 KB / 69.7 KB | Poly Haven `cliff_side` (1k resized 512×512) (**CC0**) | Triplanar geological cliff & ridge rock shader |
| `terrain/grass_diff.jpg`, `grass_nor.jpg` | 62.8 KB / 91.6 KB | Poly Haven `aerial_grass_rock` (1k resized 512×512) (**CC0**) | Pacific jungle, Nordic tundra & Bosphorus hills |
| `terrain/sand_diff.jpg`, `sand_nor.jpg` | 53.5 KB / 97.3 KB | Poly Haven `aerial_sand` (1k resized 512×512) (**CC0**) | El Alamein dunes & Pacific coral beaches |
| `terrain/snow_diff.jpg`, `snow_nor.jpg` | 14.5 KB / 96.0 KB | Poly Haven `snow_02` (1k resized 512×512) (**CC0**) | Norwegian Fjord wind-swept upper peaks |
| `terrain/brick_diff.jpg` | 31.2 KB | Poly Haven `red_brick` (1k resized 512×512) (**CC0**) | 1940s Bosphorus masonry building facades |
| `terrain/concrete_diff.jpg` | 74.2 KB | Poly Haven `concrete_floor_02` (1k resized 512×512) (**CC0**) | 1940s Bosphorus urban stone paving |

---

## Real-World Elevation DEM Heightmaps (`public/maps/`)

All 4 elevation heightmaps are stitched `512×512` RGB Terrarium PNGs fetched via `scripts/fetch-maps.mjs` from **AWS Open Data / Mapzen Elevation Tiles** (`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`):

| Output File (`public/maps/`) | Size | Grid (`z/x/y`) | Real-World Region & Theater |
|---|---:|---|---|
| `city_bosphorus.png` | 400.9 KB | `12 / (2377..2378, 1534..1535)` | Istanbul Bosphorus Strait & Golden Horn (`BOSPHORUS_CITY`) |
| `fjord_narvik.png` | 283.3 KB | `11 / (1122..1123, 482..483)` | Norwegian Ofotfjord / Narvik Peaks (`NORWEGIAN_FJORD`) |
| `pacific_island.png` | 416.8 KB | `12 / (321..322, 2237..2238)` | Bora Bora Volcanic Pacific Atoll (`PACIFIC_ATOLL`) |
| `desert_canyon.png` | 247.4 KB | `11 / (1215..1216, 854..855)` | Sinai Rocky Desert Canyons (`EL_ALAMEIN`) |

## Coastal Airbase Lobby Ambience (FlightGear FGData — GNU GPL v2+)
| File | FGData Source | Usage |
|---|---|---|
| `public/audio/sea_waves.mp3` | `Sounds/wave.wav` | Coastal surf loop in Hangar Lobby (weather-scaled) |
| `public/audio/flyby_formation.mp3` | `Sounds/prop.wav` | Subtle Doppler formation flyby in Hangar Lobby |

## Expanded 1935–1946 Fleet Shared Audio Banks (FlightGear FGAddon — GNU GPL v2+)
Harvested via `scripts/harvest-fleet.mjs` (`64–72 kbps`, 22.05 kHz mono MP3, lazy-loaded per aircraft role):

| Output File (`public/audio/`) | Size | FGAddon Source Path | Used By |
|---|---:|---|---|
| `engine_heavy_bomber.mp3` | ~20 KB | `B-17/Sounds/running.wav` | 4-engine heavy bombers (`B-17`, `B-24`, `B-29`, `Lancaster`, `Halifax`, `Stirling`, `He 177`, `Pe-8`, `BV 238`) |
| `engine_twin_radial.mp3` | ~48 KB | `B-25/Sounds/R2600-running.wav` | Twin radial heavy fighters & medium bombers (`B-25`, `A-26`, `P-61`, `F7F`, `He 111`, `Ju 88`, `Fw 189`, `Beaufighter`) |
| `engine_allison_v12.mp3` | ~40 KB | `Curtiss-P40/Sounds/running.wav` | Allison V12 fighters (`P-40E`, `P-39Q`, `P-38L`) |
| `engine_soviet_inline.mp3` | ~48 KB | `IL-2/Sounds/running.wav` | Soviet V12 inline aircraft (`MiG-3`, `Yak-3`, `Il-2M3`, `SB-2M-103`) |
| `engine_jet_early.mp3` | ~48 KB | `Gloster-Meteor/Sounds/running.wav` | Early Allied & Axis turbojets (`Meteor F.3`, `F-80C`, `P-59A`, `He 162`, `Ar 234`) |
| `engine_patrol_boat.mp3` | ~48 KB | `PE-8/Sounds/running.wav` | Maritime patrol & flying boats (`PBY-5A Catalina`, `Short S.23 Empire`, `Do 26`, `Fw 200 Condor`) |
| `gun_heavy30.mp3` | ~5 KB | `IL-2/Sounds/gunfire.wav` | Heavy 23mm/30mm autocannon fire (`Il-2M3`, `Me 262`, `Ho 229`, `MiG-3`, `Yak-3`) |

## Lobby Soundtrack (Public Domain Mark 1.0)
| Output File (`public/audio/`) | Size | Duration | Source & Attribution | Usage |
|---|---:|---:|---|---|
| `lobby_beethoven7_allegretto.mp3` | 3.46 MB | 10:05 | **Ludwig van Beethoven — Symphony No. 7 in A Major, Op. 92: II. Allegretto** — Leopold Stokowski & The Philadelphia Orchestra (recorded April 1927, Victor 6670-74; transfer via Internet Archive [`BeethovenSymphonyNo.7_807`](https://archive.org/details/BeethovenSymphonyNo.7_807), **Public Domain Mark 1.0**) | Lazy-loaded Lobby / Hangar music (ducked to 40% in Radar Tent, fades out on mission launch) |
