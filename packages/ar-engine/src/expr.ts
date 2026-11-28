/**
 * Safe math-expression language used for every AI-authored numeric field.
 * Hand-written recursive-descent parser → closure tree. NO eval / new Function.
 *
 * Grammar: ternary-less; operators + - * / % ^ (right assoc), unary -, comparisons
 * (< > <= >= == !=, yield 1/0), && ||, function calls from a fixed whitelist,
 * identifiers (variables resolved from the scope at evaluation time), numbers.
 */

export type Scope = Record<string, number>;
export type CompiledExpr = { fn: (scope: Scope) => number; vars: string[] };

const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  atan2: Math.atan2, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10, log2: Math.log2,
  pow: Math.pow, min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  sign: Math.sign, fract: (x) => x - Math.floor(x), mod: (a, b) => ((a % b) + b) % b,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b),
  mix: (a, b, t) => a + (b - a) * t,
  smoothstep: (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a || 1), 0), 1); return t * t * (3 - 2 * t); },
  step: (e, x) => (x < e ? 0 : 1),
  sq: (x) => x * x,
  gauss: (x, mu, sigma) => Math.exp(-((x - mu) ** 2) / (2 * (sigma || 1) ** 2)),
  hash: (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); },
  if: (c, a, b) => (c ? a : b),
  sawtooth: (x) => x - Math.floor(x),
  square: (x) => (Math.sin(x) >= 0 ? 1 : -1),
  tri: (x) => 2 * Math.abs(2 * (x / (2 * Math.PI) - Math.floor(x / (2 * Math.PI) + 0.5))) - 1,
};
const CONSTS: Record<string, number> = { pi: Math.PI, tau: Math.PI * 2, e: Math.E };
export const EXPR_FUNCTIONS = Object.keys(FUNCS);
export const EXPR_CONSTANTS = Object.keys(CONSTS);

type Tok = { t: 'num' | 'id' | 'op' | 'end'; v: string; n?: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/%^(),<>]))/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new Error(`unexpected character '${src.slice(pos).trim()[0]}'`);
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'num', v: m[1], n: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] });
    else out.push({ t: 'op', v: m[3]! });
  }
  out.push({ t: 'end', v: '' });
  return out;
}

type Fn = (s: Scope) => number;

export function compileExpr(src: string): CompiledExpr {
  if (src.length > 400) throw new Error('expression too long (max 400 chars)');
  const toks = tokenize(src);
  let p = 0;
  const vars = new Set<string>();
  const peek = () => toks[p]!;
  const next = () => toks[p++]!;
  const accept = (v: string) => (peek().t === 'op' && peek().v === v ? (p++, true) : false);
  const expect = (v: string) => { if (!accept(v)) throw new Error(`expected '${v}'`); };

  const parseOr = (): Fn => {
    let l = parseAnd();
    while (accept('||')) { const a = l, b = parseAnd(); l = (s) => (a(s) || b(s) ? 1 : 0); }
    return l;
  };
  const parseAnd = (): Fn => {
    let l = parseCmp();
    while (accept('&&')) { const a = l, b = parseCmp(); l = (s) => (a(s) && b(s) ? 1 : 0); }
    return l;
  };
  const parseCmp = (): Fn => {
    let l = parseAdd();
    for (;;) {
      const op = peek().t === 'op' ? peek().v : '';
      if (!['<', '>', '<=', '>=', '==', '!='].includes(op)) return l;
      p++;
      const a = l, b = parseAdd();
      l = op === '<' ? (s) => +(a(s) < b(s)) : op === '>' ? (s) => +(a(s) > b(s)) : op === '<=' ? (s) => +(a(s) <= b(s))
        : op === '>=' ? (s) => +(a(s) >= b(s)) : op === '==' ? (s) => +(a(s) === b(s)) : (s) => +(a(s) !== b(s));
    }
  };
  const parseAdd = (): Fn => {
    let l = parseMul();
    for (;;) {
      if (accept('+')) { const a = l, b = parseMul(); l = (s) => a(s) + b(s); }
      else if (accept('-')) { const a = l, b = parseMul(); l = (s) => a(s) - b(s); }
      else return l;
    }
  };
  const parseMul = (): Fn => {
    let l = parseUnary();
    for (;;) {
      if (accept('*')) { const a = l, b = parseUnary(); l = (s) => a(s) * b(s); }
      else if (accept('/')) { const a = l, b = parseUnary(); l = (s) => { const d = b(s); return d === 0 ? 0 : a(s) / d; }; }
      else if (accept('%')) { const a = l, b = parseUnary(); l = (s) => { const d = b(s); return d === 0 ? 0 : a(s) % d; }; }
      else return l;
    }
  };
  const parseUnary = (): Fn => {
    if (accept('-')) { const a = parseUnary(); return (s) => -a(s); }
    if (accept('+')) return parseUnary();
    return parsePow();
  };
  const parsePow = (): Fn => {
    const base = parsePrimary();
    if (accept('^')) { const e = parseUnary(); return (s) => { const r = Math.pow(base(s), e(s)); return Number.isFinite(r) ? r : 0; }; }
    return base;
  };
  const parsePrimary = (): Fn => {
    const t = next();
    if (t.t === 'num') { const n = t.n!; return () => n; }
    if (t.t === 'op' && t.v === '(') { const e = parseOr(); expect(')'); return e; }
    if (t.t === 'id') {
      if (accept('(')) {
        const f = FUNCS[t.v];
        if (!f) throw new Error(`unknown function '${t.v}'`);
        const args: Fn[] = [];
        if (!accept(')')) { do args.push(parseOr()); while (accept(',')); expect(')'); }
        return (s) => { const r = f(...args.map((a) => a(s))); return Number.isFinite(r) ? r : 0; };
      }
      if (t.v in CONSTS) { const c = CONSTS[t.v]!; return () => c; }
      vars.add(t.v);
      const name = t.v;
      return (s) => s[name] ?? 0;
    }
    throw new Error(t.t === 'end' ? 'unexpected end of expression' : `unexpected '${t.v}'`);
  };

  const root = parseOr();
  if (peek().t !== 'end') throw new Error(`unexpected '${peek().v}'`);
  return { fn: root, vars: [...vars] };
}

const cache = new Map<string, CompiledExpr>();
export function compileCached(src: string): CompiledExpr {
  let c = cache.get(src);
  if (!c) {
    c = compileExpr(src);
    if (cache.size > 2000) cache.clear();
    cache.set(src, c);
  }
  return c;
}

/** Evaluate a number-or-expression. Bad expressions evaluate to 0 (never throw at render time). */
export function evalScalar(value: number | string | undefined, scope: Scope, fallback = 0): number {
  if (value === undefined) return fallback;
  if (typeof value === 'number') return value;
  try {
    const r = compileCached(value).fn(scope);
    return Number.isFinite(r) ? r : fallback;
  } catch {
    return fallback;
  }
}
