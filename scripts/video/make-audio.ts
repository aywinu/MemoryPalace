/**
 * Generates the learner's spoken lines (fed to Chrome as a fake microphone, so the REAL
 * GPT-Live session hears them) and the narrator voice-over, with OpenAI TTS.
 * Usage: npx tsx --env-file=.env scripts/video/make-audio.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'video/audio';
mkdirSync(OUT, { recursive: true });

async function tts(text: string, voice: string, file: string, instructions: string) {
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: text, instructions, response_format: 'wav' }),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

// Learner lines and the silence (seconds) that follows each one, giving the live tutor time to answer.
export const LEARNER: Array<{ text: string; after: number }> = [
  { text: 'Take me to Mathematics.', after: 7 },
  { text: "Let's learn multiplication.", after: 9 },
  { text: 'Wait! Show me only two baskets.', after: 12 },
  { text: 'Save this as a new room.', after: 8 },
  { text: 'Now take me back outside, and create a snowy Biology island with a windmill.', after: 14 },
  { text: 'Decorate the Biology island with trees and a fountain.', after: 12 },
  { text: 'Give me a tour of my world.', after: 16 },
];

const NARRATION: Array<{ id: string; text: string }> = [
  { id: 'vo-hook', text: 'We study in flat notes... and forget them. What if knowledge was a place you could go back to?' },
  { id: 'vo-idea', text: 'Memory Palace. Every subject is an island. Every concept, a room. And you build it all with your voice.' },
  { id: 'vo-grow', text: 'Every lesson becomes a room, and your world grows with what you learn.' },
  { id: 'vo-close', text: 'Memory Palace. Step inside your knowledge. Built on GPT-Live.' },
];

const learnerStyle = 'A curious, friendly university student talking naturally to a voice tutor. Natural pace, warm, slightly excited.';
const narratorStyle = 'Warm, confident product-launch narrator. Calm, inspiring, clear. Short pauses between sentences.';

for (const [i, line] of LEARNER.entries()) await tts(line.text, 'verse', `${OUT}/learner-${i}.wav`, learnerStyle);
for (const n of NARRATION) await tts(n.text, 'marin', `${OUT}/${n.id}.wav`, narratorStyle);

// Build the fake-mic track: 4 s lead-in, then each line followed by its silence. 48 kHz mono 16-bit PCM.
const parts: string[] = [];
let filter = '';
const inputs: string[] = ['-f', 'lavfi', '-t', '4', '-i', 'anullsrc=r=48000:cl=mono'];
LEARNER.forEach((line, i) => {
  inputs.push('-i', `${OUT}/learner-${i}.wav`, '-f', 'lavfi', '-t', String(line.after), '-i', 'anullsrc=r=48000:cl=mono');
});
const count = 1 + LEARNER.length * 2;
for (let k = 0; k < count; k++) {
  filter += `[${k}:a]aresample=48000,aformat=channel_layouts=mono[a${k}];`;
  parts.push(`[a${k}]`);
}
filter += `${parts.join('')}concat=n=${count}:v=0:a=1[out]`;
execFileSync('ffmpeg', ['-y', ...inputs, '-filter_complex', filter, '-map', '[out]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', `${OUT}/learner-mic.wav`], { stdio: 'inherit' });
console.log('done');
