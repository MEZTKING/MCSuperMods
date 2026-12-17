const { measure, summarise } = await import('/tmp/claude-0/s/250447040010/scratchpad/wt-b1471/tools/check-size/index.ts');
const m = measure('/tmp/claude-0/s/250447040010/scratchpad/wt-b1471');
const sum = (f) => f.reduce((s, x) => s + x.bytes, 0);
console.log(JSON.stringify({ firstPaint: sum(m.firstPaintFiles), renderer: sum(m.rendererFiles), firstPaintFiles: m.firstPaintFiles.length, asar: m.asarBytes }));
