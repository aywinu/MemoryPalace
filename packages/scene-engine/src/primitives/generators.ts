import type { ExpandedPart, Generator, Part, Vec3 } from '@memory-palace/shared';
const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const palette = ['#36cfc9', '#ffcc66', '#f06c9b', '#8c7eff'];
function part(id: string, shape: ExpandedPart['shape'], position: Vec3, size: Vec3, color = '#36cfc9'): ExpandedPart {
  return { id, shape, position, size, color, material: 'glossy' };
}
function rod(id: string, a: Vec3, b: Vec3, color = '#d5e8ff', radius = 0.035): ExpandedPart {
  return { ...part(id, 'tube', zero(), { x: 1, y: 1, z: 1 }, color), points: [a, b], radius };
}
/** Deterministic, data-only expansion. Checks limits before allocating, including Cartesian grid products. */
export function expandGenerator(g: Generator): ExpandedPart[] {
  const out: ExpandedPart[] = [];
  if (g.kind === 'helix') {
    const strands: Vec3[][] = [[], []];
    const n = Math.min(63, Math.max(g.rungs, Math.ceil(g.turns * 16)));
    for (let i = 0; i <= n; i++) {
      const theta = i / n * g.turns * Math.PI * 2;
      for (let s = 0; s < (g.double ? 2 : 1); s++) strands[s]!.push({ x: Math.cos(theta + s * Math.PI) * g.radius, y: 0.08 + i / n * g.height, z: Math.sin(theta + s * Math.PI) * g.radius });
    }
    strands.slice(0, g.double ? 2 : 1).forEach((points, i) => out.push({ ...rod(`strand-${i + 1}`, points[0]!, points.at(-1)!, g.strandColor ?? '#51c8ee', 0.065), points }));
    for (let i = 0; i < g.rungs; i++) {
      const theta = i / (g.rungs - 1) * g.turns * Math.PI * 2;
      const a = { x: Math.cos(theta) * g.radius, y: 0.08 + i / (g.rungs - 1) * g.height, z: Math.sin(theta) * g.radius };
      const mid = { x: 0, y: a.y, z: 0 };
      const b = { x: -a.x, y: a.y, z: -a.z };
      const colors = g.rungColors ?? palette;
      out.push(rod(`rung-${i + 1}-a`, a, mid, colors[i % colors.length], 0.045));
      if (g.double) out.push(rod(`rung-${i + 1}-b`, mid, b, colors[(i + 1) % colors.length], 0.045));
    }
  } else if (g.kind === 'graph' || g.kind === 'molecule') {
    const nodes = g.kind === 'graph' ? g.nodes : g.atoms;
    const edges = g.kind === 'graph' ? g.edges : g.bonds;
    const lookup = new Map(nodes.map(n => [n.id, n]));
    if (lookup.size !== nodes.length) throw new Error('node ids must be unique');
    for (const [i,n] of nodes.entries()) {
      const diameter = 'size' in n && typeof n.size === 'number' ? n.size : 0.4;
      out.push(part(n.id, 'sphere', n.position, { x: diameter, y: diameter, z: diameter }, n.color ?? palette[i % palette.length]));
    }
    edges.forEach(([a, b], i) => {
      if (!lookup.has(a) || !lookup.has(b) || a === b) throw new Error(`invalid edge ${a}/${b}`);
      out.push(rod(`edge-${i + 1}`, lookup.get(a)!.position, lookup.get(b)!.position, '#b6cce5', 0.055));
    });
  } else if (g.kind === 'tree') {
    const visit = (level: number, index: number, parent?: Vec3) => {
      const width = 3.4 / Math.pow(g.branching, level);
      const position = { x: (index - (Math.pow(g.branching, level) - 1) / 2) * width, y: (g.depth - level) * 0.65 + 0.15, z: 0 };
      const id = `node-${level}-${index}`;
      out.push(part(id, 'sphere', position, { x: 0.23, y: 0.23, z: 0.23 }, palette[level % 4]));
      if (parent) out.push(rod(`edge-${level}-${index}`, parent, position));
      if (level < g.depth) for (let c = 0; c < g.branching; c++) visit(level + 1, index * g.branching + c, position);
    };
    visit(0, 0);
  } else {
    const n = g.kind === 'grid' ? g.rows * g.cols * (g.layers ?? 1) : g.count;
    if (n > 400) throw new Error('generator exceeds 400 parts per model');
    for (let i = 0; i < n; i++) {
      const p = { x: 0, y: g.size.y / 2, z: 0 };
      let yaw = 0;
      if (g.kind === 'grid') { p.x = ((i % g.cols) - (g.cols - 1) / 2) * g.spacing; p.z = (Math.floor(i / g.cols) % g.rows - (g.rows - 1) / 2) * g.spacing; p.y += Math.floor(i / (g.rows * g.cols)) * g.spacing; }
      if (g.kind === 'stack') p.y += i * (g.size.y + g.gap);
      if (g.kind === 'radial') { const t = i / n * Math.PI * 2; p.x = Math.sin(t) * g.radius; p.z = Math.cos(t) * g.radius; yaw = g.faceCenter ? t * 180 / Math.PI + 180 : 0; }
      if (g.kind === 'chain') { const t = n === 1 ? 0 : i / (n - 1); p.x = (i - (n - 1) / 2) * g.spacing; if (g.curve === 'wave') p.y += (Math.sin(t * Math.PI * 2) + 1) * 0.3; if (g.curve === 'arc') { p.y += Math.sin(t * Math.PI); p.z = Math.cos(t * Math.PI) * 0.3; } }
      const colors = g.kind === 'grid' ? g.colorCycle ?? palette : palette;
      out.push({ ...part(`generated-${i + 1}`, g.shape, p, g.size, colors[i % colors.length]), rotationDeg: { x: 0, y: yaw, z: 0 } });
    }
  }
  return out;
}
export function expandParts(parts: Part[], generator?: Generator, existingIds: string[] = []): ExpandedPart[] {
  const output = generator ? expandGenerator(generator) : [];
  const total = output.length + parts.reduce((n,p) => n + (p.repeat?.count ?? 1), 0);
  if (total > 400) throw new Error('expanded model exceeds 400 parts');
  parts.forEach((p, index) => {
    if (p.shape === 'text' ? !p.text || !!p.points : !!p.text) throw new Error('text is required only for text parts');
    if (p.shape === 'tube' ? !p.points || p.points.length < 2 : !!p.points || p.radius !== undefined) throw new Error('points/radius are only for tube parts; tubes need at least two points');
    const { repeat, ...base } = p;
    for (let i = 0; i < (repeat?.count ?? 1); i++) {
      const factor = Math.pow(repeat?.scaleStep ?? 1, i);
      if (!Number.isFinite(factor) || factor > 40 || factor < 0.0001) throw new Error('repeat scale exceeds safe range');
      const id = p.id ?? `part-${existingIds.length + index + 1}`;
      const size = { x: p.size.x * factor, y: p.size.y * factor, z: p.size.z * factor };
      if (Math.max(size.x, size.y, size.z) > 40) throw new Error('expanded part size exceeds 40 metres');
      output.push({ ...base, id: i ? `${id}-${i + 1}` : id, size,
        position: { x: p.position.x + i * (repeat?.offset.x ?? 0), y: p.position.y + i * (repeat?.offset.y ?? 0), z: p.position.z + i * (repeat?.offset.z ?? 0) },
        rotationDeg: { x: (p.rotationDeg?.x ?? 0) + i * (repeat?.rotationStepDeg?.x ?? 0), y: (p.rotationDeg?.y ?? 0) + i * (repeat?.rotationStepDeg?.y ?? 0), z: (p.rotationDeg?.z ?? 0) + i * (repeat?.rotationStepDeg?.z ?? 0) },
        ...(repeat?.colorCycle ? { color: repeat.colorCycle[i % repeat.colorCycle.length] } : {}),
        ...(p.points ? { points: p.points.map(v => ({ x: v.x * factor, y: v.y * factor, z: v.z * factor })), radius: (p.radius ?? 0.035) * factor } : {}),
      });
    }
  });
  const ids = [...existingIds, ...output.map(p => p.id)];
  if (new Set(ids).size !== ids.length || ids.some(id => id.length > 80)) throw new Error('part ids must be unique and at most 80 characters');
  return output;
}
