export function lowerBedrock(element: { id: string; kind: string; data: any }, _context: unknown) {
  const d = element.data ?? {};
  if (element.kind === 'msm:bedrock_file') {
    const path = String(d.path ?? '');
    const bad = !/^[a-z0-9_\-./]+$/i.test(path) || path.includes('..') || path.startsWith('/') || /^(manifest\.json|pack_icon\.png|texts\/)/.test(path) || path.startsWith('scripts/');
    if (bad) return { files: [], entries: [], leftOut: [{ element: { id: element.id, kind: element.kind }, reason: 'not-checked', words: 'Its path is not one a pack takes.' }] };
    return { files: [{ pack: d.pack === 'resources' ? 'resources' : 'behaviour', path, contents: { text: String(d.text ?? '') } }], entries: [], leftOut: [] };
  }
  return { files: [], entries: [{ kind: 'extras', for: d.for, file: d.file, merge: d.merge }], leftOut: [] };
}
