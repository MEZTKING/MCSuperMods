// Scratch: the field notes' machinery (sizes only).
export interface Left { element: { id: string; kind: string }; part?: string; reason: string; words: string; at?: string; section?: string }
export interface Notes { byPointer: Map<string, Left[]>; bySection: Map<string, Left[]>; head: Left[]; whole?: Left }
const unescape = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~');
export function split(pointer: string): string[] { return pointer === '' ? [] : pointer.slice(1).split('/').map(unescape); }
export function resolves(data: unknown, pointer: string): boolean {
  let at: unknown = data;
  for (const key of split(pointer)) {
    if (at === null || typeof at !== 'object') return false;
    if (!(key in (at as Record<string, unknown>))) return false;
    at = (at as Record<string, unknown>)[key];
  }
  return true;
}
export function notesOf(id: string, kind: string, leftOut: readonly Left[], data: unknown, sectionOf: (p: string) => string | undefined): Notes {
  const out: Notes = { byPointer: new Map(), bySection: new Map(), head: [] };
  for (const one of leftOut) {
    if (one.element.id !== id || one.element.kind !== kind) continue;
    if (one.part === undefined) { out.whole = one; continue; }
    if (one.at === undefined || !resolves(data, one.at)) { out.head.push(one); continue; }
    const list = out.byPointer.get(one.at) ?? []; list.push(one); out.byPointer.set(one.at, list);
    const section = one.section ?? sectionOf(one.at);
    if (section !== undefined) { const s = out.bySection.get(section) ?? []; s.push(one); out.bySection.set(section, s); }
  }
  return out;
}
export function noteFor(notes: Notes, pointer: string): string | undefined {
  for (let p = pointer; ; p = p.slice(0, p.lastIndexOf('/'))) {
    const list = notes.byPointer.get(p);
    if (list !== undefined) return list.map((one) => `Bedrock leaves this out: ${one.words}`).join(' ');
    if (p === '') return undefined;
  }
}
