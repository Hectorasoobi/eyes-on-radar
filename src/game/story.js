// Scene order, clean starts for every scene, and jumping between them.
import { buildMirror } from './mirror.js';
import { G } from './game.js';
import { ui } from './ui.js';
import { chapters } from './chapters.js';
import { audio } from './audio.js';
import { people as crowd } from '../ship/nav.js';
import { cast } from '../ship/crew.js';
import { prepareWake, wake1, walk2, walkCast, always, roomSound } from './mission1.js';
import { buildAction, commandCast, command3, impact4, escape5 } from './mission1b.js';
import { takeoff6, dogfight7, parkBlocks } from './mission1c.js';
import { buildAir, park, hideAir } from './air.js';
import { buildBoarding } from './boarding.js';
import { island8, buildPlume } from './mission1d.js';
import { buildBoats } from './evening.js';
import { boatload } from './boats.js';
import { buildIsle } from './isle.js';
import { BOOMS } from './boom.js';
import { makeMug } from './hands.js';
import { buildRadio, buildTelevision, setsTick, setsReset } from './sets.js';
import { buildGlitter, sightTick } from './sight.js';
import { cabinItems, makeMop } from './morning.js';
import { buildThief, thiefClear } from './thief.js';
import { lampsOff } from './fx.js';
import { buildDeck, deck, deckTick } from './deck.js';
import { buildCarrier } from './carrier.js';
import { BASE } from '../story/moods.js';
import { buildStorm, stormTick } from './storm.js';
import { buildLife, lifeTick, lifeReset } from './life.js';
import { murmurTick, murmurReset } from './murmur.js';
const scenes = [wake1, walk2, command3, impact4, escape5, takeoff6, dogfight7, island8];
let restOk;
const rest = new Promise((ok) => (restOk = ok));
G.st = (k) => {
  G.state[k] = G.time;
};
// The weather outside. Changes slowly within a story and at once after a jump.
const MOODS = {
    dawn: { dawn: 1, bank: 0, murk: 0, near: 0.0013, speed: 9, swell: 1, gloom: 0, rain: 0 }, // a pink morning
    haze: { dawn: 0.5, bank: 1, murk: 0.12, near: 0.0032, speed: 9, swell: 1.3, gloom: 0.1, rain: 0 }, // the fog bank reaches the ship
    storm: { dawn: 0, bank: 1, murk: 0.3, near: 0.0072, speed: 9, swell: 1.9, gloom: 1, rain: 1 }, // and swallows the sun: dark, wet, grey
    fight: { dawn: 0, bank: 1, murk: 0.12, near: 0.0052, speed: 3, swell: 1.7, gloom: 0.94, rain: 1 },
    hunt: { dawn: 0, bank: 1, murk: 0.1, near: 0.0036, speed: 9, swell: 1.9, gloom: 1, rain: 1 }, // the fog tears open and the enemy stands in it
  },
  SKY = ['', 'dawn', 'dawn', 'haze', 'hunt', 'fight', 'fight', 'fight', 'dawn'];
G.mood = (name, t = 0, c = null) => {
  const m = G.ship.sea.mood,
    to = MOODS[name] ?? name;
  if (!t || !c) return Object.assign(m, to);
  const a = { ...m };
  return c.side((s) =>
    s.tween(t, (k) => {
      for (const n in to) m[n] = a[n] + (to[n] - a[n]) * k;
    }),
  );
};
const clean = () => {
  const { ship, view, player } = G,
    fx = view.fx;
  G.hush?.();
  G.speaking = null;
  G.uses.clear();
  G.ticks.clear();
  G.control = null;
  G.state = {};
  ui.clear();
  audio.score(null, { fadeOut: 0.8 });
  audio.clear(1);
  G.speed = 1;
  ship.setList(0);
  Object.assign(ship, { alarmOn: false, blackout: 0, lampK: 1, flicker: 0, expoK: 1 });
  Object.assign(fx.lids, { value: 1 });
  for (const k of ['blur', 'white', 'dbl', 'bars']) fx[k].value = 0;
  fx.sat.value = 1;
  Object.assign(player, {
    free: true,
    look: true,
    speed: 1,
    slow: 1,
    drift: 0,
    list: 0,
    wet: 0,
    shake: 0,
    auto: null,
    fov: 66,
    low: false,
  });
  for (const a of cast) a.away();
  crowd.clear();
  G.hideDot = false;
  G.names = true;
  G.keepAsk = false;
  for (const f of G.cleaners ?? []) f();
  G.cleaners = [];
  G.fx?.clear();
  lampsOff();
  G.resetHands();
  ship.ceiling = 0;
  ship.beam.power = 1;
  G.cabinState = {};
  deck.off();
  G.carrier?.hide();
  G.ship.fleet.boats(null);
  G.ticks.add(deckTick);
  G.ticks.add(stormTick);
  G.ticks.add(G.bodyTick);
  setsReset();
  G.ticks.add(setsTick);
  lifeReset();
  murmurReset();
  thiefClear();
  G.ticks.add(lifeTick);
  G.ticks.add(murmurTick);
  G.ticks.add((dt) =>
    G.fx?.update(dt, G.cam, G.view.renderer.toneMappingExposure),
  ); /* smoke and fire live in every scene, also after a jump */
};
export const story = {
  scenes,
  async prepare() {
    await G.who('sinan');
    await prepareWake();
    buildMirror();
    makeMug();
    buildRadio();
    buildGlitter();
    G.sight = sightTick;
  },
  async rest() {
    await buildAction();
    await walkCast();
    makeMop(await G.who('luke'));
    await buildAir();
    await buildBoarding();
    await buildDeck();
    await buildLife();
    await buildThief();
    await buildCarrier();
    buildStorm();
    await buildTelevision();
    restOk();
    await buildIsle();
    buildPlume();
    await buildBoats();
    G.ship.fleet.rafts.geometry = await boatload(); // the same men in the boats that are seen from the air
    await Promise.all(Object.keys(G.isle.posts).map(G.who));
    /* the men on the airfield, so that they do not freeze the picture when they come into view */ audio.preload(
      'music/demise',
      'music/pursuit',
      'music/soliloquy',
      ...BOOMS,
    );
  },
  restReady: rest,
  fadeOut: (t) =>
    new Promise((ok) => {
      const fx = G.view.fx,
        t0 = performance.now(),
        a = fx.fade.value,
        f = () => {
          const k = Math.min(1, (performance.now() - t0) / (t * 1000));
          fx.fade.value = a + (1 - a) * k;
          if (k < 1) requestAnimationFrame(f);
          else ok();
        };
      f();
    }),
  jump(n) {
    n = Math.max(1, Math.min(scenes.length, n));
    G.over = false;
    G.jumped = true;
    chapters.mark(n, G.from);
    G.runner.start(async (c) => {
      clean();
      G.view.fx.fade.value = 1;
      if (n > 1) {
        const late = setTimeout(
          () => c.alive && ui.objective('One moment', 'The rest of the ship is still loading'),
          700,
        );
        await Promise.race([rest]);
        clearTimeout(late);
        if (!c.alive) return;
        ui.objective();
      }
      for (let i = n; i <= scenes.length; i++) {
        G.scene = i;
        if (i !== n) chapters.mark(i);
        try {
          localStorage.setItem('eor-scene', i + ' ' + Date.now());
        } catch {
          /* no memory, no 'Continue' */
        }
        G.beat = null;
        G.feeling.mood = BASE[i];
        if (G.jumped) G.mood(SKY[i]);
        if (i === 2) {
          await walkCast();
          await commandCast();
          /* seen through the open door from the last ladder */ park();
          parkBlocks(true);
          deck.morning();
        }
        if (i === 5) {
          hideAir();
          park('escape');
          parkBlocks(true);
          deck.escape();
        }
        await scenes[i - 1].set(c);
        G.ticks.add(roomSound());
        always();
        if (i < 3) cabinItems(c);
        if (i > 1 && G.jumped) c.side((s) => s.tween(0.9, (k) => (G.view.fx.fade.value = 1 - k)));
        G.jumped = false;
        (G.log ??= []).push([+G.time.toFixed(1), 'S' + i]);
        await scenes[i - 1].run(c);
      }
    });
  },
  next() {
    if (G.beat) G.beat();
    else {
      G.from = null;
      story.jump(G.scene + 1);
    }
  },
};
G.story = story;
