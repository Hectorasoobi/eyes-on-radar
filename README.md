[readmenow.md](https://github.com/user-attachments/files/36505995/readmenow.md)
# EYES ON RADAR

**Live Site:** https://hectorasoobi.github.io/eyes-on-radar/

**Made by:** Sinan Sarp Göksun (24MISY1025)

## Idea

**EYES ON RADAR** is a 1940's era 3D flight combat and tactical radar web game that runs directly in the browser with a stylized 450p PlayStation 1 / retro filmic aesthetic. The project was inspired by a *War Thunder* style tank simulation game I had previously been developing this project was conceived as its aerial counterpart ("air half"), with the long term goal of eventually merging these separate ground, air, and tactical projects into one unified combined arms game. Built for aviation enthusiasts and retro game fans, it combines a living WWII airfield hangar, a physical tactical command tent, and 16 km × 16 km real world satellite elevation theaters (*Pacific Atoll*, *Norwegian Fjord*, *El Alamein*, and *Bosphorus Metropolis*).

## Signature Interaction

The project's signature interaction is the **Tactical Command Tent & Seamless Sortie Launch**: inside the 3D Hangar airfield, visitors click the **Radar Command Tent** (or `RADAR OPS`) to step directly over a weathered, riveted 1940s military tactical map table. On this interactive parchment grid, players flip the physical radar power switch, click pulsing enemy blips directly on the 3D chart to inspect historical mission briefings, and trigger a dramatic multi beat camera transition straight onto the runway for takeoff. In flight, players can also cycle extreme live weather shaders (`[U]` key: *Sunny God Rays*, *Storm & Mirror Wet Rain*, *Dense Fog*, and *Blizzard Snow*) and switch between 3rd person chase, reflector gunsight (`[V]`), and free look (`[C]`) cameras.

## Visual Language

* **Style & Rationale:** A **1940s War Film meets 450p PS1 Retro** aesthetic. Rendering into a 450p offscreen HDR buffer with 4×4 ordered Bayer dithering, subtle Kodachrome color grading, and selective bloom gives the game a distinct, painterly identity while keeping 16 km 3D terrains and large enemy formations smooth on both desktop and mobile browsers.
* **Color Palette:**
  * Deep Navy: `#0D1B2A`
  * Steel Panel: `#171E26`
  * Sunset Coral: `#FF6B4A`
  * Amber Gold: `#FFB86C`
  * Phosphor Green: `#45E68B`
  * Vintage Brass: `#D4A359`
  * Danger Red: `#D94336`
  * Warm Parchment: `#E6E2D6`
* **Typography:** Crisp monospace and military stencil inspired sans serif UI typography designed for high contrast over dark steel HUD panels, analog cockpit dials, and radar readouts.
* **Textures & Visual Assets:** Rather than using stock photos, all UI sprites, explosions, flak starbursts, runway markings, parchment radar grids, and building facades are generated procedurally via HTML5 Canvas (`src/vfx/psxTextures.js`, `src/world/CityBuilder.js`), combined with open licensed PBR terrain textures and custom GLSL shaders (`TerrainShader.js`, `CloudDeck.js`, `psxPipeline.js`).

## Technologies and Libraries

1. **Three.js (`v0.172.0`):** Powers the entire 3D WebGL engine—including the 16 km × 16 km satellite heightmap terrains, custom GLSL mountain/water/cloud/post processing shaders, 3D aircraft models, dynamic lighting, and interactive raycasting on the tactical radar table.
2. **Howler.js (`v2.2.4`):** Manages the spatial, multi layered WWII audio engine—driving dynamic throttle responsive propeller and jet engine loops, cannon gunfire, explosions, flak bursts, air raid sirens, and weather ambience with clean mute and browser unlock handling.
3. **Vite (`v6.1.0`):** Serves as the build tool and development bundler, compiling modular ES JavaScript and relative asset paths cleanly into a static `dist/` bundle for GitHub Pages deployment.

## How I Worked with AI

* **Tools & Infrastructure Used:** Gemini (for architecture planning, shader diagnosis, prompt engineering, and documentation), Antigravity coding agents (Claude Opus / Sonnet and Gemini models for iterative implementation), and the free cloud servers included with Google's AI Pro subscription for rendering, asset processing, and build workflows.
* **Three Prompts That Worked Best:**
  1. *RealWorld Terrarium DEM + Triplanar Mountain Shader Prompt:* Replaced flat procedural hills with 16 km × 16 km real world AWS Terrarium elevation maps (Bora Bora, Narvik, Sinai, Bosphorus) and slope based rock/snow shaders.
  2. *Surgical 6 File Shader & Post Processing Fix Prompt:* Diagnosed from live screenshots why the sky was clipping to milk white (double tonemapping + low bloom threshold) and fixed sky/ocean reflections, cloud lighting, and zebra striped mountain artifacts in one pass.
  3. *FGAddon Authentic Audio Migration Prompt:* Replaced synthetic Web Audio oscillators with real per aircraft WWII engine and weapon recordings from the open source FlightGear FGAddon repository.
* **One Thing the Agent Got Wrong and I Fixed:** After adding the PS1 vertex snapping shader (`applyPsxMaterial`), flat runway slabs and hangar concrete aprons began clipping and Z fighting with the terrain grid underneath, and the Ju-87 Stuka floated above its wheel chocks. I diagnosed the root cause (independent vertex snapping on flat ground plates and bounding box pivot offsets) and directed a targeted fix disabling vertex snap on flat aprons and grounding aircraft using visible mesh bounds.
* **Most Important Design Change (First Version to Final):** Moving from a simple low poly arcade sea shooter with synthetic sounds to a full **1940s War Thunder–inspired simulator** featuring a living airfield lobby, a *"Strike from the Skies"* inspired riveted tactical radar table, real satellite terrains, authentic FGAddon aircraft/audio, and a 450p filmic shader pipeline.
* **Something the AI Suggested That I Didn't Accept:** The AI suggested using an automated browser testing agent on every edit and keeping a heavy exterior tent preview camera step before entering the radar table. I rejected both—disabling the browser agent to save quota and prevent unnecessary loops, and switching to direct to table radar entry for faster, more immersive UX.

## Challenges and What I Learned

* **Working Within Strict AI Token & Quota Limits:** I had many more features planned (an expanded multi nation roster, deeper custom bot battles, and multiplayer foundations), but running up against AI token and rate limits forced me to prioritize high impact visual and gameplay systems, write surgically focused prompts, and manage scope realistically.
* **Balancing Fidelity with Browser & Mobile Performance:** Rendering 16 km terrains, 2,000+ instanced city buildings, volumetric style cloud decks, and real time shadows in a browser taught me how critical instancing (`THREE.InstancedMesh`), mipmapping, anisotropic filtering, and low resolution offscreen render targets are.
* **Debugging WebGL Shaders Visually:** Learning to read visual bugs—like double tonemapping making clouds muddy or a low bloom threshold blowing out an HDR Preetham sky—helped me direct AI agents with surgical precision instead of vague requests.
* **Managing Static Hosting Constraints:** Building for GitHub Pages with Vite reinforced the importance of relative asset paths (`base: './'`), case sensitive filenames, and keeping media assets lightweight.

## Sources and Licences

* **3D Aircraft Models & Historical WWII Audio:** Sourced from the open source **FlightGear FGAddon** repository (`https://svn.code.sf.net/p/flightgear/fgaddon/trunk/Aircraft/`) under the **GNU General Public License v2+ (GPLv2+)**. Full per aircraft and per sound file attributions are listed in [`CREDITS.md`](./CREDITS.md) and [`AUDIO_CREDITS.md`](./AUDIO_CREDITS.md).
* **Real World Elevation Heightmaps:** Sourced from **AWS Open Data Terrain Tiles (Mapzen Terrarium DEM)** (public open elevation dataset).
* **PBR Surface Textures (Terrain, Asphalt, Water Normals):** Sourced from **Poly Haven** under the **CC0 1.0 Universal (Public Domain)** licence, supplemented by custom procedural HTML5 Canvas textures written for this project.
