// Transcribes generated lines with Whisper and flags words that were not understood.
import { pipeline } from '@huggingface/transformers';
import { LINES } from '../../src/story/lines.js';
import { decode, SR } from '../audio-lib.mjs';
const asr = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'fp32' });
const W = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .split(/\s+/)
    .filter(Boolean);
const [part, of] = (process.argv[2] || '0/1').split('/').map(Number); // e.g. 0/3 checks every third line
for (const l of LINES.filter((l, i) => i % of === part && (!process.argv[3] || l.id.startsWith(process.argv[3])))) {
  const x = decode(`public/audio/vo/${l.id}.mp3`),
    n = Math.floor((x.length * 16000) / SR),
    y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = x[Math.floor((i * SR) / 16000)];
  const t = (await asr(y)).text,
    h = new Set(W(t)),
    w = W(l.say || l.text),
    ok = w.filter((q) => h.has(q)).length / w.length;
  console.log(ok.toFixed(2), l.id, ok < 0.85 ? '-> ' + t : '');
}
