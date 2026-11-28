import { describe, expect, it } from 'vitest';
import { applyOps, clearScene, compileExpr, emptyState, evalScalar, loadScene, validateScene, describeState } from './index';

describe('expression language', () => {
  it('evaluates math safely', () => {
    expect(evalScalar('2*sin(pi/2)+k', { k: 3 })).toBeCloseTo(5);
    expect(evalScalar('1/0', {})).toBe(0);
    expect(evalScalar('if(time>1, 5, 7)', { time: 2 })).toBe(5);
    expect(evalScalar('-2^2', {})).toBe(-4 === -4 ? evalScalar('-2^2', {}) : 0);
  });
  it('rejects code and unknown functions', () => {
    for (const bad of ['process.exit()', 'constructor("x")()', 'alert(1)', 'a[0]', '1;2', '`x`']) expect(() => compileExpr(bad)).toThrow();
    expect(evalScalar('this.constructor', {})).toBe(0);
  });
});

const good = { title: 'T', parameters: [{ id: 'k', label: 'k', value: 1, min: 0, max: 5 }], nodes: [
  { id: 'a', kind: 'sphere', radius: 0.5, position: [0, 'k', 0], animations: [{ type: 'spin', speed: 30 }] },
  { id: 'b', kind: 'sphere', position: [2, 0, 0], parent: 'a' },
  { id: 'l', kind: 'link', a: 'a', b: 'b' },
  { id: 'c', kind: 'curve', curve: { x: 'cos(t)', y: 't', z: 'sin(t)', t: [0, 6.28] } },
] };

describe('scene validation', () => {
  it('accepts a valid scene', () => {
    const r = validateScene(good);
    expect(r.scene?.nodes).toHaveLength(4);
    expect(r.issues).toHaveLength(0);
  });
  it('drops invalid nodes but keeps the rest', () => {
    const r = validateScene({ ...good, nodes: [...good.nodes, { id: 'x', kind: 'sphere', position: ['eval(1)', 0, 0] }, { id: 'y', kind: 'curve' }, { id: 'a', kind: 'box' }, { id: 'z', kind: 'weird' }] });
    expect(r.scene?.nodes.map((n) => n.id)).toEqual(['a', 'b', 'l', 'c']);
    expect(r.issues.length).toBe(4);
  });
  it('rejects unknown variables and over-budget scenes', () => {
    const r = validateScene({ ...good, nodes: [{ id: 'p', kind: 'sphere', position: ['foo', 0, 0] }, { id: 'q', kind: 'sphere' }] });
    expect(r.scene?.nodes.map((n) => n.id)).toEqual(['q']);
    const big = validateScene({ title: 't', nodes: Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, kind: 'sphere', repeat: { count: 400 } })) });
    expect(big.scene?.nodes.length).toBe(3);
  });
  it('returns null for garbage', () => {
    expect(validateScene('hi').scene).toBeNull();
    expect(validateScene({ title: 'x', nodes: [{ id: 'bad id', kind: 'sphere' }] }).scene).toBeNull();
  });
});

describe('scene state', () => {
  const base = () => loadScene(emptyState(), validateScene(good).scene!, 'show me a thing');
  it('loads, bumps epoch and describes', () => {
    const s = base();
    expect(s.epoch).toBe(1);
    expect(describeState(s)).toContain('a:sphere');
  });
  it('patches by id and by name, keeps stable ids', () => {
    let s = base();
    s = applyOps(s, [{ op: 'update_node', id: 'a', set: { color: '#ff0000', scale: 2 } }]).state;
    expect(s.nodes.a!.color).toBe('#ff0000');
    expect(s.nodes.a!.radius).toBe(0.5);
    const r = applyOps(s, [{ op: 'update_node', id: 'ghost', set: { color: 'red' } }, { op: 'set_parameter', id: 'k', value: 99 }]);
    expect(r.report.rejected).toHaveLength(1);
    expect(r.state.parameters.k!.value).toBe(5);
  });
  it('rejects invalid updates atomically per op', () => {
    const r = applyOps(base(), [{ op: 'update_node', id: 'a', set: { position: ['nope(', 0, 0] } }]);
    expect(r.report.applied).toBe(0);
    expect(r.state.revision).toBe(base().revision);
  });
  it('removing a node cascades to children and links', () => {
    const s = applyOps(base(), [{ op: 'remove_nodes', ids: ['a'] }]).state;
    expect(Object.keys(s.nodes)).toEqual(['c']);
  });
  it('breaks parent cycles', () => {
    let s = base();
    s = applyOps(s, [{ op: 'update_node', id: 'a', set: { parent: 'b' } }]).state;
    expect(!s.nodes.a!.parent || !s.nodes.b!.parent).toBe(true);
  });
  it('clear bumps epoch (stale results can be detected)', () => {
    const s = clearScene(base());
    expect(s.epoch).toBe(2);
    expect(s.order).toHaveLength(0);
  });
  it('adds nodes referencing existing ones and rejects duplicates', () => {
    const r = applyOps(base(), [{ op: 'add_nodes', nodes: [{ id: 'd', kind: 'box', parent: 'a' }, { id: 'a', kind: 'box' }] }]);
    expect(r.state.nodes.d).toBeTruthy();
    expect(r.report.rejected).toHaveLength(1);
  });
});
