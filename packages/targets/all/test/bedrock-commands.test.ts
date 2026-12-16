/**
 * The command table's form rows (ADR 0155 D13 and A10, B1309): each Java path walked down the
 * target's vendored command tree (literals, argument names, optional parts only after an
 * executable node, `...` only where the node redirects to `execute`), each rewrite on an argument
 * of the parser it reads, and each Bedrock form on a root Bedrock documents.
 */
import { readFile } from 'node:fs/promises';
import type { BedrockAddonFacts, BedrockCommandRow } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, targetById } from '../src/index';

interface TreeNode {
  type: 'root' | 'literal' | 'argument';
  children?: Record<string, TreeNode>;
  executable?: boolean;
  redirect?: string[];
  parser?: string;
  properties?: Record<string, unknown>;
}

/** The Java parsers (and registries of `minecraft:resource`) each rewrite reads. */
const PARSERS: Readonly<Record<string, readonly string[]>> = {
  anchor: ['minecraft:entity_anchor'],
  block: ['minecraft:block_state'],
  block_predicate: ['minecraft:block_predicate'],
  bool: ['brigadier:bool'],
  command: [],
  // `damage` takes Java's float amount; Bedrock reads only whole numbers, so only those pass.
  count: ['brigadier:float', 'brigadier:integer'],
  criterion: ['minecraft:objective_criteria'],
  dimension: ['minecraft:dimension'],
  display_slot: ['minecraft:scoreboard_slot'],
  duration: ['minecraft:time'],
  effect: [
    'minecraft:resource minecraft:mob_effect',
    'minecraft:resource_or_tag minecraft:mob_effect',
  ],
  enchantment: ['minecraft:resource minecraft:enchantment'],
  entity_type: ['minecraft:resource minecraft:entity_type'],
  float: ['brigadier:float', 'brigadier:double'],
  function: ['minecraft:function', 'minecraft:resource_location'],
  game_mode: ['minecraft:gamemode'],
  holder: ['minecraft:score_holder'],
  int: ['brigadier:integer'],
  item: ['minecraft:item_stack'],
  item_predicate: ['minecraft:item_predicate'],
  message: ['minecraft:message'],
  no: ['brigadier:bool'],
  objective: ['minecraft:objective', 'brigadier:string'],
  operation: ['minecraft:operation'],
  plain_text: ['minecraft:component'],
  pos: ['minecraft:block_pos', 'minecraft:vec3'],
  range: ['minecraft:int_range'],
  rotation: ['minecraft:rotation'],
  sound: ['minecraft:resource_location'],
  swizzle: ['minecraft:swizzle'],
  targets: ['minecraft:entity'],
  text: ['minecraft:component'],
  ticks: ['minecraft:time'],
  time_marker: ['minecraft:resource_location'],
  vec2: ['minecraft:vec2'],
  volume: ['brigadier:float'],
  word: ['brigadier:string'],
};

/** The parser an argument node reads, with the registry of a `minecraft:resource`. */
function parserOf(node: TreeNode): string {
  const registry = node.properties?.registry;
  return typeof registry === 'string' ? `${node.parser} ${registry}` : `${node.parser}`;
}

/** Every Java path of a row: a choice of literals gives one path a literal. */
function pathsOf(java: string): string[][] {
  let paths: string[][] = [[]];
  for (const word of java.split(' ')) {
    const optional = /^\[([^<].*)\]$/.exec(word);
    const choices =
      /^\[?<\w+>\]?$/.test(word) || !(optional || word.includes('|'))
        ? [word]
        : (optional ? (optional[1] as string) : word)
            .split('|')
            .map((c) => (optional ? `[${c}]` : c));
    paths = paths.flatMap((path) => choices.map((choice) => [...path, choice]));
  }
  return paths;
}

/** Walks one path down the tree; the problem, or the rewrites' parsers in order. */
function walk(tree: TreeNode, path: readonly string[]): string | string[] {
  const parsers: string[] = [];
  const lookup = (redirect: string[]): TreeNode | undefined =>
    redirect.reduce<TreeNode | undefined>((node, name) => node?.children?.[name], tree);
  const childrenOf = (node: TreeNode): Record<string, TreeNode> => {
    if (node.children !== undefined && Object.keys(node.children).length > 0) return node.children;
    return (node.redirect ? lookup(node.redirect)?.children : undefined) ?? {};
  };
  let node = tree;
  for (const word of path) {
    if (word === '...') {
      if (node.redirect?.join() !== 'execute') return `${word}: no redirect to execute`;
      return parsers;
    }
    if (word === '<command>' && path[path.length - 2] === 'run') return parsers;
    const optional = word.startsWith('[');
    if (optional && !node.executable) return `${word}: the node before is not executable`;
    const name = word.replace(/^\[|\]$/g, '');
    const argument = /^<(\w+)>$/.exec(name);
    const child = childrenOf(node)[argument ? (argument[1] as string) : name];
    if (child === undefined) return `${word}: no such node`;
    if (child.type !== (argument ? 'argument' : 'literal')) return `${word}: not ${child.type}`;
    if (argument) parsers.push(parserOf(child));
    node = child;
  }
  return node.executable ? parsers : `${path.join(' ')}: not executable`;
}

/** The form rows: a Bedrock form and more than a root. */
function formsOf(facts: BedrockAddonFacts): BedrockCommandRow[] {
  return facts.commands.rows.filter((row) => row.bedrock !== null && row.java.includes(' '));
}

async function treeOf(id: string): Promise<TreeNode> {
  const bundle = targetById(id);
  if (bundle === undefined) throw new Error(`no target ${id}`);
  return (await readVendoredJson(bundle, 'mcmetaCommands', (url) => readFile(url))) as TreeNode;
}

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const targets = builtInTargets
  .filter((bundle) => bundle.target.support !== 'older')
  .map((bundle) => bundle.target);

describe("the command table's form rows (ADR 0155 D13, B1309)", () => {
  it.each(targets.map((target) => target.id))(
    'walks every form row down the vendored command tree of %s',
    async (id) => {
      const target = targets.find((one) => one.id === id);
      const facts = (await target?.loadBedrockAddonFacts?.()) as BedrockAddonFacts;
      const tree = await treeOf(id);
      const forms = formsOf(facts);
      expect(forms.length).toBeGreaterThan(60);
      for (const row of forms) {
        for (const path of pathsOf(row.java)) {
          const walked = walk(tree, path);
          expect(walked, `${row.java} (${path.join(' ')})`).toBeInstanceOf(Array);
          const parsers = walked as string[];
          const rewrites = row.rewrites.filter((name) => name !== 'command');
          expect(parsers.length, row.java).toBe(rewrites.length);
          for (const [index, name] of rewrites.entries()) {
            expect(PARSERS[name], `${row.java}: ${name}`).toContain(parsers[index]);
          }
        }
      }
    },
  );

  it('writes each form on a Bedrock root, with a rewrite for each argument', async () => {
    for (const target of targets) {
      const facts = (await target.loadBedrockAddonFacts?.()) as BedrockAddonFacts;
      for (const row of formsOf(facts)) {
        const words = row.java.split(' ');
        const slots = words.filter(
          (word) => /^\[?<\w+>\]?$/.test(word) || /^\[[^<].*\]$/.test(word) || word.includes('|'),
        );
        const arguments_ = words.filter((word) => /^\[?<\w+>\]?$/.test(word));
        expect(row.rewrites.length, row.java).toBe(arguments_.length);
        for (const name of row.rewrites) expect(Object.keys(PARSERS), row.java).toContain(name);
        const bedrock = row.bedrock as string;
        expect(facts.commands.roots, row.java).toContain(bedrock.split(' ')[0]);
        const used = [...bedrock.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
        for (const slot of used) expect(slot, row.java).toBeLessThanOrEqual(slots.length);
        expect(words.includes('...'), row.java).toBe(bedrock.endsWith(' ...'));
      }
    }
  });
});
