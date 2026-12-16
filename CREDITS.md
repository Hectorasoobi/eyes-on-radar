# Credits & Third-Party Asset Licences — EYES ON RADAR

## 1. Real-World Elevation Data (`public/maps/`)
- **AWS Open Data / Mapzen Elevation Tiles (Terrarium Format)**  
  URL pattern: `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`  
  Used for the stitched `512×512` DEM heightmaps (`city_bosphorus.png`, `fjord_narvik.png`, `pacific_island.png`, `desert_canyon.png`).  
  Source terrain datasets compiled by Mapzen / AWS Open Data include USGS NED, SRTM, GMTED2010, ArcticDEM, and ETOPO1 (public domain / open data per Mapzen Terrain Tiles attribution terms).

## 2. PBR Environment & Terrain Textures (`public/textures/`)
- **Poly Haven** (`https://polyhaven.com`) — **CC0 1.0 Universal (Public Domain)**:
  - `cliff_side` (`cliff_diff.jpg`, `cliff_nor.jpg`)
  - `aerial_grass_rock` (`grass_diff.jpg`, `grass_nor.jpg`)
  - `aerial_sand` (`sand_diff.jpg`, `sand_nor.jpg`)
  - `snow_02` (`snow_diff.jpg`, `snow_nor.jpg`)
  - `red_brick` (`brick_diff.jpg`)
  - `concrete_floor_02` (`concrete_diff.jpg`)
  - `rock_ground` (`terrain_normal.jpg`)
  - `asphalt_02` (`runway_asphalt.jpg`, `runway_normal.jpg`)
- **Three.js Examples** — **MIT Licence**:
  - `examples/textures/waternormals.jpg` (`waternormals.jpg`)

## 3. Aircraft Models, Cockpit Instruments, Historical Specs & Audio (FlightGear FGAddon)
- **FlightGear Official FGAddon Aircraft Packages** (`https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/`) — **GNU GPL v2+**:
  - Player & Enemy 3D `.glb` conversions in `public/models/`: `bf109-g14.glb`, `fw190-a8.glb`, `ju87-stuka.glb`, `do335-pfeil.glb`, `me262-schwalbe.glb`, `b17-fortress.glb`, `spitfire-mk2.glb` (Detlef Faber, Emmanuel Baranger, Marco Schüle et al.).
  - 28 transcoded mono `.mp3` SFX in `public/audio/` (`bf109`, `P47`, `Ju-87`, `DO-335`, `ME-262`, `F6F-Hellcat`, `Douglas-Dc3`, `f-14b`, `707`, `B-17`, `Spitfire` — see `AUDIO_CREDITS.md` for full file-by-file log).
  - 8 historical squadron livery PNGs in `public/textures/liveries/` (`bf109`, `fw190`, `Ju-87`, `ME-262`, `B-17`).
  - 4 analog cockpit dial faces in `public/textures/instruments/`: `asi.png`, `alt.png`, `compass.png`, `attitude.png` (`bf109` & `Spitfire`).
  - Historical engine/aircraft metadata verified from `*-set.xml` definitions.

## 4. PSX Airfield Diorama & Enemy Combat Models (`public/models/`)
- **Gravy Assets — PSX WWII Asset Pack** (`public/models/lobby/` & `public/models/props/`): airbase hangars, Tiger I, Kübelwagen, Flak 88, radar dish, command tent, control tower, fuel drums, cargo trucks, windsock, and props.
- **CC0 Enemy Aircraft & Naval Vessels** (`mintdotgg` / FlightGear-compatible CC0 `.glb`s): `ww2-bomber.glb`, `ww2-battleship.glb`, `ww2-carrier.glb`.

## 5. Runtime Libraries & Typography
- **Three.js** (`three` ^0.172.0) — **MIT Licence**
- **Howler.js** (`howler` ^2.2.4) — **MIT Licence**
- **Google Fonts** (`Barlow Condensed`, `Inter`, `JetBrains Mono`, `Silkscreen`) — **SIL Open Font License 1.1**
- **Custom Artwork (`public/images/`)**: `hangar-poster.jpg`, `share-card.jpg`, `squadron-emblem.jpg`, `victory-medal.jpg` (custom AI/project-generated artwork created specifically for EYES ON RADAR).
