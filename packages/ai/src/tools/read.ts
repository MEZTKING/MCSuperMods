/**
 * Read-only tools (ADR 0041 D4): they report on the project, the kinds, the library and the target
 * and never change anything. The host answers each with JSON text.
 */
import type { ProblemSeverity } from '@msm/plugin-api';
import { z } from 'zod';
import { cursorSchema, kindIdSchema, namespaceSchema, resourceIdSchema } from './common';

/** Problem severities, checked against the plugin API's `ProblemSeverity`. */
const SEVERITIES = ['error', 'warning', 'info'] as const satisfies readonly ProblemSeverity[];

export const projectSummaryInput = z.object({});
export const listKindsInput = z.object({});
export const kindSchemaInput = z.object({
  kind: kindIdSchema,
});
export const listElementsInput = z.object({
  kind: kindIdSchema.optional(),
  namespace: namespaceSchema.optional(),
  filter: z
    .string()
    .max(200)
    .optional()
    .describe('Keeps elements whose id contains this text (case-insensitive).'),
  cursor: cursorSchema.optional(),
});
export const readElementInput = z.object({
  id: resourceIdSchema,
  kind: kindIdSchema.optional().describe('Its kind, when several things share the id.'),
});
export const listProblemsInput = z.object({
  elementId: resourceIdSchema.optional(),
  severity: z
    .enum(SEVERITIES)
    .optional()
    .describe('Only problems of this severity. An "error" blocks export.'),
  cursor: cursorSchema.optional(),
});
/** Most results `search_library` returns per page (and its default). */
export const SEARCH_LIBRARY_MAX = 25;
export const SEARCH_LIBRARY_DEFAULT = 10;
/** Most results `search_library` pages through for one query. */
export const SEARCH_LIBRARY_TOTAL = 100;

export const searchLibraryInput = z.object({
  query: z
    .string()
    .min(1)
    .max(200)
    .describe('The user\'s words, as typed, for example "a blue sword that sets mobs on fire".'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(SEARCH_LIBRARY_MAX)
    .optional()
    .describe(`Most results per page; default ${SEARCH_LIBRARY_DEFAULT}.`),
  cursor: cursorSchema.optional(),
});
export const listTemplatesInput = z.object({
  kind: kindIdSchema.optional(),
  category: z.string().max(100).optional().describe('A template category as listed earlier.'),
  cursor: cursorSchema.optional(),
});
export const templateDataInput = z.object({
  templateId: z.string().min(1).max(200).describe('A template id from list_templates.'),
  id: resourceIdSchema.describe(
    'The id the new element would get; templates fill it into their data, for example in recipe results.',
  ),
});
export const listStartersInput = z.object({});
export const targetFactsInput = z.object({});
export const upgradeReportInput = z.object({
  version: z
    .string()
    .min(1)
    .max(40)
    .optional()
    .describe(
      'A Minecraft version as the user says it ("1.2") or a target id. Omit it for the last move made to the mod\'s own version, else the newer version MCSuperMods would offer.',
    ),
});
export const bedrockCheckInput = z.object({
  id: resourceIdSchema.optional().describe('One thing of the mod; omit it for the whole mod.'),
  kind: kindIdSchema.optional().describe('Its kind, when several things share the id.'),
  cursor: cursorSchema.optional(),
});
/** The parts of the page What this mod does that `whats_in_mod` reads one at a time. */
export const WHATS_IN_MOD_PARTS = [
  'adds',
  'changes_minecraft',
  'other_mods',
  'runs',
  'recipes',
  'drops',
  'worldgen',
  'pictures',
  'sounds',
  'words',
  'kept',
  'credit',
] as const;
export const whatsInModInput = z.object({
  part: z
    .enum(WHATS_IN_MOD_PARTS)
    .optional()
    .describe('One part of the page, listed in full; omit it for every part with its count.'),
  cursor: cursorSchema.optional(),
});
export const performanceCheckInput = z.object({
  function: resourceIdSchema.optional().describe('Omit for the whole mod.'),
  cursor: cursorSchema.optional(),
});
export const findTemplateInput = z.object({
  words: z.string().min(1).max(200).describe('What the user wants.'),
  cursor: cursorSchema.optional(),
});
export const scriptApiTypingsInput = z.object({});
export const pendingChangesInput = z.object({});

export type ProjectSummaryInput = z.infer<typeof projectSummaryInput>;
export type ListKindsInput = z.infer<typeof listKindsInput>;
export type KindSchemaInput = z.infer<typeof kindSchemaInput>;
export type ListElementsInput = z.infer<typeof listElementsInput>;
export type ReadElementInput = z.infer<typeof readElementInput>;
export type ListProblemsInput = z.infer<typeof listProblemsInput>;
export type SearchLibraryInput = z.infer<typeof searchLibraryInput>;
export type ListTemplatesInput = z.infer<typeof listTemplatesInput>;
export type TemplateDataInput = z.infer<typeof templateDataInput>;
export type ListStartersInput = z.infer<typeof listStartersInput>;
export type TargetFactsInput = z.infer<typeof targetFactsInput>;
export type UpgradeReportInput = z.infer<typeof upgradeReportInput>;
export type BedrockCheckInput = z.infer<typeof bedrockCheckInput>;
export type WhatsInModInput = z.infer<typeof whatsInModInput>;
export type PerformanceCheckInput = z.infer<typeof performanceCheckInput>;
export type FindTemplateInput = z.infer<typeof findTemplateInput>;
export type ScriptApiTypingsInput = z.infer<typeof scriptApiTypingsInput>;
export type PendingChangesInput = z.infer<typeof pendingChangesInput>;

export const READ_TOOLS = [
  {
    name: 'project_summary',
    group: 'read',
    input: projectSummaryInput,
    description:
      'Summarises the open project: the Minecraft target and version, the namespaces, the number of elements per kind, whether the project has an "msm:mod" element (the mod metadata every Fabric mod project needs exactly once) and a summary of the changes you have proposed in this run so far. Call it first when you do not know the project yet.',
  },
  {
    name: 'list_kinds',
    group: 'read',
    input: listKindsInput,
    description:
      'Lists every element kind the project can hold, with its id, label, category and whether it exports to a resource pack, a data pack or the Fabric mod jar. "minecraft:" kinds map one to one to vanilla pack files; "msm:" kinds (msm:block, msm:item, msm:entity, msm:script and the model and animation kinds) are higher-level, are exported in a Fabric mod jar and need the "msm:mod" element. An "msm:block" has a "type" (block, pillar, horizontal, directional, slab, stairs, wall, fence, fence_gate, door, trapdoor, button, pressure_plate, pane, crop, sapling or leaves) that picks its vanilla behaviour and its own fields. An "msm:entity" has a "base" (mob, animal or monster), a movement "mode" (walk, fly, swim or amphibious) and optional components for ranged attacks, taming, breeding, riding, texture variants and a boss bar.',
  },
  {
    name: 'kind_schema',
    group: 'read',
    input: kindSchemaInput,
    description:
      "Returns a compact text rendering of a kind's data schema (fields, types, enums, optional markers), bounded in depth and length. Read it, or a template's data, before you write data for a kind you have not used in this conversation; never invent fields.",
  },
  {
    name: 'list_elements',
    group: 'read',
    input: listElementsInput,
    description:
      'Lists the elements of the project as { id, kind, problems } entries, optionally filtered by kind, namespace or id text. Returns { items, nextCursor? } with at most 200 items per page; pass nextCursor to get the next page.',
  },
  {
    name: 'read_element',
    group: 'read',
    input: readElementInput,
    description:
      "Returns one element's kind, data and current problems. Data larger than 64 kB is truncated and the result says so. Includes your pending proposals: an element you proposed reads as it would be after Apply and is marked with pending and the operation (see pending_changes for the whole list). Things of different kinds may share an id, as in Minecraft (a block's block state and item definition): give kind then; without it the answer lists the kinds that hold the id and reads none.",
  },
  {
    name: 'list_problems',
    group: 'read',
    input: listProblemsInput,
    description:
      'Lists the current problems of the project (severity, code, message, element id, JSON path), optionally for one element or one severity. Returns { items, nextCursor? }. Errors block export; warnings and infos do not. To check your proposals, use run_checks instead.',
  },
  {
    name: 'search_library',
    group: 'read',
    input: searchLibraryInput,
    description:
      'Searches what MSM can make, with the search of the app: the flows and starters (with their parameters, defaults and the values understood from the words), templates, examples, kinds, Rules parts and vanilla ids (ids only). Typos and other words for a thing are fine. Returns { items, nextCursor? }, best first; each item has its source and the id to use with add_starter, template_data or kind_schema. Call it before list_starters or list_templates.',
  },
  {
    name: 'list_templates',
    group: 'read',
    input: listTemplatesInput,
    description:
      'Lists the element templates (id, kind, category, title, description), optionally for one kind or category. Templates hold valid starting data for a kind; use template_data to see it. Returns { items, nextCursor? }.',
  },
  {
    name: 'template_data',
    group: 'read',
    input: templateDataInput,
    description:
      'Returns the element data a template would create for the given id, without creating anything. Use it as a valid starting point for create_elements: copy it and change what the user asked for.',
  },
  {
    name: 'list_starters',
    group: 'read',
    input: listStartersInput,
    description:
      'Lists the starters: whole bundles of elements and their pictures (Blockloom draws their pictures) such as Custom ore (an ore block with its item, loot table, recipes and the msm:mod element), Custom sword and Custom mob (an animated entity with model, animations, spawn egg and loot), the block family flows Wood set, Stone set, Crop and Tree, the mob flows Pet, Farm animal, Mount, Flying mob, Water mob and Boss, Storage crate, Machine, Portal and Particle (a particle type of its own with its frames, shown around a block or sent by an item), each with its parameters, their types and defaults. Use add_starter to propose one; it is often the fastest correct way to make a common piece of content.',
  },
  {
    name: 'target_facts',
    group: 'read',
    input: targetFactsInput,
    description:
      "Returns facts of the project's Minecraft target: the version, pack formats, the registries the schemas know and the Fabric versions used for the mod jar.",
  },
  {
    name: 'upgrade_report',
    group: 'read',
    input: upgradeReportInput,
    description:
      'Returns the report of moving the mod to another Minecraft version, in the words the app shows: what changed in Minecraft for this mod, what MCSuperMods changes by itself, what the user needs to change (each with its thing, field path, sentence and hint, and whether it is still open after a move), what players need, what to check in the game and what the report cannot know. A move not made yet is tried on a copy; nothing changes. Only the changes listed there touch the mod as far as MCSuperMods knows: never state another change in Minecraft. You cannot move the mod; the user does, in the move dialog.',
  },
  {
    name: 'bedrock_check',
    group: 'read',
    input: bedrockCheckInput,
    description:
      "Says what Export for Bedrock would make of the mod as it is (your proposals not counted), as the app's card shows it: the Bedrock version, how many things go whole, go with changes, are left out or go with the things that use them, how many pictures, sounds and languages, and each thing with something left out, with its parts and the sentence why; with an id, that one thing. Returns { items, nextCursor? } for the list. Nothing is written: only the user exports, in the dialog. Rules, scripts, key binds, the HUD, screens and vehicles need MCSuperMods' mod and stay on Java; Bedrock has no Fabric mod.",
  },
  {
    name: 'whats_in_mod',
    group: 'read',
    input: whatsInModInput,
    description:
      "Says what the open mod adds and changes, as the page What this mod does shows it, for any mod, made here or brought in (your proposals not counted): its name and one sentence, then each part with its count and first names (the things it adds by kind, what it changes in Minecraft and in other mods, what runs when, recipes and drops, world generation, pictures, sounds and words, files kept as is, credit and licence). With part, that part's lines in full: each with its name, what it is, the things it opens (id and kind), its sentence and who made it; for runs, each function with what starts it, its first sentence and what it runs. Returns { items, nextCursor? } for a part. Names and words only: never a file's bytes, never the original copy of a brought-in file. Use it when the user asks what a mod does or where something of it is.",
  },
  {
    name: 'performance_check',
    group: 'read',
    input: performanceCheckInput,
    description:
      "Will it slow the game?'s levels and findings with lines, for the mod or a function. It never runs the game and never gives milliseconds.",
  },
  {
    name: 'find_template',
    group: 'read',
    input: findTemplateInput,
    description:
      "Templates others shared, from the app's kept catalogue list. Nothing while the catalogue is not open. Never adds one.",
  },
  {
    name: 'script_api_typings',
    group: 'read',
    input: scriptApiTypingsInput,
    description:
      'Returns the TypeScript declarations of the MSM script API that "msm:script" elements are written against. Read them before writing or changing a script.',
  },
  {
    name: 'pending_changes',
    group: 'read',
    input: pendingChangesInput,
    description:
      'Lists the changes you have proposed in this conversation that the user has not applied yet: each item with its id, operation (create, update, delete, rename, asset), element id and kind, and the problems run_checks found for it.',
  },
] as const;
