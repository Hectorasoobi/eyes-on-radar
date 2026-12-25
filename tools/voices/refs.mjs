// Makes the synthetic reference voices that Chatterbox imitates. No real person's voice is used.
import fs from 'node:fs';
import path from 'node:path';
import { KokoroTTS } from 'kokoro-js';
const out = process.argv[2] || '_incoming/voice/refs';
fs.mkdirSync(out, { recursive: true });
const T = {
  officer:
    'Listen to me carefully. We have been out here for eleven days, and I need every man on this deck awake. Check the range, check it again, and report to me the moment anything moves.',
  boss: 'Now hear this! All hands to your stations, on the double! This is not a drill, gentlemen! I want those hatches closed and I want them closed right now!',
  young:
    'You should have seen it, sir! It came right out of the clouds, straight over the bow, and I swear I could count the rivets on it. Honest, I nearly dropped my coffee!',
  calm: 'Good morning, everyone. Breakfast is ready in the forward mess, the sea is calm today, and with a little luck we might even see the sun before noon.',
  sinan:
    'So there I was, half asleep, no coffee, and the whole squadron is staring at me. You know what I said? Nothing. I just smiled and walked away. Best decision of my life, honestly.',
  cook: 'Eggs, toast, beans, and the best coffee this side of Hawaii! Come on in, grab a tray, there is plenty for everybody. And do not you dare complain about the beans!',
  mech: 'She has got new plugs, clean oil, and a full tank. I checked the rudder twice, the flaps three times, and she pulls a little to the left, so watch her on the run.',
  deep: 'You thought I would not notice? I notice everything. I have read every page, every footnote, and every excuse. Now sit down, and begin.',
};
const V = {
  officer: 'bm_george',
  officer2: 'am_onyx',
  boss: 'am_fenrir',
  boss2: 'am_michael',
  young: 'am_puck',
  young2: 'am_eric',
  calm: 'af_heart',
  tower: 'bf_emma',
  deep: 'am_onyx',
  sinan: 'am_liam',
  cook: 'am_santa',
  mech: 'am_echo',
};
const map = { officer2: 'officer', boss2: 'boss', young2: 'young', tower: 'calm' };
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const want = process.argv.slice(3);
for (const k in V) {
  if (want.length && !want.includes(k)) continue;
  const a = await tts.generate(T[map[k] || k], { voice: V[k], speed: k.startsWith('boss') ? 1.12 : 1 });
  a.save(path.join(out, k + '.wav'));
  console.log(k, (a.audio.length / a.sampling_rate).toFixed(1));
}
