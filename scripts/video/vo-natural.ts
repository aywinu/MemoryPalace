/** Alternative, more natural narrator take (voice "cedar", conversational delivery). Writes *-natural.wav. */
import { writeFileSync } from 'node:fs';
const lines: Record<string, string> = {
  'vo-hook': "We study in flat notes... and then we forget them. So what if knowledge was a place you could actually go back to?",
  'vo-idea': "This is Memory Palace. Every subject becomes an island, every concept becomes a room... and you build all of it just by talking.",
  'vo-phone': "And it doesn't stay on the screen. Scan a QR code, and your tutor builds the lesson right there in your room. Like this neural network, layer by layer, that you can walk around.",
  'vo-close': "Memory Palace. Step inside your knowledge. Built on GPT-Live.",
};
const style = 'Speak like a real person sharing something they are genuinely excited about with a friend: relaxed, warm, natural rhythm, slight smile in the voice, small natural pauses, not a radio announcer, not salesy.';
for (const [id, text] of Object.entries(lines)) {
  const res = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'cedar', input: text, instructions: style, response_format: 'wav' }) });
  if (!res.ok) throw new Error(await res.text());
  writeFileSync(`video/remotion/public/${id}-natural.wav`, Buffer.from(await res.arrayBuffer()));
}
