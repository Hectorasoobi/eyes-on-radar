// The two stations of the cabin radio: both sides of V-Disc 65, recorded for the War Department in New York on 29 October 1943
// by the Army Air Forces band of Captain Glenn Miller. Soldiers on duty played it for the government, so nobody owns it.
// node tools/vdisc.mjs   writes public/audio/music/cabin_radio.mp3 and cabin_swing.mp3
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CACHE = '_incoming/audio/vdisc',
  OUT = 'public/audio/music',
  ARCHIVE = 'https://archive.org/download/';
const SIDES = [
  {
    out: 'cabin_radio',
    file: 'march.flac',
    url: '78_st-louis-blues-march_418th-aaftc-band-captain-glenn-miller_gbia0385330b/ST.%20LOUIS%20BLUES%20MARCH%20-%20418th%20AAFTC%20Band.flac',
    from: 11.25, // the trumpets call, then the drums, then the whole band swings
    length: 104,
  },
  {
    out: 'cabin_swing',
    file: 'stardust.flac',
    url: '78_stardust_captain-glenn-miller-and-the-army-air-forces-training-command-orchestra_gbia0385330a/STARDUST%20-%20Captain%20Glenn%20Miller%20and%20the%20Army%20Air%20Forces%20Training%20Command%20Orchestra.flac',
    from: 69.7, // the whole orchestra comes in
    length: 92,
  },
];

fs.mkdirSync(CACHE, { recursive: true });
for (const side of SIDES) {
  const record = path.join(CACHE, side.file);
  if (!fs.existsSync(record)) {
    const answer = await fetch(ARCHIVE + side.url);
    if (!answer.ok) throw Error(`${side.file}: ${answer.status}`);
    fs.writeFileSync(record, Buffer.from(await answer.arrayBuffer()));
  }
  const sound = [
    'pan=mono|c0=0.5*c0+0.5*c1',
    'adeclick',
    // a small loudspeaker in a wooden box
    'highpass=f=190',
    'lowpass=f=4300',
    'equalizer=f=1500:t=q:w=0.9:g=2.5',
    'acompressor=threshold=-24dB:ratio=3:attack=12:release=220:makeup=2',
    `afade=t=in:d=0.12,afade=t=out:st=${side.length - 5}:d=5`,
    'loudnorm=I=-22:TP=-2:LRA=9',
    'aresample=32000',
  ].join(',');
  const to = `${OUT}/${side.out}.mp3`;
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-ss', side.from, '-t', side.length, '-i', record],
    ...['-af', sound, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '56k', to],
  ]);
  console.log(to, (fs.statSync(to).size / 1e6).toFixed(2) + ' MB');
}
