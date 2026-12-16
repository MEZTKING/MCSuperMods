// B1426 scratch: each left-out part the library names, with the place it could point at.
const d = require(process.argv[2]);
const all = [...d['mc-26.3'].leftOutParts, ...d['mc-26.4'].leftOutParts];
const LOWERING = new Set(['msm:block','msm:item','msm:entity','minecraft:recipe','minecraft:loot_table','minecraft:function','minecraft:tag/function','msm:geo_model','msm:animation','minecraft:lang','minecraft:sounds','minecraft:blockstate','minecraft:model','minecraft:item_definition','minecraft:structure_template','msm:building']);
function place(x) {
  const p = x.part, k = x.kind;
  if (p === null) return LOWERING.has(k) ? ['whole', ''] : ['no-lowering', ''];
  if (p === 'its name on Bedrock') return ['name', '(the id; section "name")'];
  if (/^line \d+$/.test(p)) return ['ref', `/lines/${Number(p.slice(5)) - 1}`];
  if (/^pool \d+$/.test(p)) return ['loop', `/pools/${Number(p.slice(5)) - 1}`];
  if (k === 'minecraft:lang') return ['literal', '/<key>'];
  if (k === 'minecraft:structure_template') return ['binary', '(inside the template; the field naming its file)'];
  if (k === 'minecraft:recipe') return ['literal', p.includes('cooking') ? '/cookingtime' : '/ingredient'];
  if (k === 'msm:block') {
    if (/tint|stretched|turned/.test(p)) return ['other-element', '/model (the block model element)'];
    const m = { 'its ageing': '/components/msm:weathering', 'scraping it back a stage with an axe': '/components/msm:weathering', 'waxing it with honeycomb': '/components/msm:waxable', 'its double slab': '/type', 'its sounds': '/sound_type', 'its own sounds': '/block_sounds', 'its tool': '/components/msm:breakable/tool', 'its creative tab': '/item/creative_tab', 'its item': '/item', 'its outline': '/shape', 'its particles': '/components/msm:ambient_particles', 'its redstone': '/components/msm:redstone', 'what it does when used': '/components/msm:on_interact', 'what it does when stepped on': '/components/msm:on_step', 'stripping it with an axe': '/components/msm:strippable', 'its drops': '/loot_table', 'its stack size': '/item/max_stack_size', 'its rarity': '/item/rarity', "its item's settings": '/item/components', "its item's name": '/item/id' };
    return m[p] ? ['literal', m[p]] : ['literal?', '?'];
  }
  if (k === 'msm:item') return ['literal', '/components/<the component the table names>'];
  if (k === 'msm:entity') {
    if (p.startsWith('its settings')) return ['split', '/components/msm:movement/<field> (one part names several fields)'];
    if (p.startsWith('the goal')) return ['loop', '/components/msm:ai_goals/goals/<index>'];
    if (p.startsWith('spawning in')) return ['loop', '/spawn/biomes/<index>'];
    if (p.startsWith('its spawn rule') || p.startsWith('spawning')) return ['literal', '/spawn'];
    if (/ animation$/.test(p)) return ['literal', '/components/msm:animated_model/<role>'];
    if (/ sound /.test(p)) return ['literal', '/sounds/<event>'];
    if (p.startsWith('moving by')) return ['literal', '/components/msm:movement/mode'];
    if (p === 'its events') return ['literal', '/events'];
    return ['literal', '/components/msm:<component>'];
  }
  return ['literal?', '?'];
}
const classes = {}; const rows = new Map();
for (const x of all) {
  const [c, at] = place(x);
  classes[c] = (classes[c] ?? 0) + 1;
  const norm = x.part === null ? '(whole)' : x.part.replace(/"[^"]*"/g, '"…"').replace(/#?[a-z_0-9]+:[a-z_0-9\/.]+/g, '<id>').replace(/line \d+/, 'line N').replace(/pool \d+/, 'pool N').replace(/its settings .*/, 'its settings …').replace(/the line .*/, 'the line …');
  const key = `${x.kind} | ${norm}`;
  const r = rows.get(key) ?? { kind: x.kind, part: norm, reasons: new Set(), count: 0, class: c, at };
  r.count++; r.reasons.add(x.reason); rows.set(key, r);
}
const lowered = all.filter((x) => LOWERING.has(x.kind) && x.part !== null).length;
console.log(JSON.stringify({ total: all.length, partsOfLoweringKinds: lowered, classes }, null, 1));
require('fs').writeFileSync(process.argv[3], JSON.stringify({ note: 'Every left-out part the library names on mc-26.3 and mc-26.4 together (counts are occurrences over both targets), grouped by kind and part with ids and numbers folded, and the place in the element data it could point at (B1426, BPQ1).', classes, rows: [...rows.values()].filter((r) => r.class !== 'no-lowering').map((r) => ({ ...r, reasons: [...r.reasons].sort() })) }, null, 1) + '\n');
