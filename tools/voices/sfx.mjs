// Sound effects described in words and made by ElevenLabs (Sound Effects), then cut, levelled and written to public/audio/sfx.
// The key is read from tools/voices/.env (never in git, never printed), as for the voices.
// node tools/voices/sfx.mjs --left        how much of the monthly quota is left
// node tools/voices/sfx.mjs               every sound below that has no take yet
// node tools/voices/sfx.mjs bomb_fall     make this one again
// node tools/voices/sfx.mjs --mix         only cut and level again
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const TAKES = '_incoming/audio/eleven',
  OUT = 'public/audio';
fs.mkdirSync(TAKES, { recursive: true });
// text, seconds, how closely the words are followed; then what happens to the take: level (LUFS), start, length, fades, bit rate, loop
export const SOUNDS = {
  'sfx/bomb_fall': { text: 'A heavy World War Two aerial bomb falling from high above, long descending whistle and howl of the tail fins, getting louder and closer, realistic outdoor recording, no explosion at the end', t: 4, q: 0.6, lufs: -18, out: 0.04 },
  'sfx/bomb_sand_1': { text: 'Huge realistic bomb explosion very close on a sand beach, sharp crack, deep bass shockwave, sand and stones raining down afterwards, outdoors, long rumbling tail', t: 5, q: 0.5, lufs: -13, out: 1.2 },
  'sfx/bomb_sand_2': { text: 'Powerful bomb explosion hitting the ground nearby, punchy low end, dirt and debris falling, echo rolling away over the hills, realistic war recording', t: 4.5, q: 0.5, lufs: -13, out: 1.2 },
  'sfx/bomb_water': { text: 'Large bomb exploding in shallow sea water, deep muffled boom, towering water column, heavy spray of water crashing back down', t: 4, q: 0.5, lufs: -14, out: 1 },
  'sfx/torpedo_hit': { text: 'Torpedo strikes a steel warship below the waterline, enormous deep explosion heard from inside the ship, steel hull ringing and tearing, glass and loose objects falling', t: 6, q: 0.5, lufs: -13, out: 1.4 },
  'sfx/phone_ring': { text: '1940s military field telephone ringing, old mechanical bell, close up, one long ring', t: 2.5, q: 0.6, lufs: -21, out: 0.15 },
  'sfx/gull_steal': { text: 'One seagull swooping in very close, loud wing flaps, triumphant screech, flying away', t: 2.5, q: 0.6, lufs: -20, out: 0.4 },
  'sfx/cheer_boats': { text: 'Thirty sailors cheering, whistling and shouting hooray from lifeboats on the open sea, outdoors, no music', t: 5, q: 0.5, lufs: -21, out: 1.2 },
  'sfx/g_breath': { text: 'Fighter pilot straining under high g force, tense short breaths through clenched teeth inside an oxygen mask, close up', t: 4, q: 0.6, lufs: -24, out: 0.3 },
  'sfx/wing_strain': { text: 'Fighter aircraft airframe under heavy load in a hard turn, metal skin creaking and shuddering, wind buffeting, inside the cockpit', t: 5, q: 0.5, lufs: -24, out: 0.6 },
  'sfx/chair_turn': { text: 'Old heavy steel swivel chair slowly turning once, low metallic creak and a click, indoors, close', t: 1.6, q: 0.6, lufs: -26, out: 0.2 },
};
const args = process.argv.slice(2),
  ids = args.filter((a) => !a.startsWith('--')),
  pick = Object.keys(SOUNDS).filter((k) => !ids.length || ids.includes(k) || ids.includes(k.split('/')[1])),
  take = (k) => `${TAKES}/${k.replace('/', '_')}.mp3`,
  ff = (a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'pipe', 'inherit'] });
export function mix(k) {
  const s = SOUNDS[k],
    f = take(k),
    out = `${OUT}/${k}.mp3`;
  // the quiet before the sound is cut off, loops are folded onto themselves
  const trim = s.loop ? 'anull' : 'silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.01',
    wav = `${TAKES}/tmp-${process.pid}.wav`;
  ff(['-i', f, '-af', `${trim},highpass=f=25,aformat=channel_layouts=mono,aresample=44100`, wav]);
  const n = (fs.statSync(wav).size - 78) / 2 / 44100,
    len = Math.min(n, s.len ?? n);
  let af;
  if (s.loop) {
    const x = Math.min(1.5, len / 5);
    ff(['-i', wav, '-i', wav, '-filter_complex', `[0]atrim=${x}:${len},asetpts=PTS-STARTPTS[a];[1]atrim=0:${x},asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d=${x}:c1=qsin:c2=qsin`, `${wav}.loop.wav`]);
    fs.renameSync(`${wav}.loop.wav`, wav);
    af = 'anull';
  } else af = `atrim=0:${len.toFixed(2)},afade=t=in:d=0.004,afade=t=out:st=${Math.max(0, len - (s.out ?? 0.2)).toFixed(2)}:d=${s.out ?? 0.2}`;
  ff(['-i', wav, '-af', `${af},loudnorm=I=${s.lufs}:TP=-1.5:LRA=20,aresample=44100`, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', `${s.kbps ?? 80}k`, out]);
  fs.rmSync(wav, { force: true });
  console.log(k.padEnd(18), `${n.toFixed(1)} s`, `${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
if (args.includes('--mix')) {
  for (const k of pick) if (fs.existsSync(take(k))) mix(k);
  process.exit(0);
}
const env = fs.existsSync('tools/voices/.env') ? fs.readFileSync('tools/voices/.env', 'utf8') : '',
  KEY = process.env.ELEVENLABS_API_KEY ?? (/^\s*ELEVENLABS_API_KEY\s*=\s*["']?([^"'\s#]+)/m.exec(env) ?? [])[1],
  API = 'https://api.elevenlabs.io';
if (!KEY) {
  console.log('No key: write it into tools/voices/.env');
  process.exit(1);
}
const ask = async (url, o = {}) => {
  const r = await fetch(API + url, { ...o, headers: { 'xi-api-key': KEY, ...(o.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.ok) return r;
  throw new Error(`${r.status} ${(await r.text()).replaceAll(KEY, '***').slice(0, 300)}`);
};
const left = async () => {
  try {
    const s = await (await ask('/v1/user/subscription')).json();
    console.log(`${s.tier}: ${s.character_count} of ${s.character_limit} used`);
  } catch (e) {
    console.log('quota not readable:', e.message);
  }
};
await left();
if (!args.includes('--left')) {
  const todo = pick.filter((k) => ids.length || !fs.existsSync(take(k)));
  // three at a time
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (let k; (k = todo.shift()); ) {
        const s = SOUNDS[k];
        try {
          const r = await ask('/v1/sound-generation?output_format=mp3_44100_128', {
            method: 'POST',
            body: JSON.stringify({ text: s.text, duration_seconds: s.t, prompt_influence: s.q, ...(s.loop ? { loop: true, model_id: 'eleven_text_to_sound_v2' } : {}) }),
          });
          fs.writeFileSync(take(k), Buffer.from(await r.arrayBuffer()));
          mix(k);
        } catch (e) {
          console.log(k, 'failed:', e.message);
        }
      }
    }),
  );
  await left();
}
