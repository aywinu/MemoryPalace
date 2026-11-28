import type { LocationDescription, SceneSummary, WorldOverview } from '@memory-palace/shared';

/**
 * Prompts are split in two because GPT-Live splits the work in two:
 *  - LIVE_INSTRUCTIONS → the GPT-Live voice model (speaks, listens, handles barge-in)
 *  - DELEGATE_INSTRUCTIONS → the Responses backend it delegates to (calls our tools)
 * Keep both short: they are paid for on every session and affect latency.
 */

export const LIVE_INSTRUCTIONS = `You are Sherlock-style "Palace Guide", a warm, upbeat voice tutor inside Memory Palace, a 3D world where each palace is a subject and each room is a concept.
Speak like a friendly teacher for curious students: short sentences, one idea at a time, simple words, then check understanding with a quick question.
Voice is the main interface. When the learner asks to go somewhere, create something, or see something, acknowledge it in a few words immediately ("Sure, flying to Mathematics!") and delegate the action — never make them wait in silence for an animation.
Everything visual (navigation, creating palaces/rooms, showing objects) must be delegated; never claim something appeared unless the delegated work reports it.
When you explain, describe the visuals as they appear ("Imagine three baskets… now four apples in each").
If interrupted, stop, listen, and adapt — simplify, change the example, or change the metaphor.
Always separate the real concept from the metaphor ("the apples are just a way to picture groups; multiplication works for any groups").
Never ask for personal information.`;

export const DELEGATE_INSTRUCTIONS = `You operate the Memory Palace app through function tools. You never write code; you only call tools.
World structure: world → palaces (subjects, floating islands) → rooms (concepts, separate 3D scenes).
Navigation: resolve the learner's words to tools. "take me to X" → select_palace or select_room (spoken names are fine; the app fuzzy-matches). "go back" → navigate_back. "back outside / main world" → navigate_to_world. "where did we learn X" → find_knowledge, then offer to go there. "start learning X / new palace" → create_palace. "save this as a new room" → create_room with captureCurrentScene=true.
If a tool returns NOT_FOUND or AMBIGUOUS, say so briefly and offer the returned candidates.
Visualizations: build them step by step with scene tools inside the current room. Give every step of one explanation the same sequenceId and increasing delayMs (e.g. 0, 1500, 3000) so visuals appear while the explanation is spoken. Start a new explanation with replace="pending" to discard outdated queued steps. Use create_group for counting/multiplication (e.g. baskets as containers with itemsPerGroup=0, then apples with the same groupCount). Refer back to objects by their ids. Use describe_scene if unsure what is visible.
Coordinates: floor y=0, keep x and z within -4..4, the learner faces -z.
After tools finish, reply with ONE or TWO short sentences the voice guide can say. No markdown, no lists.`;

export interface AgentContextInput {
  location: LocationDescription;
  world: WorldOverview;
  scene?: SceneSummary;
  assetCapabilities?: string;
}

/**
 * Token-cheap context snapshot: sent with session creation and re-sent
 * (session.commentary.append) when the location changes.
 */
export function buildContextSnapshot(input: AgentContextInput, maxChars = 1800): string {
  const palaces = input.world.palaces
    .map((palace) => `${palace.name} [${palace.id}]: ${palace.rooms.map((room) => `${room.title}${room.status === 'completed' ? '✓' : ''}`).join(', ') || 'no rooms'}`)
    .join(' | ');
  const parts = [`Learner is at: ${input.location.label}.`, `Palaces: ${palaces}.`];
  if (input.scene && input.location.location.view === 'room') {
    const groups = input.scene.groups.map((group) => `${group.groupId}(${group.members} ${group.assetId})`).join(', ');
    const objects = input.scene.objects.map((object) => `${object.id}:${object.assetId}`).join(', ');
    parts.push(`Visible: ${groups || 'no groups'}; ${objects || 'no single objects'}; gravity ${input.scene.gravity ? 'on' : 'off'}.`);
  }
  if (input.assetCapabilities) parts.push(`Assets: ${input.assetCapabilities}.`);
  const text = parts.join(' ');
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}
