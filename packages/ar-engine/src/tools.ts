/**
 * Function tools exposed to GPT-Live's backend (Responses delegation). Executed in the BROWSER
 * against the canonical scene state (see apps/web/src/experimental/ar-classroom/ar-tools.ts).
 * Plain JSON Schemas (Responses function-tool format).
 */
const vec3 = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const animItems = { type: 'object', properties: {
  type: { enum: ['spin', 'orbit', 'oscillate', 'pulse', 'appear', 'disappear', 'path', 'blink'] },
  axis: { enum: ['x', 'y', 'z'] }, speed: { type: 'number' }, prop: { enum: ['position', 'rotation', 'scale'] },
  amplitude: { type: 'number' }, frequency: { type: 'number' }, phase: { type: 'number' }, radius: { type: 'number' },
  center: vec3, delay: { type: 'number' }, duration: { type: 'number' }, loop: { type: 'boolean' },
}, required: ['type'] };

export interface ArToolDef { name: string; description: string; parameters: Record<string, unknown> }

export const AR_TOOLS: ArToolDef[] = [
  { name: 'generate_visualization',
    description: 'Build a NEW interactive 3D visualization of any educational concept and show it over the camera view. Replaces the current scene. Takes several seconds. Pass a rich, self-contained description of what to depict and which aspects to emphasise, in English, including what the learner already knows or asked.',
    parameters: { type: 'object', properties: { request: { type: 'string', description: 'What to visualize and how to teach it.' }, learner_level: { type: 'string', description: 'e.g. beginner, high-school, university (optional)' } }, required: ['request'] } },
  { name: 'update_visualization',
    description: 'Modify the CURRENT scene with a targeted patch (add parts, restructure, change many things, add an example, show the equation, show inside, change behaviour). Use for any edit that is not a single simple transform. Does not regenerate the scene.',
    parameters: { type: 'object', properties: { request: { type: 'string', description: 'The change to make, referring to object ids/names from the scene.' } }, required: ['request'] } },
  { name: 'transform_object',
    description: 'Directly change one existing object: move/rotate/scale/recolor/hide. Position/rotation are [x,y,z] (rotation in degrees); scale is a number or [x,y,z] multiplier replacement.',
    parameters: { type: 'object', properties: { id: { type: 'string', description: 'object id or its name' }, position: vec3, rotation: vec3, scale: { anyOf: [{ type: 'number' }, vec3] }, color: { type: 'string' }, opacity: { type: 'number' }, visible: { type: 'boolean' } }, required: ['id'] } },
  { name: 'highlight_object', description: 'Highlight (glow) objects while explaining them. on=false clears. Highlighting replaces any previous highlight.',
    parameters: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, on: { type: 'boolean' }, color: { type: 'string' } }, required: ['ids'] } },
  { name: 'animate_object', description: 'Set or add animation presets on an object (spin, orbit, oscillate, pulse, appear, disappear, path, blink).',
    parameters: { type: 'object', properties: { id: { type: 'string' }, animations: { type: 'array', items: animItems }, mode: { enum: ['replace', 'add'] } }, required: ['id', 'animations'] } },
  { name: 'set_simulation_parameter', description: 'Set a named adjustable parameter of the scene (see Parameters in the scene description). Value is clamped to its range.',
    parameters: { type: 'object', properties: { id: { type: 'string' }, value: { type: 'number' } }, required: ['id', 'value'] } },
  { name: 'show_labels', description: 'Show or hide text labels. ids = array of object ids or "all".',
    parameters: { type: 'object', properties: { ids: { anyOf: [{ const: 'all' }, { type: 'array', items: { type: 'string' } }] }, visible: { type: 'boolean' } }, required: ['ids', 'visible'] } },
  { name: 'remove_objects', description: 'Remove objects (and their children) from the scene.',
    parameters: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
  { name: 'set_camera_focus', description: 'Move the view to focus on an object or point, and/or zoom (0.2-4, 1 = default).',
    parameters: { type: 'object', properties: { node_id: { type: 'string' }, target: vec3, zoom: { type: 'number' } } } },
  { name: 'set_playback', description: 'Change animation speed (0-8, 1 = normal) and/or pause/resume all animations.',
    parameters: { type: 'object', properties: { speed: { type: 'number' }, paused: { type: 'boolean' } } } },
  { name: 'inspect_scene', description: 'Return the current scene state: objects, ids, parameters, highlights. Call before editing if unsure what exists.', parameters: { type: 'object', properties: {} } },
  { name: 'inspect_camera', description: 'Capture ONE frame of the live camera and have a vision model describe it (the learner is shown that a frame is being sent). Use when the learner asks about what they are pointing the camera at. Optionally pass a focused question.',
    parameters: { type: 'object', properties: { question: { type: 'string' } } } },
  { name: 'clear_scene', description: 'Remove everything and return to an empty scene.', parameters: { type: 'object', properties: {} } },
];

export function buildResponsesFunctionTools() {
  return AR_TOOLS.map((t) => ({ type: 'function' as const, name: t.name, description: t.description, parameters: t.parameters, strict: false }));
}
