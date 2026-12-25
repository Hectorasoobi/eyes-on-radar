// Generates raw takes with Chatterbox (MIT), keeps the clearest one, then mixes it for loudspeaker, radio, room or titan.
// npm run voices            all lines        npm run voices -- pa_morning ti_quiz     some lines
// npm run voices -- --mix   only redo effects from the saved takes
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.chdir(root);
const { LINES } = await import(pathToFileURL(path.join(root, 'src/story/lines.js')));
const { decode, SR } = await import(pathToFileURL(path.join(root, 'tools/audio-lib.mjs')));
const { mixLine } = await import(pathToFileURL(path.join(root, 'tools/voices/fx.mjs')));
const args = process.argv.slice(2),
  mixOnly = args.includes('--mix'),
  only = args.filter((a) => !a.startsWith('--')),
  TAKES = '_incoming/voice/takes',
  OUT = 'public/audio/vo';
fs.mkdirSync(TAKES, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const list = LINES.filter((l) => !only.length || only.includes(l.id));
if (!mixOnly) {
  const { AutoTokenizer, ChatterboxModel, Tensor, pipeline, env } = await import('@huggingface/transformers');
  env.localModelPath = path.join(root, '_incoming/voice/models').replaceAll('\\', '/') + '/';
  const id = 'onnx-community/chatterbox-ONNX';
  const model = await ChatterboxModel.from_pretrained(id, {
    device: {
      embed_tokens: 'cpu',
      speech_encoder: 'cpu',
      language_model: process.env.VOICE_DEVICE || 'webgpu',
      conditional_decoder: 'cpu',
    },
    dtype: { embed_tokens: 'fp32', speech_encoder: 'fp32', language_model: 'fp16', conditional_decoder: 'fp32' },
  });
  const tok = await AutoTokenizer.from_pretrained(id),
    asr = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', {
      dtype: 'fp32',
      device: 'cpu',
    });
  const words = (s) =>
      s
        .toLowerCase()
        .replace(/[^a-z' ]/g, ' ')
        .split(/\s+/)
        .filter(Boolean),
    refs = {};
  console.log('models ready');
  const at = (x, from, to) => {
    const y = new Float32Array(Math.floor((x.length * to) / from));
    for (let i = 0; i < y.length; i++) {
      const p = (i * from) / to,
        j = Math.floor(p);
      y[i] = x[j] + ((x[j + 1] ?? x[j]) - x[j]) * (p - j);
    }
    return y;
  };
  for (const l of list) {
    if (!refs[l.ref]) {
      const a = at(decode(`_incoming/voice/refs/${l.ref}.wav`), SR, 24000);
      refs[l.ref] = await model.encode_speech(new Tensor('float32', a, [1, a.length]));
    }
    let best = null;
    const text = l.say || l.text;
    for (let k = 0; k < 3; k++) {
      const { input_ids, attention_mask } = tok(text);
      const out = await model.generate({
        input_ids,
        attention_mask,
        ...refs[l.ref],
        exaggeration: l.ex,
        do_sample: true,
        temperature: 0.75,
        repetition_penalty: 1.2,
        max_new_tokens: 420,
      });
      const x = Float32Array.from(out.data),
        heard = words((await asr(at(x, 24000, 16000))).text),
        w = words(text),
        hit = w.filter((q) => heard.includes(q)).length / w.length,
        extra = Math.max(0, heard.length - w.length) / w.length,
        score = hit - extra;
      if (!best || score > best.score) best = { x, score, heard: heard.join(' ') };
      if (score > 0.97) break;
    }
    const y = at(best.x, 24000, SR);
    fs.writeFileSync(`${TAKES}/${l.id}.f32`, Buffer.from(y.buffer));
    console.log(
      l.id.padEnd(14),
      best.score.toFixed(2),
      (y.length / SR).toFixed(1) + 's',
      best.score < 0.9 ? best.heard : '',
    );
  }
}
for (const l of list) {
  const f = `${TAKES}/${l.id}.f32`;
  if (!fs.existsSync(f)) {
    console.log('no take', l.id);
    continue;
  }
  const b = fs.readFileSync(f);
  mixLine(l, new Float32Array(b.buffer, b.byteOffset, b.length / 4), `${OUT}/${l.id}.mp3`);
}
console.log('mixed', list.length);
process.exit(0);
