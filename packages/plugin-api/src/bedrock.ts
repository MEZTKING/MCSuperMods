/**
 * Export to Bedrock (ADR 0155 D4 and D5 as amended by A1 to A12): what a kind's Bedrock lowering
 * gives, the references a host resolves, the reasons a part is left out, and the add-on facts a
 * Java target gives for its paired Bedrock version. Since 1.52.0, every member `@experimental`.
 *
 * Bedrock is not a target: a project stays a Java project and the export translates the part of
 * it the two editions share. Every Bedrock name, format version and rule comes from the target's
 * {@link BedrockAddonFacts} (through {@link Target.loadBedrockAddonFacts}), never from a literal in
 * a plugin.
 *
 * @packageDocumentation
 */

import type { Json } from './json';
import type { Element } from './model';
import type { TargetFacts } from './target';

/**
 * Which of the add-on's two packs a file belongs to: the behaviour pack (blocks, items,
 * entities, recipes, loot tables, functions, structures) or the resource pack (pictures, sounds,
 * words, models, client entities). Since 1.52.0.
 *
 * @experimental
 */
export type BedrockPack = 'behaviour' | 'resources';

/**
 * The kinds of a {@link BedrockRef}, each resolved by the host from the target's measured tables
 * and add-on facts (ADR 0155 D4):
 *
 * - `item`: a vanilla Java item id, through the measured item tables (a Bedrock item is a name
 *   and a data value, A4).
 * - `block_state`: a vanilla Java block state (`name[key=value,...]` as {@link BuildingFacts}
 *   writes it, or a bare name), through the measured block tables.
 * - `biome`: a vanilla Java biome id, through {@link BedrockNameFacts.biomes}.
 * - `item_tag`: a Java item tag (`#namespace:path`), to a Bedrock item tag of the same members.
 * - `picture`: a Java texture id or a project picture's path, to a Bedrock picture's short name.
 * - `sound`: a Java sound event id, to a Bedrock sound event.
 * - `function_lines`: the lines of a Java function, through the command translator (D13).
 * - `entity`, `effect`, `enchantment`: a vanilla Java id, through {@link BedrockNameFacts}.
 *
 * Since 1.52.0.
 *
 * @experimental
 */
export type BedrockRefKind =
  | 'item'
  | 'block_state'
  | 'biome'
  | 'item_tag'
  | 'picture'
  | 'sound'
  | 'function_lines'
  | 'entity'
  | 'effect'
  | 'enchantment';

/**
 * What a reference resolves to, where a kind can answer in more than one form:
 *
 * - `name` (the default): the Bedrock name as a string. For an `item`, an item whose data value
 *   is not 0 has no answer in this form (a field that takes only a name, A4).
 * - `name_with_data`: the Bedrock name, where the lowering writes the data value beside it by a
 *   second reference of form `data`.
 * - `data`: the data value of an `item` (a number), or the states of a `block_state` (an object).
 * - `key`: the item's key (`name`, or `name:data` when the data value is not 0) or the block
 *   state's key (`name[key=value,...]`), for command lines.
 *
 * Since 1.52.0.
 *
 * @experimental
 */
export type BedrockRefForm = 'name' | 'name_with_data' | 'data' | 'key';

/**
 * A reference a Bedrock lowering writes in place of a vanilla name, which only the host
 * resolves (ADR 0155 D4): `{ "$msm": { "ref": "item", "java": "minecraft:cobweb" } }`. A lowering
 * never reads the measured tables; it writes the Java side and the host puts the Bedrock answer
 * in the reference's place. A reference with no answer removes the part that holds it, which the
 * host names with the reason `missing-name` ("Bedrock has no item called ...").
 *
 * `java` is what the kind takes: a Java id or state as a string for most kinds, the lines of a
 * function as `{ "path": "...", "lines": [...] }` for `function_lines`. `as` picks the form
 * ({@link BedrockRefForm}). Build one with {@link bedrockRef}; tell one with {@link isBedrockRef}.
 * Since 1.52.0.
 *
 * @experimental
 */
export type BedrockRef = {
  $msm: {
    ref: BedrockRefKind;
    java: Json;
    as?: BedrockRefForm;
    /**
     * Where in the element's data the name came from, an RFC 6901 JSON pointer (`/drops/0/item`).
     * When the reference has no answer, the host copies it into the {@link BedrockLeftOut.at} of
     * the part it leaves out, so a Studio can mark the field (ADR 0160 D6). Since 1.56.0.
     *
     * @experimental
     */
    at?: string;
  };
};

/**
 * A reference to a vanilla name, for the host to resolve. Since 1.52.0; `at` since 1.56.0.
 *
 * @example
 * ```ts
 * const web = bedrockRef('item', 'minecraft:cobweb'); // resolves to "minecraft:web"
 * const drop = bedrockRef('item', 'minecraft:cobweb', undefined, '/drops/0/item');
 * ```
 *
 * @param ref - The kind of the name.
 * @param java - The Java side: an id, a state, or a function's lines.
 * @param as - The form of the answer; `name` when omitted.
 * @param at - Where in the element's data the name came from (a JSON pointer), copied into the
 *   part left out when the reference has no answer; omitted when the part has no one place.
 * @returns The reference, a plain JSON value.
 * @experimental
 */
export function bedrockRef(
  ref: BedrockRefKind,
  java: Json,
  as?: BedrockRefForm,
  at?: string,
): BedrockRef {
  const body: BedrockRef['$msm'] = { ref, java };
  if (as !== undefined) body.as = as;
  if (at !== undefined) body.at = at;
  return { $msm: body };
}

/**
 * Whether a JSON value is a {@link BedrockRef}. Since 1.52.0.
 *
 * @param value - Any JSON value.
 * @returns True for an object whose only key is `$msm` holding a `ref` string.
 * @experimental
 */
export function isBedrockRef(value: unknown): value is BedrockRef {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  const body = (value as { $msm?: unknown }).$msm;
  return (
    keys.length === 1 &&
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { ref?: unknown }).ref === 'string'
  );
}

/**
 * A `.mcstructure` file for the host to write (ADR 0155 D8): the Java side of a structure, whose
 * blocks the host turns into Bedrock states through the measured block tables and writes with
 * its structure writer. Entities of a template never come along (D6). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockStructureJob {
  /** The size in blocks: x, y and z. */
  size: readonly [number, number, number];
  /**
   * The palette: Java block states as {@link BuildingFacts} writes them (`name[key=value,...]`,
   * or the bare name), vanilla or the project's own.
   */
  palette: readonly string[];
  /**
   * One palette index per position, in the order `(x * sizeY + y) * sizeZ + z`; -1 where the
   * structure holds nothing (a structure void).
   */
  blocks: Int32Array;
  /**
   * The block entities by position index (as a decimal string): the Java block entity's data as
   * JSON. The host carries the ones ADR 0146 carries and names the rest.
   */
  blockEntities?: Readonly<Record<string, Json>>;
}

/**
 * What a {@link BedrockFile} holds: a JSON document (which may hold {@link BedrockRef}s), text,
 * bytes, text a reference makes (a function's lines), or a structure for the host to write.
 * Since 1.52.0.
 *
 * @experimental
 */
export type BedrockFileContents =
  | { json: Json }
  | { text: string }
  | { bytes: Uint8Array }
  | { lines: BedrockRef }
  | { structure: BedrockStructureJob };

/**
 * One file of the add-on. `path` is POSIX, relative to the pack's root, and built from the
 * add-on facts' {@link BedrockPathFacts}. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockFile {
  /** The pack the file goes in. */
  pack: BedrockPack;
  /** The path inside the pack, for example `blocks/ruby_mod/ruby_block.json`. */
  path: string;
  /** What the file holds. */
  contents: BedrockFileContents;
}

/**
 * A line of one of the add-on's shared files, which the host gathers from every element and
 * writes once (ADR 0155 D4): a picture in `terrain_texture.json` or `item_texture.json`, a
 * flipbook, a sound definition, a block's sound group in `blocks.json`, an entity's sound event
 * in `sounds.json`, or a language line in a pack's `texts/`. The host copies a project picture
 * or sound file an entry names into the pack. Since 1.52.0.
 *
 * @experimental
 */
export type BedrockSharedEntry =
  | {
      kind: 'picture';
      /** The texture list it goes in. */
      list: 'terrain' | 'item';
      /** The short name, as {@link BedrockLowerContext.pictureOf} gives it. */
      name: string;
      /** The project picture's path, `assets/<ns>/textures/<path>.png`. */
      java: string;
    }
  | {
      kind: 'flipbook';
      /** The short name of the picture that moves. */
      name: string;
      /** The project picture's path; its `.mcmeta` beside it holds Java's animation. */
      java: string;
    }
  | {
      kind: 'sound';
      /** The Bedrock sound event, as `sound_definitions.json` names it. */
      event: string;
      /** The event's definition (`category`, `sounds` and the rest), files named by project path. */
      definition: Json;
    }
  | {
      kind: 'block_sound';
      /** The block's Bedrock identifier. */
      block: string;
      /** The block's sound group. */
      sound: string;
    }
  | {
      kind: 'entity_sound';
      /** The entity's Bedrock identifier. */
      entity: string;
      /** The entity's sound hook (`ambient`, `hurt`, `death` and the like). */
      event: string;
      /** The Bedrock sound event it plays. */
      sound: string;
    }
  | {
      kind: 'language';
      /** The pack whose `texts/` holds the line. */
      pack: BedrockPack;
      /** The Bedrock language code, one of {@link BedrockLanguageFacts.codes}. */
      code: string;
      /** The key. */
      key: string;
      /** The words. */
      text: string;
    };

/**
 * Why something is left out of the add-on, or changed on the way (ADR 0155 D10): a closed list,
 * each code with one plain sentence in the host's words beside the lowering's own.
 *
 * - `not-yet`: the export of this kind is not written yet.
 * - `java-only`: the kind is Java-only here (D6, last paragraph).
 * - `needs-code`: a block or item type Bedrock makes only with code (EL2, EL3).
 * - `no-runtime`: MSM's runtime events, rules, scripts, key binds, HUD, screens or vehicles (EL1).
 * - `no-component`: a behaviour or value with no Bedrock component.
 * - `no-twin`: a loot function or condition, a goal or a function tag with no Bedrock twin.
 * - `no-command`: a function line with no Bedrock form; the function is left out whole (EL7).
 * - `macro`: a macro line (`$`).
 * - `missing-name`: a reference with no answer: Bedrock has no such block, item, biome, tag,
 *   picture or sound.
 * - `not-in-paired-version`: a name Bedrock has only in a newer version than the paired one (A2).
 * - `not-checked`: a Bedrock name MSM has not checked yet (EL16).
 * - `minecraft-content`: a change to Minecraft's own content, or a reserved namespace (D10, EL10).
 * - `minecraft-body`: a mob drawn with Minecraft's own body (EL5).
 * - `identifier-clash`: two elements reach one Bedrock identifier, or one is Bedrock's own.
 * - `identifier-changed`: characters Bedrock does not take were replaced (A8).
 * - `out-of-range`: a value outside a component's range was clamped.
 * - `too-large`: a model or structure outside Bedrock's limits.
 * - `block-state`: a Java block property Bedrock is not given (D11).
 * - `data-value`: an item whose data value a field cannot hold (A4).
 * - `language`: a language Bedrock does not have.
 * - `formatting`: text formatting beyond what Bedrock shows.
 * - `structure-entity`: an entity inside a structure (D6).
 * - `unused`: a picture or sound no exported element uses.
 *
 * Since 1.52.0.
 *
 * @experimental
 */
export type BedrockLeftOutReason =
  | 'not-yet'
  | 'java-only'
  | 'needs-code'
  | 'no-runtime'
  | 'no-component'
  | 'no-twin'
  | 'no-command'
  | 'macro'
  | 'missing-name'
  | 'not-in-paired-version'
  | 'not-checked'
  | 'minecraft-content'
  | 'minecraft-body'
  | 'identifier-clash'
  | 'identifier-changed'
  | 'out-of-range'
  | 'too-large'
  | 'block-state'
  | 'data-value'
  | 'language'
  | 'formatting'
  | 'structure-entity'
  | 'unused';

/**
 * Something left out of the add-on, or changed on the way, said in words (ADR 0155 D10: nothing
 * is dropped, renamed or changed silently). Without `part` the whole element is left out; with
 * one, only that part is, and the element goes with changes. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockLeftOut {
  /** The element, by id and kind (ADR 0156: ids are unique within an id space only). */
  element: { id: string; kind: string };
  /** The part left out or changed, in words (`its ageing`, `the pool "rare"`); absent for all. */
  part?: string;
  /** The reason, from the closed list. */
  reason: BedrockLeftOutReason;
  /** One plain sentence, British English, no ids beyond the element's own name. */
  words: string;
  /**
   * Where in the element's data the part left out or changed is, an RFC 6901 JSON pointer that
   * resolves in `element.data` (`/components/msm:weathering`, `/pools/0`), so a Studio can say
   * so at the field (ADR 0160 D3 and D6). Absent with `section` for a part that has no one
   * field, and absent with neither for a part said at the Studio's head. A part from a
   * {@link BedrockRef} with no answer takes the reference's own `at`. Since 1.56.0.
   *
   * @experimental
   */
  at?: string;
  /**
   * The Studio section the part belongs to, for a part with no one field: a section id of the
   * kind's Studio, or the well-known `'name'` for a part that is the element's name (its
   * identifier changed or refused by Bedrock's rule), shown at the Name field. A part with
   * neither `at` nor `section` is said at the Studio's head. Since 1.56.0.
   *
   * @experimental
   */
  section?: string;
}

/**
 * What a kind's {@link ElementKind.lowerBedrock} gives for one element. A lowering with no files,
 * no entries and nothing left out means the element has nothing of its own on Bedrock: what it
 * holds goes with the elements that use it (a block model with its block). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockLowering {
  /** The element's own files. */
  files: readonly BedrockFile[];
  /** Its lines in the add-on's shared files. */
  entries: readonly BedrockSharedEntry[];
  /** What of it is left out or changed, each with its reason. */
  leftOut: readonly BedrockLeftOut[];
}

/**
 * What a Bedrock lowering is given beside its element (ADR 0155 D4). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockLowerContext {
  /** The add-on facts of the target's paired Bedrock version. */
  facts: BedrockAddonFacts;
  /** The facts of the project's Java target. */
  target: TargetFacts;
  /**
   * The element's Bedrock identifier, unique in the project (D10): its namespace and path with
   * the characters Bedrock does not take replaced by the facts' rule.
   */
  bedrockId: string;
  /**
   * The Bedrock short name of a project picture, by its path (`assets/<ns>/textures/<path>.png`)
   * or its Java texture id (`<ns>:block/<path>`); `undefined` when the project has no such
   * picture (Minecraft's own pictures are named through a `picture` {@link BedrockRef}).
   */
  pictureOf(java: string): string | undefined;
  /** Another element of the project by kind and id, such as a block's model; read only. */
  projectElement(kind: string, id: string): Element | undefined;
}

/**
 * The file types the add-on writes with a `format_version` (ADR 0155 D5 and A2). Since 1.52.0.
 *
 * @experimental
 */
export type BedrockFileType =
  | 'block'
  | 'item'
  | 'entity'
  | 'spawn_rules'
  | 'recipe'
  | 'client_entity'
  | 'geometry'
  | 'animation'
  | 'animation_controller'
  | 'render_controller'
  | 'sound_definitions'
  | 'blocks_list'
  | 'item_texture'
  | 'terrain_texture'
  | 'flipbook';

/**
 * The manifests' facts (ADR 0155 D9 and A7). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockManifestFacts {
  /** The manifest's `format_version`. */
  formatVersion: number;
  /** The module `type` of each pack. */
  modules: Readonly<Record<BedrockPack, string>>;
  /** The pack that depends on the other (never both ways). */
  dependent: BedrockPack;
  /** The tool name under `metadata.generated_with`. */
  generatedWith: string;
  /** `metadata.product_type`. */
  productType: string;
}

/**
 * The identifier rules (ADR 0155 D10 and A8). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockIdentifierFacts {
  /** A regular expression's source a namespace and a name each match in full. */
  pattern: string;
  /** The characters a Java id may hold that Bedrock does not take, sorted. */
  replaced: readonly string[];
  /** What each of them becomes. */
  replacement: string;
  /** The namespaces an add-on never writes, sorted. */
  reserved: readonly string[];
  /** The longest identifier, or `null` when no limit is known. */
  maxLength: number | null;
}

/**
 * Every folder and file name the add-on writes, relative to its pack's root; a reader of Bedrock
 * packs reads the same names (ADR 0155 D16). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockPathFacts {
  /** The two packs' shared names. */
  manifest: string;
  icon: string;
  texts: string;
  languagesList: string;
  /** The behaviour pack's folders and files. */
  behaviour: {
    blocks: string;
    items: string;
    entities: string;
    spawnRules: string;
    recipes: string;
    lootTables: string;
    functions: string;
    tickList: string;
    structures: string;
  };
  /** The resource pack's folders and files. */
  resources: {
    blockTextures: string;
    itemTextures: string;
    entityTextures: string;
    terrainTextureList: string;
    itemTextureList: string;
    flipbookList: string;
    blocksList: string;
    sounds: string;
    soundDefinitions: string;
    soundsList: string;
    clientEntities: string;
    blockModels: string;
    entityModels: string;
    animations: string;
    animationControllers: string;
  };
  /** File name endings. */
  extensions: {
    addon: string;
    pack: string;
    lang: string;
    function: string;
    structure: string;
    clientEntity: string;
  };
  /** How the `.mcaddon` holds its packs: `.mcpack` files, or pack folders (A7). */
  addonLayout: 'mcpacks' | 'folders';
}

/**
 * How a Java value becomes a Bedrock component's value: `same` keeps the number, `one_minus` is
 * one minus it (friction from Java's slipperiness, A3); then clamped into `min` to `max`, and a
 * clamped value is named (`out-of-range`).
 * Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockValueRule {
  scale: 'same' | 'one_minus';
  min: number;
  /** The highest value; absent when Bedrock names none. */
  max?: number;
  /** Bedrock's value when the component is not written. */
  default?: number;
}

/**
 * The block facts (ADR 0155 D11, A3 and A9). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockBlockFacts {
  /** The component names the add-on writes, by MSM's name for each. */
  components: {
    destructibleByMining: string;
    destructibleByExplosion: string;
    lightEmission: string;
    lightDampening: string;
    friction: string;
    flammable: string;
    mapColor: string;
    loot: string;
    geometry: string;
    materialInstances: string;
    collisionBox: string;
    selectionBox: string;
    displayName: string;
  };
  /** The field names inside the components that take a Java value. */
  fields: {
    secondsToDestroy: string;
    explosionResistance: string;
    catchChance: string;
    destroyChance: string;
  };
  /** How each Java value becomes its component's value. */
  values: {
    hardness: BedrockValueRule;
    blastResistance: BedrockValueRule;
    friction: BedrockValueRule;
    light: BedrockValueRule;
    catchChance: BedrockValueRule;
    destroyChance: BedrockValueRule;
  };
  /** The built-in geometries: the full block, the cross, and those an add-on never names. */
  geometries: { fullBlock: string; cross: string; reserved: readonly string[] };
  /** The render methods of `material_instances`, sorted. */
  renderMethods: readonly string[];
  /** The traits and the states they give, for facing blocks, slab halves and log axes. */
  traits: {
    placementDirection: string;
    placementPosition: string;
    cardinalDirection: string;
    facingDirection: string;
    verticalHalf: string;
    blockFace: string;
  };
  /** The only query a permutation's condition may use. */
  permutationQuery: string;
  /** The permutation count over which a world warns. */
  permutationWarning: number;
  /** The geometry limits in pixels, and the most material instances. */
  geometry: { maxPixels: number; insideBasePixels: number; maxMaterialInstances: number };
  /** The menu categories, sorted. */
  menuCategories: readonly string[];
  /** Java's creative tab (without its namespace) to a menu category; MSM's own pairing. */
  tabs: Readonly<Record<string, string>>;
  /**
   * Java sound type to Bedrock block sound group, for the groups MSM has checked; a sound type
   * not listed leaves the block with Bedrock's default group, named (EL16).
   */
  soundGroups: Readonly<Record<string, string>>;
}

/**
 * The item facts (ADR 0155 D6 and A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockItemFacts {
  /** The component names the add-on writes, by MSM's name for each. */
  components: {
    icon: string;
    displayName: string;
    maxStackSize: string;
    durability: string;
    damage: string;
    digger: string;
    food: string;
    useModifiers: string;
    useAnimation: string;
    wearable: string;
    enchantable: string;
    fuel: string;
    handEquipped: string;
    glint: string;
    rarity: string;
    blockPlacer: string;
    repairable: string;
    tags: string;
  };
  /** The menu categories, sorted. */
  menuCategories: readonly string[];
  /** Java's creative tab (without its namespace) to a menu category; MSM's own pairing. */
  tabs: Readonly<Record<string, string>>;
  /** Java tool material to the Bedrock item tag of its tier; a material not listed has none. */
  toolTiers: Readonly<Record<string, string>>;
}

/**
 * A Bedrock behaviour for one of MSM's goals: its name and MSM's goal fields to its fields
 * (`priority` included). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockGoalFacts {
  behaviour: string;
  parameters: Readonly<Record<string, string>>;
}

/**
 * The entity facts (ADR 0155 D6 and A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockEntityFacts {
  /** The component names the add-on writes, by MSM's name for each. */
  components: {
    health: string;
    movement: string;
    movementBasic: string;
    navigationWalk: string;
    jumpStatic: string;
    physics: string;
    pushable: string;
    collisionBox: string;
    attack: string;
    loot: string;
    typeFamily: string;
    breedable: string;
    tameable: string;
    rideable: string;
    scale: string;
    nearestAttackableTarget: string;
  };
  /** Each of MSM's goals to a Bedrock behaviour, or `null` when Bedrock has none (EL6). */
  goals: Readonly<Record<string, BedrockGoalFacts | null>>;
  /** The vanilla render controller a client entity names. */
  renderController: string;
  /** The vanilla materials a client entity names, by how the picture is drawn. */
  materials: { opaque: string; cutout: string; translucent: string };
}

/**
 * The spawn rule facts (ADR 0155 A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockSpawnRuleFacts {
  /** The population controls, by MSM's spawn group. */
  populations: Readonly<Record<string, string>>;
  /** The condition component names. */
  conditions: {
    biomeFilter: string;
    brightnessFilter: string;
    spawnsOnSurface: string;
    spawnsUnderground: string;
    weight: string;
    herd: string;
    densityLimit: string;
    heightFilter: string;
    difficultyFilter: string;
  };
  /** The filter test a biome condition uses. */
  biomeTest: string;
}

/**
 * The recipe facts (ADR 0155 D6 and A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockRecipeFacts {
  /** Java recipe type to Bedrock recipe definition and its station tags; absent: no twin. */
  types: Readonly<Record<string, { definition: string; tags: readonly string[] }>>;
  /** The item tags a recipe may name as an ingredient (besides a project item's own), sorted. */
  ingredientTags: readonly string[];
  /** The `unlock` contexts, sorted. */
  unlockContexts: readonly string[];
  /**
   * The Java items whose Bedrock twin one of Minecraft's own Bedrock recipes already cooks, by the
   * furnace station tag of {@link BedrockRecipeFacts.types} (`furnace`, `blast_furnace`, `smoker`,
   * `campfire`, `soul_campfire`), each list sorted. Bedrock keeps one furnace recipe for each
   * input at a station, so a project recipe that cooks one of these there is left out. Measured
   * from a Bedrock Dedicated Server's own recipes, item names only; an item tag Minecraft's recipe
   * takes as its input is not expanded. Absent: not measured, nothing is left out on this
   * account. Since 1.58.0.
   *
   * @experimental
   */
  cookedByMinecraft?: Readonly<Record<string, readonly string[]>>;
}

/**
 * The loot facts (ADR 0155 D6, A3 and A6): Java loot functions and conditions with a Bedrock
 * twin, and those without one. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockLootFacts {
  /** Java function to Bedrock function. */
  functions: Readonly<Record<string, string>>;
  /** Java condition to Bedrock condition. */
  conditions: Readonly<Record<string, string>>;
  /**
   * Java functions and conditions named as having no twin, sorted. Any function or condition in
   * neither map has none: a pool that uses one is left out.
   */
  withoutTwin: readonly string[];
  /** Java conditions dropped with the pool kept, named (A6), sorted. */
  dropped: readonly string[];
}

/**
 * The language facts (ADR 0155 A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockLanguageFacts {
  /** Bedrock's language codes, sorted. */
  codes: readonly string[];
  /** Java locale to Bedrock code; a locale not listed has none. */
  fromJava: Readonly<Record<string, string>>;
  /**
   * The key forms, with `<identifier>` for the Bedrock identifier: a block, an item (written
   * through the item's display name component), an entity, a spawn egg, and the pack's name and
   * description.
   */
  keys: {
    block: string;
    item: string;
    entity: string;
    spawnEgg: string;
    packName: string;
    packDescription: string;
  };
}

/**
 * The sound facts (ADR 0155 A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockSoundFacts {
  /** Bedrock's sound categories, sorted. */
  categories: readonly string[];
  /** Java sound source to Bedrock category; a source not listed goes without one, named. */
  fromJava: Readonly<Record<string, string>>;
  /** The file endings Bedrock plays, sorted. */
  fileForms: readonly string[];
  /** The sections of `sounds.json`. */
  sections: { blocks: string; entities: string };
  /** The most sounds Bedrock plays at once. */
  simultaneous: number;
}

/**
 * The picture facts (ADR 0155 A3). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockTextureFacts {
  /** The texture lists' `texture_name`. */
  atlases: { terrain: string; item: string };
  /** The texture lists' field names. */
  listFields: {
    packName: string;
    atlas: string;
    padding: string;
    mipLevels: string;
    data: string;
  };
  /** A flipbook entry's fields, and the Java animation field each takes. */
  flipbook: { texture: string; tile: string; ticksPerFrame: string };
  /** The size of a full block's picture. */
  blockSize: number;
}

/**
 * One row of the command table (ADR 0155 D13 and A10): a Java command path and the Bedrock
 * path it becomes, with the argument rewrites the translator applies, or `null` with the reason.
 * The rows name roots and the parts B1300 found; the translator's rows with their rewrites
 * complete them. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockCommandRow {
  /** The Java command path: the root and literals, joined by spaces (`execute store`). */
  java: string;
  /** The Bedrock path, or `null` when Bedrock has none. */
  bedrock: string | null;
  /** The argument rewrites by name, in order. */
  rewrites: readonly string[];
  /** Why a `null` row has none. */
  reason?: BedrockLeftOutReason;
}

/**
 * The command facts (ADR 0155 D13). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockCommandFacts {
  /** Bedrock's documented command roots, sorted. */
  roots: readonly string[];
  /** The rows, sorted by `java`. */
  rows: readonly BedrockCommandRow[];
}

/**
 * The structure facts (ADR 0155 A3, BQ16). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockStructureFacts {
  /** The largest structure, x, y and z. */
  maxSize: readonly [number, number, number];
  /** How `/structure load` names a structure file: `<namespace>:<name>`. */
  nameForm: string;
  /** The rotations `/structure load` takes, sorted. */
  rotations: readonly string[];
}

/**
 * Bedrock's own names of the paired version that equal a Java name of a built-in target, from
 * the published `@minecraft/vanilla-data` (ADR 0155 A3): a Java name in a list names Bedrock's
 * of the same name; any other is left out by name. Each list sorted. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockNameFacts {
  biomes: readonly string[];
  entities: readonly string[];
  effects: readonly string[];
  enchantments: readonly string[];
}

/**
 * The target's names that Bedrock has only in a newer version than the paired one (ADR 0155 A2):
 * read before the measured tables, each left out with the reason `not-in-paired-version`.
 * Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockNotInPairedVersion {
  /** The Bedrock version that has them, `<major>.<minor>.<patch>`; `null` when none. */
  version: string | null;
  /** The Java blocks, sorted. */
  blocks: readonly string[];
  /** The Java items, sorted. */
  items: readonly string[];
}

/**
 * What a manifest module's `type` makes a pack, for a reader (ADR 0151 R4): a resource pack, a
 * behaviour pack (its data or its scripts), or another kind of pack MSM does not bring in (a
 * skin pack, a world template). Since 1.53.0.
 *
 * @experimental
 */
export type BedrockModuleRole = 'resources' | 'behaviour' | 'other';

/**
 * The names a reader of Bedrock packs needs beside the ones the add-on writes (ADR 0151 R4, ADR
 * 0155 D16): one set of names for reading and writing, so Bring in a pack or mod reads a pack
 * with the folders, file forms and key forms the export writes with, and these say the rest.
 * Each list is sorted. Since 1.53.0.
 *
 * @experimental
 */
export interface BedrockReadingFacts {
  /** Each manifest module `type` and what it makes the pack; a type not listed is `other`. */
  moduleTypes: Readonly<Record<string, BedrockModuleRole>>;
  /** The picture file endings a Bedrock pack holds (a TGA is turned into a PNG for Java). */
  pictureForms: readonly string[];
  /** The picture file ending Java reads. */
  javaPictureForm: string;
  /** The sound file endings Java plays, of the facts' `sounds.fileForms`. */
  javaSoundForms: readonly string[];
  /** Java's folder below `textures/` for each picture folder of `paths.resources`. */
  pictureFolders: { blockTextures: string; itemTextures: string; entityTextures: string };
  /**
   * Java's language key form of each thing form of `languages.keys`, with `<namespace>` and
   * `<path>` for the Java id's parts.
   */
  javaKeys: { block: string; item: string; entity: string; spawnEgg: string };
  /** What starts a comment in a `.lang` file, a line's own or after a tab at its end. */
  langComment: string;
  /** Java's `animation` field and the field each flipbook field of `textures.flipbook` takes. */
  javaAnimation: { field: string; ticksPerFrame: string };
  /** A behaviour pack's folders beside `paths.behaviour`'s: its scripts. */
  behaviourFolders: { scripts: string };
}

/**
 * Which Minecraft a project is made for (ADR 0160 D1): `java` (a mod for Minecraft Java),
 * `bedrock` (an add-on for Bedrock, made over a Java target's paired Bedrock version) or `both`.
 * Read by the host from the project's `msm.edition` setting, Java when the setting is absent or
 * not known; a project's edition is never a target. Since 1.56.0.
 *
 * @experimental
 */
export type ProjectEdition = 'java' | 'bedrock' | 'both';

/**
 * How much of a kind's elements a Bedrock add-on takes, the kind's static answer for the Add
 * dialog and the Creator (ADR 0160 D3 and D6), so no element has to be lowered to sort a list:
 *
 * - `full`: every element of the kind goes to Bedrock whole.
 * - `partial`: elements go, some of them with changes or with parts left out.
 * - `none`: the kind is Java only.
 *
 * Since 1.56.0.
 *
 * @experimental
 */
export type BedrockSupport = 'full' | 'partial' | 'none';

/**
 * A kind's {@link BedrockSupport}: its own `bedrockSupport` when it gives one, else `partial`
 * for a kind with a Bedrock lowering and `none` for a kind without one. Since 1.56.0.
 *
 * @param kind - The kind, or the two members the answer reads.
 * @returns The kind's answer.
 * @experimental
 */
export function bedrockSupportOf(kind: {
  bedrockSupport?: BedrockSupport;
  lowerBedrock?: unknown;
}): BedrockSupport {
  if (kind.bedrockSupport !== undefined) return kind.bedrockSupport;
  return kind.lowerBedrock === undefined ? 'none' : 'partial';
}

/**
 * The shape of one value in a Bedrock component: the kinds of value it takes, as Microsoft's
 * `@minecraft/bedrock-schemas` forms name them (`boolean`, `int`, `float`, `string`, `object`,
 * `stringEnum` and so on), and its values when it is one of a few. Ranges are not here: a
 * value's range is the facts' own (`values`). Since 1.56.0.
 *
 * @experimental
 */
export interface BedrockComponentValueShape {
  /** The kinds of value it takes, sorted. */
  kinds: readonly string[];
  /** The values it takes when there are at most twelve, sorted; absent otherwise. */
  values?: readonly string[];
}

/**
 * The shape of a block's or item's Bedrock component: its value, and for an object its
 * first-level fields (ADR 0160 D4, B1426 BPQ3). Since 1.56.0.
 *
 * @experimental
 */
export interface BedrockComponentShape extends BedrockComponentValueShape {
  /** Its first-level fields by name, when it is an object with named fields. */
  fields?: Readonly<Record<string, BedrockComponentValueShape>>;
}

/**
 * Bedrock's components at the paired version, each name without `minecraft:` (ADR 0160 D4, B1426
 * BPQ3). A component a project adds that is not here is a warning, never a refusal: the lists
 * come from Microsoft's forms and can lag the game. Since 1.56.0.
 *
 * @experimental
 */
export interface BedrockComponentFacts {
  /** Blocks' components with their shapes. */
  blocks: Readonly<Record<string, BedrockComponentShape>>;
  /** Items' components with their shapes. */
  items: Readonly<Record<string, BedrockComponentShape>>;
  /** Entities' component names (goals among them, `behavior.<name>`), sorted; no shapes. */
  entities: readonly string[];
}

/**
 * One folder a behaviour pack takes and the files it holds (ADR 0160 D4, B1426 BPQ4). Since
 * 1.56.0.
 *
 * @experimental
 */
export interface BedrockBehaviourFolder {
  /** The folder under the pack's root, one or more names (`cameras/presets`). */
  path: string;
  /** The endings a file in it takes, sorted (`.json`, `.mcfunction`). */
  endings: readonly string[];
  /** Files it takes by name beside its endings (`tick.json`), relative to it, sorted. */
  files?: readonly string[];
  /** True when its files sit right in it, never in a folder below. */
  flat?: boolean;
  /** True when the add-on writes files here from elements; false for a folder only a project's own files fill. */
  fromElements: boolean;
}

/**
 * The behaviour pack's files: the folders it takes, the files at its root, the paths the add-on
 * writes itself and the folders not taken yet (ADR 0160 D4, B1426 BPQ4). A project's own Bedrock
 * file sits in a folder of `folders` with an ending it takes, never at a path of `written` or
 * under a folder of `refused`; a file with an ending of `binary` is kept as bytes, any other is
 * text. Since 1.56.0.
 *
 * @experimental
 */
export interface BedrockBehaviourFileFacts {
  /** Every folder the pack takes, sorted by path. */
  folders: readonly BedrockBehaviourFolder[];
  /** The files the pack keeps at its root, sorted. */
  rootFiles: readonly string[];
  /**
   * The paths the add-on writes itself, sorted: a file's path, or a folder's path ending in `/`
   * for everything under it. A project's own Bedrock file never takes one.
   */
  written: readonly string[];
  /** Folders a pack may hold that a project's own files may not, sorted (`scripts`). */
  refused: readonly string[];
  /** The endings of files that are not text, sorted (`.mcstructure`). */
  binary: readonly string[];
}

/**
 * The add-on facts of a Java target's paired Bedrock version (ADR 0155 D5 as amended by A2 and
 * A3), loaded through {@link Target.loadBedrockAddonFacts}. Plain data: a host may send them to
 * another process by structured clone. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockAddonFacts {
  /** The paired Bedrock version, five numbers: equal to `ConversionFacts.bedrock.version`. */
  version: readonly number[];
  /** The manifests' `min_engine_version`, three numbers. */
  minEngineVersion: readonly number[];
  manifest: BedrockManifestFacts;
  /** Each file type's `format_version`; `null` for a file that has none. */
  formatVersions: Readonly<Record<BedrockFileType, string | null>>;
  identifiers: BedrockIdentifierFacts;
  paths: BedrockPathFacts;
  blocks: BedrockBlockFacts;
  items: BedrockItemFacts;
  entities: BedrockEntityFacts;
  spawnRules: BedrockSpawnRuleFacts;
  recipes: BedrockRecipeFacts;
  loot: BedrockLootFacts;
  languages: BedrockLanguageFacts;
  sounds: BedrockSoundFacts;
  textures: BedrockTextureFacts;
  commands: BedrockCommandFacts;
  structures: BedrockStructureFacts;
  names: BedrockNameFacts;
  notInPairedVersion: BedrockNotInPairedVersion;
  /**
   * The names a reader of Bedrock packs needs beside these (Bring in a pack or mod, ADR 0151
   * R4). Since 1.53.0.
   *
   * @experimental
   */
  reading?: BedrockReadingFacts;
  /**
   * Bedrock's block, item and entity components with their value shapes, for checking the
   * components a project adds of its own (ADR 0160 D4 and D6). Absent on a target that has not
   * measured them: a host then checks no component names. Since 1.56.0.
   *
   * @experimental
   */
  components?: BedrockComponentFacts;
  /**
   * The behaviour pack's folders, the file types each takes and the paths the add-on writes
   * itself, shared by the export's checks and a project's own Bedrock files (ADR 0160 D4).
   * Absent on a target that does not give them: a host then takes only the folders
   * {@link BedrockPathFacts.behaviour} names. Since 1.56.0.
   *
   * @experimental
   */
  behaviourFiles?: BedrockBehaviourFileFacts;
}
