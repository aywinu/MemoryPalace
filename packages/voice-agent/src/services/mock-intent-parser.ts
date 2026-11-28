import { normalizeText, resolveByName, type LocationDescription, type WorldOverview } from '@memory-palace/shared';

/**
 * MOCK ONLY. A keyword parser that turns a few scripted phrases into the
 * same tool calls GPT-Live's backend would make. It exists so the app,
 * the renderer and the tool path can be developed and demoed offline.
 * It is not natural-language understanding and must never be presented as AI.
 */

export interface MockStep {
  /** Text the mock "speaks" (shown as an assistant transcript). */
  say?: string;
  tool?: { name: string; args: Record<string, unknown> };
  /** Wait before this step (simulates speech pacing). */
  waitMs?: number;
}

export interface MockContext {
  location: LocationDescription;
  world: WorldOverview;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };

function numberNear(text: string, noun: RegExp): number | undefined {
  const match = text.match(new RegExp(`(\\d+|${Object.keys(NUMBER_WORDS).join('|')})\\s+(?:${noun.source})`));
  if (!match) return undefined;
  const raw = match[1]!;
  return /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (char) => char.toUpperCase()).trim();
}

function capture(text: string, regex: RegExp): string | undefined {
  const value = text.match(regex)?.[1]?.trim();
  return value ? value.replace(/\b(palace|room|please)\b/g, '').replace(/\s+/g, ' ').trim() || undefined : undefined;
}

function multiplicationLesson(groups: number, perGroup: number, item: string, container = 'basket'): MockStep[] {
  const sequenceId = `mult-${groups}x${perGroup}-${item}`;
  const plural = (word: string, n: number) => (n === 1 ? word : `${word}s`);
  return [
    { tool: { name: 'reset_scene', args: { keepEnvironment: true, sequenceId, replace: 'pending' } } },
    { say: `Imagine we have ${groups} ${plural(container, groups)}…` },
    { tool: { name: 'create_group', args: { groupId: 'baskets', itemAssetId: item, containerAssetId: container, groupCount: groups, itemsPerGroup: 0, groupLabel: `${container} {n}`, sequenceId } } },
    { waitMs: 1400, say: `…with ${perGroup} ${plural(item, perGroup)} in each one.` },
    { tool: { name: 'create_group', args: { groupId: 'fruit', itemAssetId: item, groupCount: groups, itemsPerGroup: perGroup, sequenceId } } },
    { waitMs: 1600, say: `Count them: ${Array.from({ length: groups }, () => perGroup).join(' plus ')} makes ${groups * perGroup}. That's ${groups} times ${perGroup}!` },
    { tool: { name: 'show_label', args: { labelId: 'equation', text: `${groups} × ${perGroup} = ${groups * perGroup}`, position: { x: 0, y: 2.2, z: 0 }, sequenceId } } },
    { tool: { name: 'play_animation', args: { targetId: 'fruit', animation: 'bounce', sequenceId, delayMs: 400 } } },
    { waitMs: 900, say: 'Multiplication is just repeated addition of equal groups. The apples are only a picture — it works for any groups.' },
  ];
}

function gravityLesson(gravity: boolean): MockStep[] {
  const sequenceId = `gravity-${gravity}`;
  return [
    { tool: { name: 'reset_scene', args: { sequenceId, replace: 'pending' } } },
    { tool: { name: 'set_environment', args: { gravity, sequenceId } } },
    { tool: { name: 'spawn_object', args: { objectId: 'scientist', assetId: 'character', position: { x: -1.2, y: 0, z: 0 }, label: 'scientist', sequenceId } } },
    { tool: { name: 'spawn_object', args: { objectId: 'ball', assetId: 'ball', position: { x: -0.5, y: 2.4, z: 0 }, animation: 'none', sequenceId } } },
    { say: gravity ? 'Watch our scientist let go of the ball…' : 'Now imagine we switch gravity off…' },
    { waitMs: 900, tool: { name: 'play_animation', args: { targetId: 'ball', animation: gravity ? 'fall' : 'float', loop: !gravity, sequenceId } } },
    {
      say: gravity
        ? 'It falls! Earth pulls everything toward its centre — that pull is gravity.'
        : 'The ball just floats. Without gravity, nothing pulls it down, so it keeps doing what it was doing.',
    },
    { tool: { name: 'highlight_object', args: { targetId: 'ball', sequenceId } } },
  ];
}

function networkLesson(): MockStep[] {
  const sequenceId = 'tcp-udp';
  return [
    { tool: { name: 'reset_scene', args: { sequenceId, replace: 'pending' } } },
    { say: 'Meet two couriers. The blue robot is TCP, the orange one is UDP.' },
    { tool: { name: 'spawn_object', args: { objectId: 'tcp-courier', assetId: 'robot', position: { x: -2, y: 0, z: -0.8 }, label: 'TCP', color: '#54a0ff', sequenceId } } },
    { tool: { name: 'spawn_object', args: { objectId: 'udp-courier', assetId: 'character', position: { x: -2, y: 0, z: 0.9 }, label: 'UDP', color: '#ff9f43', sequenceId } } },
    { waitMs: 900, say: 'TCP checks every parcel arrives, in order. UDP just runs — faster, but parcels can get lost.' },
    { tool: { name: 'move_object', args: { targetId: 'tcp-courier', to: { x: 2, y: 0, z: -0.8 }, durationMs: 2400, sequenceId } } },
    { tool: { name: 'move_object', args: { targetId: 'udp-courier', to: { x: 2.4, y: 0, z: 0.9 }, durationMs: 1000, sequenceId } } },
  ];
}

function findRoomEverywhere(world: WorldOverview, query: string, palaceId?: string) {
  const rooms = world.palaces.flatMap((palace) => palace.rooms.map((room) => ({ id: room.id, name: room.title, palaceId: palace.id })));
  const preferred = palaceId ? rooms.filter((room) => room.palaceId === palaceId) : [];
  const local = preferred.length ? resolveByName(preferred, query) : { kind: 'none' as const };
  return local.kind === 'match' ? local : resolveByName(rooms, query);
}

function ensureRoom(context: MockContext, title: string): MockStep[] {
  const location = context.location.location;
  if (location.view === 'room' && normalizeText(context.location.roomTitle ?? '').includes(normalizeText(title))) return [];
  return [{ say: `Let's go to the ${title} room.` }, { tool: { name: 'select_room', args: { target: title } } }, { waitMs: 500 }];
}

export function planMockResponse(rawText: string, context: MockContext): MockStep[] {
  const text = rawText
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
  const location = context.location.location;
  const currentPalaceId = location.view === 'world' ? undefined : location.palaceId;

  if (!text) return [];

  // ── World management ─────────────────────────────────────────────────
  if (/\b(create|new|start|crea|nuevo|empez)/.test(text) && /\b(palace|palacio)\b|start learning|empezar a aprender/.test(text)) {
    const subject =
      capture(text, /(?:learning|aprender|for|para|about|de)\s+([a-z\s]+?)(?:[.,!?]|$| create| and)/) ??
      capture(text, /(?:a|an|new)\s+([a-z\s]+?)\s+palace/) ??
      'New Subject';
    const name = titleCase(subject);
    return [{ say: `Building a new ${name} palace for you…` }, { tool: { name: 'create_palace', args: { name, subject: name } } }, { say: 'There it is — a fresh island, ready to grow.' }];
  }

  if (/\b(save|guarda)\b/.test(text)) {
    const title = capture(text, /(?:called|named|llamad[ao])\s+([a-z0-9\s]+)/) ?? `${context.location.roomTitle ?? 'New'} Practice`;
    return [
      { say: "Saving what we've learned as a new room…" },
      { tool: { name: 'create_room', args: { title: titleCase(title), captureCurrentScene: true, enterRoom: false } } },
      { say: 'Saved! Your palace just grew a little — go back outside to see it.' },
    ];
  }

  if (/\b(create|add|new|crea)\b.*\b(room|sala)\b/.test(text)) {
    const title = capture(text, /(?:for|about|called|named|para|sobre)\s+([a-z0-9\s]+)/) ?? 'New Room';
    if (!currentPalaceId) return [{ say: 'Which palace should the room go in? Open a palace first, or say "take me to Physics".' }];
    return [{ say: `Creating a ${titleCase(title)} room…` }, { tool: { name: 'create_room', args: { title: titleCase(title) } } }];
  }

  if (/\b(rename|renombra)\b/.test(text)) {
    const newName = capture(text, /\bto\s+([a-z0-9\s]+)/) ?? capture(text, /\ba\s+([a-z0-9\s]+)/);
    if (!newName) return [{ say: 'What should the new name be? Try "rename this palace to Algebra".' }];
    const tool = location.view === 'room' ? 'rename_room' : 'rename_palace';
    return [{ tool: { name: tool, args: { newName: titleCase(newName) } } }, { say: `Done — it's now called ${titleCase(newName)}.` }];
  }

  // ── Navigation ───────────────────────────────────────────────────────
  if (/\b(main world|outside|world|mundo|afuera|fuera|all (my )?palaces|home)\b/.test(text)) {
    return [{ say: 'Heading back out to your world.' }, { tool: { name: 'navigate_to_world', args: {} } }];
  }
  if (/^(go )?back\b|\bvolver\b|\batras\b/.test(text) && !/\bwhere\b/.test(text)) {
    return [{ say: 'Going back.' }, { tool: { name: 'navigate_back', args: {} } }];
  }
  if (/\bwhere (did|do|have) (we|i)\b|\bdonde\b/.test(text)) {
    const query = capture(text, /(?:about|learn(?:ed)?|stud(?:y|ied)|aprendimos)\s+(?:about\s+)?([a-z0-9\s]+)/) ?? text;
    return [{ tool: { name: 'find_knowledge', args: { query } } }, { say: 'I searched your palaces — tap a result or say "take me there".' }];
  }
  if (/\b(list|what|which)\b.*\bpalaces\b/.test(text)) {
    const names = context.world.palaces.map((palace) => palace.name).join(', ');
    return [{ tool: { name: 'list_palaces', args: {} } }, { say: `You have ${context.world.palaces.length} palaces: ${names}.` }];
  }

  // ── Lessons ──────────────────────────────────────────────────────────
  if (/\b(no|without|sin|zero|turn off)\b.*\b(gravity|gravedad)\b/.test(text)) {
    return [...ensureRoom(context, 'Gravity'), ...gravityLesson(false)];
  }
  if (/\b(gravity|gravedad|fall\w*|caen)\b/.test(text)) {
    return [...ensureRoom(context, 'Gravity'), ...gravityLesson(true)];
  }
  if (/\b(tcp|udp)\b/.test(text)) {
    return [...ensureRoom(context, 'Computer Networks'), ...networkLesson()];
  }
  const baskets = numberNear(text, /baskets?|cestas?|groups?/);
  if (baskets !== undefined) {
    const each = numberNear(text, /apples?|each|items?|manzanas?/) ?? 4;
    return [{ say: `Okay — only ${baskets}.` }, ...multiplicationLesson(Math.min(10, baskets), Math.min(12, each), 'apple').slice(0, -1)];
  }
  if (/\b(another|different|otro|other) example\b|\bagain\b|\banother\b/.test(text)) {
    return [{ say: "Let's try stars this time." }, ...multiplicationLesson(2, 5, 'star', 'platform')];
  }
  if (/\b(multipl\w*|times|veces)\b/.test(text)) {
    return [...ensureRoom(context, 'Multiplication'), ...multiplicationLesson(3, 4, 'apple')];
  }
  if (/\bwhy\b.*\b(twelve|12)\b/.test(text)) {
    return [
      { tool: { name: 'highlight_object', args: { targetId: 'fruit' } } },
      { say: 'Look at the glowing apples: four, plus four, plus four. Adding the same number three times is twelve.' },
    ];
  }
  if (/\bhighlight|resalta\b/.test(text)) {
    return [{ tool: { name: 'highlight_object', args: { targetId: 'fruit' } } }, { say: 'Highlighted!' }];
  }
  if (/\b(clear|reset|limpia)\b/.test(text)) {
    return [{ tool: { name: 'reset_scene', args: { replace: 'pending' } } }, { say: 'Clean slate.' }];
  }

  // Generic "take me to X" / "open X" / bare name.
  const destination = capture(text, /(?:take me to|go to|open|let'?s (?:go to|revisit|visit)|visit|enter|ir a|llevame a|abre)\s+([a-z0-9\s]+)/) ?? text;
  const room = findRoomEverywhere(context.world, destination, currentPalaceId);
  const palace = resolveByName(context.world.palaces.map((p) => ({ id: p.id, name: p.name, aliases: [p.subject] })), destination);
  if (palace.kind === 'match' && (room.kind !== 'match' || palace.score >= room.score)) {
    return [{ say: `Sure, let's go to ${palace.item.name}.` }, { tool: { name: 'select_palace', args: { target: palace.item.id } } }];
  }
  if (room.kind === 'match') {
    return [{ say: `Opening the ${room.item.name} room.` }, { tool: { name: 'select_room', args: { target: room.item.id } } }];
  }

  return [
    {
      say: `(Mock agent) I only understand scripted phrases, like "take me to Mathematics", "explain multiplication", "show me only two baskets", "what if there was no gravity?", "save this as a new room" or "go back outside". Real conversation needs GPT-Live mode.`,
    },
  ];
}
