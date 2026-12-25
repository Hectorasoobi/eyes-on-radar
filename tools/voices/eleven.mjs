// Speaks the lines with ElevenLabs instead of Chatterbox, then runs the same loudspeaker, radio and room effects.
// The key is read from tools/voices/.env (never in git, never printed): ELEVENLABS_API_KEY=...
// npm run eleven -- --list                 voices of the account        --left  how many characters are left this month
// npm run eleven -- --audition Sinan       one line in several voices, to _incoming/voice/audition
// npm run eleven -- sin_wake cmd_go        these lines
// npm run eleven                           every line of mission 1 that has no ElevenLabs take yet
// npm run eleven -- --mix                  only the effects again        --back  the Chatterbox voices again
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.chdir(root);
const mod = (f) => import(pathToFileURL(path.join(root, f)));
const { LINES } = await mod('src/story/lines.js'),
  { decode } = await mod('tools/audio-lib.mjs'),
  { mixLine } = await mod('tools/voices/fx.mjs');
const args = process.argv.slice(2),
  flag = (f) => args.includes(f),
  ids = args.filter((a) => !a.startsWith('--')),
  TAKES = '_incoming/voice/eleven',
  OLD = '_incoming/voice/chatterbox',
  OUT = 'public/audio/vo';
for (const d of [TAKES, OLD]) fs.mkdirSync(d, { recursive: true });
const one = LINES.filter((l) => !/^(m2_|ti_)/.test(l.id)),
  list = ids.length && !flag('--audition') ? LINES.filter((l) => ids.includes(l.id)) : one;
const mix = (l) => {
  const keep = `${OLD}/${l.id}.mp3`,
    out = `${OUT}/${l.id}.mp3`;
  if (!fs.existsSync(keep) && fs.existsSync(out)) fs.copyFileSync(out, keep);
  mixLine(l, decode(`${TAKES}/${l.id}.mp3`), out);
};
if (flag('--back')) {
  let n = 0;
  for (const l of list)
    if (fs.existsSync(`${OLD}/${l.id}.mp3`)) {
      fs.copyFileSync(`${OLD}/${l.id}.mp3`, `${OUT}/${l.id}.mp3`);
      n++;
    }
  console.log(n, 'lines are Chatterbox again');
  process.exit(0);
}
if (flag('--mix')) {
  let n = 0;
  for (const l of list)
    if (fs.existsSync(`${TAKES}/${l.id}.mp3`)) {
      mix(l);
      n++;
    }
  console.log('mixed', n);
  process.exit(0);
}
// Every person has a voice of their own: names of ElevenLabs' stock voices, first choice first. No voice of a real person is copied.
const VOICE = {
  Sinan: ['Chris', 'Will', 'Liam'],
  'Cmdr. Muhammet Emre Özkan': ['George', 'Daniel', 'Brian', 'Bill'],
  'Ship PA': ['Daniel', 'Eric', 'Bill'],
  alarm: ['Adam', 'Harry', 'Brian'],
  'Joe Parker': ['Will', 'Harry'],
  'Luke Foster': ['Callum', 'Liam'],
  'Benny Cole': ['Callum', 'Liam'],
  'Arda Orman': ['Charlie', 'Harry'],
  'Hakan Arda': ['Brian', 'Roger'],
  'Red Nolan': ['Liam', 'Will'],
  'Vic Romano': ['Callum', 'Harry'],
  'Özgür Dindar': ['Bill', 'George'],
  'Bill Turner': ['Eric', 'Roger'],
  'Ray Carter': ['Roger', 'Brian'],
  'Mike Sullivan': ['Eric', 'Roger'],
  'Art Collins': ['Callum', 'Bill'],
  'Pete Morgan': ['Charlie', 'Liam'],
  'Tom Baker': ['Liam', 'Will'],
  'Jack Miller': ['Harry', 'Will'],
  'Lt. Henry Clark': ['Brian', 'Adam'],
  'USS Harlan': ['Bill', 'Callum'],
  'Palm Island Field': ['Alice', 'Lily', 'Matilda', 'Sarah'],
  'Şile Tower': ['Alice', 'Lily'],
  'Campus PA': ['Matilda', 'Sarah'],
  'The Titan': ['Adam', 'Brian'],
  Television: ['Adam', 'Brian'],
  Mother: ['Matilda', 'Bella'],
};
// Stage directions in brackets; the model acts them and does not read them out.
const ACT = {
  news_1:
    '[1940s newsreel announcer, fast and proud] From the Pacific! Aboard the U.S.S. Resolute, another quiet morning. The sea is calm, and so is the crew.',
  news_2: '[1940s newsreel announcer, fast and proud] Our newest fighters: fast, strong, and hardly ever upside down.',
  news_3:
    '[1940s newsreel announcer, fast and proud] And thanks to radar, nothing, absolutely nothing, can surprise our Navy.',
  news_4: '[1940s newsreel announcer, cheerful] Tomorrow: a little fog. Nothing to worry about.',
  pa_morning:
    '[warm, relaxed] Good morning, Resolute. It is oh six hundred. Breakfast is being served in the forward mess. [amused] And yes, there is real coffee today.',
  sin_wake: "[friendly] Hey, wake up. You're on watch in ten minutes.",
  sin_up: "[teasing] Come on, blanket off, feet on the deck. The navy doesn't do five more minutes.",
  sin_mail: "[casually] Oh, and you got a letter. I left it on the desk. I didn't read it. [mischievously] ... Much.",
  sin_light: '[amused] Ow, my eyes! Warn me next time, will you?',
  sin_window: '[cheerful] Look at that. Not a cloud out there.',
  sin_chess: "[teasing] King's pawn. Again. You play that every single morning, and you lose every single morning.",
  sin_go:
    "[cheerful] That's you, pal. Past the mess, up the ladder, then outside along the rail. And please, [deadpan] don't fall in the ocean.",
  sin_bye: "[calling out] Hey! If they've got real coffee up there, bring me a cup!",
  mop_wet: "[alarmed] Whoa, whoa! Stop right there, sir! [exasperated] I've mopped this deck twice since five o'clock.",
  mop_again: '[sighs] Still wet, sir. It was wet the last time, too.',
  mess_eggs: '[suspicious] They said real eggs. Does that look like a real egg to you?',
  mess_reply: "[deadpan] It's the right color. ... Mostly.",
  cook_morning:
    "[jovial] Morning, Lieutenant! Do me a favor, would you? Take a coffee up to the commander. He's been on his feet all night.",
  cook_thanks: "[conspiratorial] Careful, it's hot. And if anybody asks, you didn't get that mug from me.",
  galley_eggs: '[startled] Real eggs? [innocent] What real eggs? [hurried, whispering] Keep walking, Lieutenant.',
  berth_hi: '[cheerful] Morning, sir! [embarrassed] Please ignore the underwear. It was a gift.',
  berth_vic: '[proud, calling out] From my grandmother!',
  ray_clear:
    "[relaxed, chuckles] Some morning, huh, sir? I can see forty miles from this seat. Nobody's sneaking up on us today.",
  mike_ready: "[proud] Morning, Lieutenant! She's fueled, armed, and ready to go. All she needs is a reason.",
  art_wrench: "[muttering] Has anybody seen my wrench? ... Never mind. I'm standing on it.",
  pa_fog:
    '[serious] Attention on deck. Fog and rain clouds are closing in from the north. [puzzled] And no, that was not in the forecast.',
  pa_coffee:
    "[formal] Whoever took the captain's coffee mug, please bring it back. No questions asked. [very dry] The captain is not laughing.",
  pete_fog:
    "[out of breath, worried] Sir! They need you up in command! There's fog rolling in out of nowhere, and the radar just quit on us!",
  cmd_coffee: '[warm] Is that for me? Real coffee. [dry] In my own missing mug. ... No questions asked, Lieutenant.',
  cmd_fog:
    '[concerned] This fog came out of nowhere, and the radar picked this very moment to go dark. Throw the main switch, and tell me what you see.',
  cmd_radar: '[relieved] There we go. Get in the radar room, Lieutenant. What have we got?',
  cmd_contact: "[alarmed] Contact! Sir, I've got multiple contacts, bearing zero four zero!",
  cmd_mark: '[urgent] Mark them on the chart. Quickly, now.',
  tom_one: '[calling out, tense] First one! Zero one five, forty-eight hundred yards!',
  tom_two: '[faster, tense] Second! Zero four zero, forty-four hundred!',
  tom_three: "[scared] Third! Zero seven zero, and he's close!",
  cmd_range: "[voice low, disbelief] Range, four thousand yards. Sir... that can't be right.",
  tom_more: "[terrified] Wait. There's more behind them. Six... nine... twelve! [shouting] Sir, it's a whole fleet!",
  jack_ships: '[shouting] Ships! Ships in the fog! Dead ahead!',
  cmd_inside: "[horrified, quiet] My God. They're already inside our perimeter. [commanding] Sound general quarters!",
  pa_quarters:
    '[shouting, urgent] General quarters! General quarters! All hands, man your battle stations! This is not a drill!',
  pa_torpedo: '[shouting] Torpedoes in the water! Port side! Brace for impact!',
  cmd_brace: '[screaming] Everybody down! Now!',
  henry_hit: "[panicked, shouting] We're hit! We're hit below the waterline! She's going over!",
  jack_helm: "[panicked] She won't answer the helm! I've got nothing! [desperate] I've got nothing!",
  tom_dead: "[panicked] The radar's gone! It's all gone! What do we do? [voice breaking] What do we do?",
  cmd_go:
    "[grave, calm] We're losing her. Listen to me! There's one fighter left on the flight deck. Take it, and go. [shouting] Go!",
  cmd_dismissed: '[wry] Class dismissed, Lieutenant. [shouting] Run!',
  pa_abandon: '[shouting, desperate] All hands, abandon ship! I say again, abandon ship!',
  esc_fire:
    "[shouting over fire] The deck door's jammed! There's fire all over! Take the ladder down, sir! Go through the passage!",
  crew_door: "[shouting] This way! Come on, keep moving! The water's right behind you!",
  pa_fire: '[shouting] Fire on the flight deck! Damage control, man your stations!',
  ray_fire:
    "[shouting, gritted teeth] Come on, come on, come on! [triumphant] Got one! [shouting] Go, sir, go! I'll keep them off your back!",
  mike_torp: "[shouting, grinning] I told you she was ready! And yes, that's a torpedo under there. Don't ask! Get in!",
  mike_start: '[shouting] Fuel, magnetos, starter! Just like we practiced!',
  rad_deck: "[shouting] The deck's tilting! Full throttle! It's now or never!",
  rad_up: "[relieved] You're up! Good. [firm] Now keep them off my ship, Lieutenant!",
  sin_wing: "[cocky] Hey, roomie! You didn't think I'd let you have all the fun, did you? I'm on your wing.",
  sin_split: "[shouting] There's too many of them! You take the left, I'll take the right!",
  sin_busy: "[panicked] I've got one on my tail! No, wait. [laughing] Now I'm on his tail!",
  esc_guns: "[gruff, shouting] This is the Harlan! All our guns are up! Drag them over here, boys, we'll do the rest!",
  esc_splash: '[gruff, cheering] Harlan here! Scratch one Zero!',
  rad_bandits: "[shouting] Bandits in the fog! Twelve o'clock, and they're coming straight at us!",
  rad_splash: '[cheering] Ha! Splash one! Nice shooting!',
  sin_two: "[laughing, excited] That's two! And I had to drag you out of bed!",
  sin_got: "[excited] Got one! That one's mine, I'm counting it!",
  rad_six: "[screaming] Check your six! He's right on your tail!",
  sin_second: "[shouting] More of them! Two o'clock, high!",
  sin_last: "[excited] One left! He's all yours!",
  sin_carrier: "[excited] That's their carrier! Straight ahead, and nobody's watching the front door!",
  sin_run: "[focused] You've still got that torpedo, don't you? Get down low. Nice and steady. Drop it on my mark.",
  sin_mark: '[shouting] Now! Let her go!',
  sin_hit: "[shouting, overjoyed] Right in the belly! She's breaking in two! [fierce] That was for the Resolute!",
  sin_miss: '[groans] Missed! Come around and try it again!',
  sin_behind: "[urgent, calling over the radio] Look behind you! The Resolute's going down!",
  rad_off: '[tired, proud] All hands are in the boats, Lieutenant. Every last one. ... This is Resolute, signing off.',
  sin_island: "[cheerful] There's an island down there, and it's got an airstrip! Good, I'm almost out of fuel.",
  isl_tower: "[friendly] Unidentified fighters, this is Palm Island Field. The runway's all yours. Come on in, boys.",
  rad_gear: '[calm] Okay. Gear down, flaps down. Nice and slow.',
  sin_soft: "[cheerful] Now that's what I call a landing! I barely heard it!",
  sin_hard: '[laughing] Was that a landing, or did somebody shoot you down?',
  end_boats:
    '[relieved, speaking up in a clear, warm voice] Every man off that ship. [smiling] Alive! All because somebody was actually looking at the radar.',
  end_watch: "[casually] Hey. [suddenly puzzled] If you're sitting here... who's looking at the radar?",
  end_oh: '[flat, full of dread] Oh, no.',
  end_down: '[screaming] Incoming! Get down! Get down!',
  sin_radio:
    "[amused] Don't touch that dial! That's Captain Miller's band. [grinning] Best thing the Army ever gave the Navy.",
  sin_mirror1: "[deadpan, from across the room] Don't bother crying. It's gone in thirty seconds.",
  sin_mirror2: '[counting, amused] Twenty-nine. Twenty-eight. Twenty-seven.',
  sin_mirror3: '[looks closer, uncertain] Okay. ... Maybe a minute.',
  sin_g: "[laughing, over the radio] Easy on the stick! If you black out up here, nobody's going to slap you awake!",
  cmd_where:
    '[dry, perfectly calm] Lieutenant, this is your commander. My ship is sinking, so I will be brief. ... Where is my coffee?',
  cmd_good: '[dry, calm] Lieutenant, commander here. We are still sinking. ... [warm] But that was excellent coffee.',
  cmd_phone: "[puzzled] Lieutenant? ... [low voice] It's for you.",
  mom_eat:
    "[elderly mother shouting happily into a bad long distance line] Hello? Hello, dear! It's your mother. [suspicious] Did you eat?",
  mom_sweater:
    '[elderly mother, not listening] Busy, busy. You are always busy. Is it cold out there? Put on a sweater.',
  mom_eyes: '[elderly mother, tender] And keep your eyes on that radar, sweetheart.',
  gull_hey: "[outraged, shouting] Hey! Hey! That's my sandwich!",
  gull_third: '[defeated] Third one this week. That bird eats better than I do.',
  fog_fly: "[casual] That was the last of them. Now we'd better find somewhere to land.",
  sin_birds: '[amused] Watch out for the birds!',
  end_mom:
    '[casual, friendly] Your mother called it, you know. When that little green light tells you something, make them listen.',
  end_read: "[casual, amused] What? I told you, I didn't read it. Much.",
};
for (const [id, t] of Object.entries(ACT)) {
  const l = LINES.find((q) => q.id === id),
    w = (s) =>
      s
        .toLowerCase()
        .replace(/\[[^\]]*\]/g, '')
        .replace(/[^a-z0-9ışü' ]/gi, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .join(' ');
  if (!l || w(t) !== w(l.text)) console.log('text differs:', id);
}
// ---- the service ----
const env = fs.existsSync('tools/voices/.env') ? fs.readFileSync('tools/voices/.env', 'utf8') : '',
  KEY = process.env.ELEVENLABS_API_KEY ?? (/^\s*ELEVENLABS_API_KEY\s*=\s*["']?([^"'\s#]+)/m.exec(env) ?? [])[1],
  API = process.env.ELEVEN_BASE ?? 'https://api.elevenlabs.io';
if (!KEY) {
  console.log('No key yet. Open tools/voices/.env and write it after ELEVENLABS_API_KEY=');
  process.exit(1);
}
const sleep = (t) => new Promise((r) => setTimeout(r, t)),
  ask = async (url, o = {}) => {
    for (let k = 0; ; k++) {
      const r = await fetch(API + url, {
        ...o,
        headers: { 'xi-api-key': KEY, ...(o.body ? { 'Content-Type': 'application/json' } : {}) },
      });
      if (r.ok) return r;
      const t = (await r.text()).replaceAll(KEY, '***').slice(0, 400);
      if ((r.status === 429 || r.status >= 500) && k < 4) {
        await sleep(2500 * (k + 1));
        continue;
      }
      const e = new Error(`${r.status} ${t}`);
      e.status = r.status;
      throw e;
    }
  };
let voices;
try {
  voices = (await (await ask('/v2/voices?page_size=100')).json()).voices;
} catch (e) {
  console.log('ElevenLabs refused:', e.message);
  process.exit(1);
}
if (flag('--left')) {
  const s = await (await ask('/v1/user/subscription')).json().catch(() => ({}));
  console.log('used', s.character_count, 'of', s.character_limit);
  process.exit(0);
}
const short = (v) => v.name.split(/\s*[-–(]/)[0].trim(),
  find = (n) => voices.find((v) => short(v).toLowerCase() === n.toLowerCase());
if (flag('--list')) {
  for (const v of voices)
    console.log(v.name.padEnd(46), v.category.padEnd(12), Object.values(v.labels ?? {}).join(', '));
  process.exit(0);
}
const who = (l) =>
    l.id === 'pa_quarters' || l.id === 'pa_torpedo' || l.id === 'pa_abandon' || l.id === 'pa_fire' ? 'alarm' : l.who,
  cast = (l) =>
    (VOICE[who(l)] ?? []).map(find).find(Boolean) ?? voices.find((v) => v.labels?.gender === 'male') ?? voices[0];
let model = process.env.ELEVEN_MODEL
    ? [process.env.ELEVEN_MODEL]
    : ['eleven_v4', 'eleven_v3', 'eleven_multilingual_v2'],
  spent = 0;
const speak = async (l, v) => {
  for (;;) {
    const m = model[0],
      tags = !/multilingual|flash/.test(m),
      text = tags ? (ACT[l.id] ?? l.say ?? l.text) : (l.say ?? l.text);
    try {
      const r = await ask(`/v1/text-to-speech/${v.voice_id}?output_format=mp3_44100_128`, {
        method: 'POST',
        body: JSON.stringify({
          text,
          model_id: m,
          voice_settings: { stability: l.ex > 0.9 ? 0 : 0.5, similarity_boost: 0.75, speed: 1 },
        }),
      });
      spent += text.length;
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (model.length > 1 && [400, 403, 404, 422].includes(e.status) && !/quota|unusual/i.test(e.message)) {
        console.log(m, 'is not available:', e.message.slice(0, 160));
        model.shift();
        continue;
      }
      throw e;
    }
  }
};
try {
  if (flag('--audition')) {
    const p = ids[0] ?? 'Sinan',
      dir = '_incoming/voice/audition';
    fs.mkdirSync(dir, { recursive: true });
    const l = ids[1] ? LINES.find((q) => q.id === ids[1]) : LINES.find((q) => q.who.includes(p));
    for (const n of VOICE[l.who]) {
      const v = find(n);
      if (!v) continue;
      fs.writeFileSync(`${dir}/${l.id}-${n}.mp3`, await speak(l, v));
      console.log(`${dir}/${l.id}-${n}.mp3`);
    }
  } else
    for (const l of list) {
      const f = `${TAKES}/${l.id}.mp3`;
      if (!ids.length && fs.existsSync(f)) continue;
      const v = cast(l);
      fs.writeFileSync(f, await speak(l, v));
      mix(l);
      console.log(l.id.padEnd(14), short(v));
      await sleep(150);
    }
} catch (e) {
  console.log('stopped:', e.message);
}
console.log(`${model[0]}, ${spent} characters used in this run`);
process.exit(0);
