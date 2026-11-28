/**
 * Incrementally extracts the scene "head" (everything before "nodes") and each complete node object
 * from a streaming JSON text, so the browser can render objects as the model writes them.
 * Pure string scanning (string/escape aware); never evaluates anything.
 */
export class NodeStreamParser {
  private text = '';
  private headSent = false;
  private cursor = -1; // scan position inside the nodes array, -1 = not started
  private depth = 0;
  private inStr = false;
  private esc = false;
  private objStart = -1;
  private done = false;

  push(delta: string): { head?: unknown; nodes: string[] } {
    this.text += delta;
    const out: { head?: unknown; nodes: string[] } = { nodes: [] };
    if (this.cursor < 0) {
      const m = /"nodes"\s*:\s*\[/.exec(this.text);
      if (!m) return out;
      this.cursor = m.index + m[0].length;
      if (!this.headSent) {
        this.headSent = true;
        const headText = this.text.slice(0, m.index).replace(/,\s*$/, '') + '}';
        try { out.head = JSON.parse(headText); } catch { out.head = {}; }
      }
    }
    while (this.cursor < this.text.length && !this.done) {
      const ch = this.text[this.cursor]!;
      if (this.objStart < 0) {
        if (ch === '{') { this.objStart = this.cursor; this.depth = 1; this.inStr = false; this.esc = false; }
        else if (ch === ']') this.done = true;
      } else if (this.inStr) {
        if (this.esc) this.esc = false; else if (ch === '\\') this.esc = true; else if (ch === '"') this.inStr = false;
      } else if (ch === '"') this.inStr = true;
      else if (ch === '{' || ch === '[') this.depth++;
      else if (ch === '}' || ch === ']') {
        this.depth--;
        if (this.depth === 0) { out.nodes.push(this.text.slice(this.objStart, this.cursor + 1)); this.objStart = -1; }
      }
      this.cursor++;
    }
    return out;
  }
  get full(): string { return this.text; }
}
