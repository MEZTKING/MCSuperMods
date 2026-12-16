// B1398: writes a data pack whose files are the filled data forms of one forms file.
// usage: node make_pack.mjs <forms.json> <ns> <out dir> [--no-dialogs]
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
const [formsPath, ns, out, flag] = process.argv.slice(2);
const forms = JSON.parse(readFileSync(formsPath, 'utf8'));
const fill = (name, values) => {
  const f = (v) => {
    if (typeof v === 'string') { const k = /^<([a-z0-9_]+)>$/.exec(v)?.[1]; if (!k) return v; if (!(k in values)) throw new Error(`${name} needs ${k}`); return values[k]; }
    if (Array.isArray(v)) return v.map(f);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, f(b)]));
    return v;
  };
  return f(forms[name]);
};
rmSync(out, { recursive: true, force: true });
const put = (path, value) => { const p = join(out, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof value === 'string' ? value : JSON.stringify(value, null, 2)); };
put('pack.mcmeta', { pack: { description: `B1398 ${ns}`, min_format: [94, 1], max_format: [94, 1] } });
const adv = (name, criterion, parent) => {
  put(`data/${ns}/advancement/${name}.json`, { ...(parent ? { parent } : {}), criteria: { c: criterion }, rewards: { function: `${ns}:fired/${name.replace('/', '_')}` } });
  put(`data/${ns}/function/fired/${name.replace('/', '_')}.mcfunction`, `say B1398 FIRED ${ns}:${name}\nadvancement revoke @s only ${ns}:${name}\n`);
};
const isType = (t) => fill('entity_is_type', { entity_type: t });
adv('kill_zombie', fill('player_killed_entity', { entity_condition: isType('minecraft:zombie') }));
adv('kill_player', fill('player_killed_entity', { entity_condition: isType('minecraft:player') }));
adv('eat_heart', fill('consume_item_with_data', { item: 'minecraft:milk_bucket', custom_data: '{msm_heart:1b}' }));
put(`data/${ns}/advancement/story/root.json`, { criteria: { c: { trigger: 'minecraft:impossible' } } });
const guard = fill('player_has_advancement', { advancements: { [`${ns}:story/root`]: true } });
put(`data/${ns}/predicate/guard.json`, guard);
adv('story/talk', fill('player_interacted_with_tagged', { player_condition: guard, entity_nbt: '{Tags:["msm.anna"]}' }), `${ns}:story/root`);
adv('story/tower', fill('player_in_box', { advancements: { [`${ns}:story/root`]: true }, x: { min: 20, max: 23 }, y: { min: -61, max: -55 }, z: { min: 20, max: 23 } }), `${ns}:story/root`);
adv('found', fill('player_hurt_by_team', { team: `${ns}.seek` }));
adv('shot', fill('player_killed_by_projectile', { entity_condition: isType('minecraft:zombie'), expected: true }));
adv('knifed', fill('player_killed_by_projectile', { entity_condition: isType('minecraft:zombie'), expected: false }));
put(`data/${ns}/loot_table/head.json`, { type: 'minecraft:command', pools: [{ rolls: 1, entries: [forms.player_head_of_this] }] });
if (flag !== '--no-dialogs') {
  put(`data/${ns}/dialog/menu.json`, { type: 'minecraft:multi_action', title: { text: 'Choose a game' }, actions: ['Spleef', 'Parkour'].map((n, i) => fill('dialog_command_button', { label: { text: n }, command: `trigger ${ns}.pick set ${i + 1}` })) });
  put(`data/${ns}/dialog/vote.json`, { type: 'minecraft:multi_action', title: { text: 'Vote' }, inputs: [fill('dialog_choice_input', { key: 'choice', label: { text: 'Game' }, options: ['Spleef', 'Parkour'].map((n, i) => fill('dialog_choice_option', { id: String(i + 1), display: { text: n } })) })], actions: [fill('dialog_template_button', { label: { text: 'Vote' }, template: `trigger ${ns}.pick set $(choice)` })] });
}
console.log('written', out);
