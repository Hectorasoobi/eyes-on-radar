# Eyes On Radar

Link: https://hectorasoobi.github.io/eyes-on-radar/<br>
Made by: Sarp Göksun

![The flight deck of the USS Resolute, a picture from the running game](public/share.jpg)

## Idea
Eyes On Radar is a story you play through your own eyes, in a browser tab. It is 1942 and you are the radar officer of the aircraft carrier USS Resolute: in eight scenes you wake up, bring the commander his coffee, mark an enemy fleet on the chart, escape when two torpedoes hit, take the last fighter off a tilting deck in a storm, fight in the air and land on an island. It is for my classmates and for anyone with a laptop and about ten minutes; what makes it different is that the whole ship is one place without cuts, with nothing to install.

## Signature interaction
**The ship without a cut.** You pull off your blanket, open the cabin door by hand, and the next room is already there. From your bunk to the flight deck and up to the command center there is no loading screen and no teleport. Some things are only there to be found: the galley behind the mess, an open cabin with a card game, and Radar, the ship's cat, asleep on duty. At the end the commander writes a report about you. Minutes later the torpedoes hit, and the same ship leans over while you run out of it.

How it works: every room, door and ladder comes from one plan (`src/ship/plan.js`), and the game draws only what you can see from where you stand (`src/ship/ship.js`). When the ship leans, the code tilts the sea, the sky and the camera instead of the ship, so walking stays simple.

## Visual language
![Eight moments from the running game: the cabin, the morning sea, the command center, the alarm, the deck in the storm, the torpedo hit, the island and the sunset](docs/scenes.jpg)

- **Style:** a 1942 war film told with light: a dim cabin with one beam of sun, a pink-orange morning, a black storm, red alarm lamps, a clear sky over the island and a quiet sunset. Why: you should feel that something is changing before anybody says it.
- **Colors:** amber `#e8b564` for the title, goals and names, paper `#efe6cf` for text, night `#04060a` behind the menus. In the air `#ff6a4d` marks enemies and `#8fe3a0` friends. The light: dawn sun `#ffcba0`, ship's lamps `#ffe7c4`, alarm `#ff5538`.
- **Light and glass:** small programs on the graphics card (shaders) draw the sea, the sky and the fire. On the canopy every raindrop bends the picture behind it, and a bullet leaves a hole with splinters. The air trembles over a fire, the sea outside plays on the cabin ceiling, and on High quality the waxed floors mirror the room and the sun throws rays past whatever stands in front of it (`src/core/lens.js`, `src/game/sight.js`).
- **Clouds:** the clouds over the island are not pictures. For every point of the screen the program walks through the sky and asks how thick the cloud is there and how much sun comes through; on Low the same clouds are painted once onto the sky (`src/core/clouds.js`).
- **Fonts:** Special Elite (typewriter) for titles, Barlow Condensed for the interface, Homemade Apple (handwriting) for the letter from home.
- **How I made my images:** the posters, door signs, charts and "old photographs" on board are drawn by code. Claude Code writes each picture as SVG in `tools/ship/textures.mjs`, and it is saved as WebP. My style sentence: *"Flat 1940s print on worn paper: navy, cream, amber and one red accent, bold capitals, and now and then a dry joke."* The radar poster as a prompt: *"Draw a 1942 navy poster as SVG: a large eye whose iris is a green radar screen, amber rays on navy blue, EYES ON RADAR in heavy capitals, and a small line below: HE IS NOT LATE. ARE YOU?"*
- The surfaces of the 3D objects (wood, steel, sand), the light of the sky and the water ripples are open-licensed files.

## Technologies and libraries
In the browser:
- **three.js** draws the 3D world, loads the models and plays the movements of the crew.
- **n8ao** adds soft shadows in corners and under objects, only on High quality.

Only while the site is being made:
- **Vite** builds the site; GitHub Actions publishes it on GitHub Pages.
- **glTF Transform** and **meshoptimizer** make the 3D models small, **sharp** saves the pictures, **three-mesh-bvh** sends rays through the ship to calculate its light in advance.

There is no game engine: the story, walking, flight physics, sea, sky, faces and sound mixing are the project's own code in `src/`.

## How I worked with AI
- **Tool:** Claude Code, an agent that writes the code, starts the game and tests it.
- **Voices:** synthetic speech from [ElevenLabs](https://elevenlabs.io) (elevenlabs.io), made with the ready-made voices of the service; the radio, loudspeaker and room effects are the project's own code. The first version used Chatterbox on my own computer, but it sounded artificial when I played the game. No voice was cloned from a real person for this project.
- **The three prompts that worked best** (translated from Turkish):
  1. "It does not have to have PS1 graphics. I just want a project that makes my friends and my teacher ask: Sarp, how did you do this?"
  2. "Let us walk from room to room through open doors, no teleporting and no transition scenes. And from the command center we should see outside through the windows."
  3. One long list of changes, dictated after playing the game myself: a darker cabin with a beam of light from the porthole, doors opened slowly by hand, someone mopping the corridor, a pink-orange morning before the fog, an engine started step by step, landing by myself.
- **One thing the agent got wrong:** the blanket was a live cloth simulation, and it passed through the body. Now the game plays one recorded animation instead.
- **The most important design change:** from separate rooms with cuts to one continuous ship with open doors. Why: with a cut you watch the story, with a door you walk through it.
- **A suggestion I did not accept:** a joke about coffee as the ending. I wanted a stronger, quieter end.

## Challenges and what I learned
- New things stopped the picture for 100 to 300 milliseconds the first time they appeared. Now everything is prepared beforehand and drawn once into a tiny hidden picture (`G.prepare` in `src/game/game.js`).
- The soft shadows in the corners were the slowest part: in every picture the library drew the whole ship twice more, only to find the glass and the smoke. Now it draws only the glass and the smoke. The picture is the same, and the flight deck runs 40% faster (`onlyThin` in `src/core/view.js`).
- Every scene worked alone, but playing from start to finish showed that the ship's alarm could still be heard on the island.
- I learned that it helps more to describe what the player should see and feel than to use technical words, and that a game has to be played from start to finish to find its mistakes. Next time I would test on a weaker laptop much earlier.

## Sources and licences
Every file is listed with its source and licence in [CREDITS.md](CREDITS.md) and [AUDIO_CREDITS.md](AUDIO_CREDITS.md). In short:
- **3D models:** crew from Microsoft Rocketbox (MIT); aircraft, ships and many objects from artists on Sketchfab (CC BY 4.0) and from Poly Haven (CC0); some island plants and rocks from 3dassets.dev (CC0). The USS Resolute was built by code for this project.
- **Sounds:** BigSoundBank (CC0), ElevenLabs (elevenlabs.io), or calculated by code while the game runs, such as the ship's bell and the morse signals. **Music:** Matthew Pablo (CC BY 3.0), Emma_MA (CC0), and on the radio two records that Captain Glenn Miller's Army Air Forces band made for the soldiers in October 1943 (public domain in the United States, from the Internet Archive).
- **Fonts:** SIL Open Font License 1.1 and Apache License 2.0.

## How to run
`npm install`, then `npm run dev`, then open http://localhost:5173. `npm run build` writes the finished site to `dist/`. The game needs a computer; Chrome or Edge and headphones are best. It can also be played without a mouse: the arrow keys look around, and in the air the plane turns to its target when no key is held. `Shift+G` switches on the easy mode, which presses the keys for you. It chooses Low or High graphics by itself (change it in the menu). `Shift+0` goes on to the next of the 16 short chapters, `Shift+9` one back, `Shift+R` starts this one again, and `Shift+1` to `Shift+8` jump to a scene; `Shift+M` on board shows the picture as a wire mesh with live numbers.

## Controls
| Key | On board | In the air |
|---|---|---|
| Mouse or arrow keys | Look | Steer |
| W A S D | Walk | S / W nose up / down, A / D bank |
| Shift, Ctrl | Shift: run | Throttle up, down |
| Space | Jump | Fire (left button too), drop the torpedo |
| E | Use | Q / E rudder |
| C | Crouch | Hold to look around |
| G, Esc | Esc: menu | G: landing gear |
