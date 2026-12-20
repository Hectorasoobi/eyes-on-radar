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
- **Lobby Classical Soundtrack (`public/audio/lobby_beethoven7_allegretto.mp3`)**: Ludwig van Beethoven, *Symphony No. 7 in A Major, Op. 92: II. Allegretto* — Leopold Stokowski & The Philadelphia Orchestra (1927, Internet Archive `BeethovenSymphonyNo.7_807`, **Public Domain Mark 1.0**; see `AUDIO_CREDITS.md`).

## Multi-Nation Aircraft (FlightGear FGAddon — GNU GPL v2+)
Converted from AC3D (`.ac`) via `scripts/harvest-nations.mjs` (source: https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/). Textures downscaled to 256px.

| Aircraft | Nation | FGAddon source | Licence |
|---|---|---|---|
| F4U-1D Corsair | USA | `F4U/Models/f4u.ac`, `lwing.ac`, `rwing.ac` | GNU GPL v2+ |
| P-47D Thunderbolt | USA | `P47/Models/p47d-30.ac` | GNU GPL v2+ |
| Hurricane Mk IIb | Great Britain | `Hurricane/Models/hurricane-ver-27.ac` | GNU GPL v2+ |
| Spitfire Mk IX | Great Britain | `spitfireIX/Models/spitfire9.ac` + `Propeller/propeller.ac` | GNU GPL v2+ |
| A6M2 Zero | Japan | `A6M2/Models/a6m2.ac` | GNU GPL v2+ |
| Ki-84 Hayate | Japan | `Ki-84/Models/ki-84.ac` | GNU GPL v2+ |

Audio: `engine_merlin.mp3` ← `spitfireIX/Sounds/merlin_rpm2.wav` (GNU GPL v2+). The P-51D Mustang was attempted but its converted mesh (~6 MB) exceeded the web budget, so it was skipped.

## Living Coastal Airbase Lobby Assets (FlightGear Scenemodels & FGData — GNU GPL v2+)
Converted from `.ac` via `scripts/harvest-lobby-fg.mjs` (sources: `https://scenery.flightgear.org/api/models/<id>/package` & `https://gitlab.com/flightgear/fgdata/`).

| Asset | File | FlightGear Source | Licence |
|---|---|---|---|
| Military Grey Open Hangar | `public/models/lobby/fg-open-hangar.glb` | Scenemodels `#904` (`military-grey-hangar-1place.ac`) | GNU GPL v2+ |
| RAF Control Tower | `public/models/lobby/fg-raf-tower.glb` | Scenemodels `#174` (`RAFTower.ac`) | GNU GPL v2+ |
| RAF C-Type Hangar | `public/models/lobby/fg-ctype-hangar.glb` | Scenemodels `#5` (`ctype.ac`) | GNU GPL v2+ |
| Ammo Bunker (Earth Covered) | `public/models/lobby/fg-ammo-bunker.glb` | Scenemodels `#851` (`AmmoBunker.ac`) | GNU GPL v2+ |
| RAF Guardroom | `public/models/lobby/fg-guardroom.glb` | Scenemodels `#7645` (`BP_guardroom.ac`) | GNU GPL v2+ |
| Military Airport Beacon | `public/models/lobby/fg-beacon-tower.glb` | Scenemodels `#217` (`beacon-mil-nt.ac`) | GNU GPL v2+ |
| MASS Radar Array | `public/models/lobby/fg-radar-array.glb` | Scenemodels `#8828` (`MASS-Radar.ac`) | GNU GPL v2+ |
| Coleman Tow Tractor | `public/models/lobby/fg-tow-tractor.glb` | Scenemodels `#721` (`coleman-tow-tractor-odrab-low-poly.ac`) | GNU GPL v2+ |
| Ground Power Unit Cart | `public/models/lobby/fg-gpu-cart.glb` | Scenemodels `#1144` (`GPU-ba.ac`) | GNU GPL v2+ |
| Airfield Crash Tender | `public/models/lobby/fg-crashtender.glb` | Scenemodels `#2056` (`crashtender.ac`) | GNU GPL v2+ |
| Horizontal Fuel Storage Tanks | `public/models/lobby/fg-fuel-tanks.glb` | Scenemodels `#5004` (`HorizTanks2.ac`) | GNU GPL v2+ |
| Military Perimeter Fence | `public/models/lobby/fg-fence.glb` | Scenemodels `#2514` (`Fence-20m-green.ac`) | GNU GPL v2+ |
| Coastal Pier (50m) | `public/models/lobby/fg-coastal-pier.glb` | FGData `Models/Maritime/Misc/pier_50m.ac` | GNU GPL v2+ |
| USS Kidd DD-661 Destroyer | `public/models/lobby/fg-destroyer-kidd.glb` | Scenemodels `#4041` (`USS_Kidd_DD661.ac`) | GNU GPL v2+ |
| LCM-6 Landing Craft | `public/models/lobby/fg-patrol-lcm6.glb` | Scenemodels `#754` (`LCM6.ac`) | GNU GPL v2+ |
| Apron Concrete Texture | `public/textures/lobby/fg_apron_concrete.jpg` | FGData `Textures/Runway/pa_tiedown.png` | GNU GPL v2+ |
| Runway Tarmac Texture | `public/textures/lobby/fg_runway_tarmac.jpg` | FGData `Textures/Runway/pa_taxiway.png` | GNU GPL v2+ |
| Airfield Grass Texture | `public/textures/lobby/fg_airfield_grass.jpg` | FGData `Textures/Terrain/airport-grass-summer.png` | GNU GPL v2+ |
| Coastal Cliff Rock Texture | `public/textures/lobby/fg_cliff_rock.jpg` | FGData `Textures/Terrain/california-rock.png` | GNU GPL v2+ |
| Ferihegy Control Tower | `public/models/lobby/fg-control-tower.glb` | Scenemodels `#1496` (`bp_ferihegy_tower.ac`) | GNU GPL v2+ |
| LIRS Military Radar | `public/models/lobby/fg-radar-lirs.glb` | Scenemodels `#8924` (`LIRS_Radar.ac`) | GNU GPL v2+ |
| ATC VHF-UHF Omni Antenna | `public/models/lobby/fg-atc-antenna.glb` | Scenemodels `#3341` (`atc_antenna_vhf-uhf-omnidi_sa.ac`) | GNU GPL v2+ |
| Fuel Depot Cisterns | `public/models/lobby/fg-fuel-depot.glb` | Scenemodels `#4597` (`Fueldep.ac`) | GNU GPL v2+ |
| Military Support Truck | `public/models/lobby/fg-mil-truck.glb` | Scenemodels `#1953` (`Military.ac`) | GNU GPL v2+ |
| Military Blast Revetment | `public/models/lobby/fg-revetment.glb` | Scenemodels `#907` (`embankment20.ac`) | GNU GPL v2+ |
| Coastal Escort Patrol Craft (PSC-9) | `public/models/lobby/fg-escort-psc9.glb` | FGData `Models/Maritime/Military/PSC9.ac` | GNU GPL v2+ |
| Military Utility Vehicle | `public/models/lobby/fg-humvee-util.glb` | FGData `Models/Military/humvee-pickup-odrab-low-poly.ac` | GNU GPL v2+ |
| Hero Tie-Down Pad Texture | `public/textures/lobby/fg_hero_pad.jpg` | FGData `Textures/Runway/pa_tiedown.png` | GNU GPL v2+ |
| Concrete Slab Texture | `public/textures/lobby/fg_concrete_slab.jpg` | FGData `Textures/Runway/pc_tiedown.png` | GNU GPL v2+ |
| Conifer Alpha Tree Atlas | `public/textures/lobby/fg_trees_conifer.png` | FGData `Textures/Trees/coniferous.png` | GNU GPL v2+ |
| Coastal Mixed Tree Atlas | `public/textures/lobby/fg_trees_mixed.png` | FGData `Textures/Trees/mixed.png` | GNU GPL v2+ |
| Classical Water Tower | `public/models/lobby/fg-water-tower.glb` | Scenemodels `#2916` (`water_tower_2.ac`) | GNU GPL v2+ |
| EDXW Brick Barracks | `public/models/lobby/fg-barracks.glb` | Scenemodels `#2845` (`EDXW_BarracksBuildingType2.ac`) | GNU GPL v2+ |
| Medium Hangar | `public/models/lobby/fg-medium-hangar.glb` | Scenemodels `#772` (`hangar3.ac`) | GNU GPL v2+ |
| Small Utility Hangar (25×20) | `public/models/lobby/fg-hangar-small.glb` | Scenemodels `#5059` (`Hangar_25_20.ac`) | GNU GPL v2+ |
| European Barn | `public/models/lobby/fg-european-barn.glb` | Scenemodels `#3232` (`european_barn.ac`) | GNU GPL v2+ |
| Coastal House 1 | `public/models/lobby/fg-coastal-house1.glb` | Scenemodels `#8812` (`generic-norwegian-house.ac`) | GNU GPL v2+ |
| Coastal House 2 | `public/models/lobby/fg-coastal-house2.glb` | Scenemodels `#8813` (`generic-norwegian-house-2.ac`) | GNU GPL v2+ |
| Barns Ness Lighthouse | `public/models/lobby/fg-lighthouse.glb` | Scenemodels `#1737` (`Barns_Ness_Lighthouse.ac`) | GNU GPL v2+ |

## 1935–1946 Multi-Nation WWII Fleet & 3D Cockpits (FlightGear FGAddon — GNU GPL v2+)
Batch-converted with `scripts/harvest-fleet.mjs` from `https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/` into Draco-compressed `.glb` exteriors (`public/models/`) and separate aligned 3D cockpit interiors (`public/models/cockpits/`). Total fleet: **65 playable aircraft** across 5 nations (**50 authentic FGAddon 3D cockpits**, 15 generic WWII 3D fallbacks). All source packages are licensed under **GNU GPL v2+**.

- **USA (20):** `F4F-Wildcat`, `Curtiss-P40`, `Bell-P-39`, `F6F-Hellcat`, `F4U`, `P47`, `p51d` (`P-51D-25NA`), `Bell-P-59`, `F80C`, `Lockheed-P38`, `F7F-Tigercat`, `Northrop-P61`, `A-26-Invader`, `Douglas-TBD-Devastator`, `TBM-Avenger`, `B-25`, `PBY-Catalina`, `B-17`, `B-24-Liberator`, `b29`
- **Germany (18):** `bf109`, `fw190`, `me163`, `He162`, `Horten-Ho-IX`, `fw189`, `Messerschmitt-BF110`, `Focke-Wulf-Ta.154`, `DO-335`, `ME-262`, `Ju-87`, `Heinkel-He-111`, `Ju-88`, `Fw200`, `DO-26`, `Heinkel-He-177`, `BV-238`, `AR-234`
- **Great Britain (12):** `Gloster-Gladiator`, `Hurricane`, `spitfireIX`, `Hawker-Tempest-V`, `Gloster-Meteor`, `Westland-Whirlwind`, `beaufighter`, `mosquito`, `Short_Empire`, `Short-Stirling`, `Handley-Page-Halifax`, `Avro-Lancaster`
- **Japan (8):** `A6M2`, `Kawasaki-Ki-61-Hien`, `Mitsubishi-J2M`, `Ki-84`, `j7w`, `Aichi-D3A`, `Nakajima-B5N`, `Aichi-M6A`
- **USSR (7):** `Polikarpov-I16`, `Mig-3`, `La-5`, `yak3`, `IL-2`, `Tu-SB2bis-M103`, `PE-8`

Primary FGAddon contributors include Emmanuel Baranger (Helijah), Detlef Faber, Marco Schüle, Erik Hofman, Bertrand Augras, Vivian Meazza, Ron Jensen, and FlightGear community authors. Full per-aircraft manifest: `src/data/fleetManifest.json`.
