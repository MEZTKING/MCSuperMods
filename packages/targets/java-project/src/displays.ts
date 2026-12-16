/**
 * Block displays in the eject (ADR 0142 D4 as amended after B1000; B1014): the runtime's
 * `registry/display/` and `client/blockentity/` classes copied under `msm/`
 * (`runtime-copies.ts`), and a generated `ModDisplays` that hands them this project's display
 * blocks.
 *
 * The runtime resolves its display blocks at load time from the definitions; the eject resolves
 * them here, with the same rules, and `ModDisplays` logs the runtime's warnings at start. The
 * copied `BlockDisplays` keeps the runtime's entries, payload and `playAnimation` and takes its
 * entries from `ModDisplays` (`register(List<Entry>)`) in place of the load report.
 *
 * Mojang names.
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import { classPath, type GenerationContext, packageOf } from './context';
import { identifierExpression, indent, JavaFile, javaInt, javaString } from './java';
import { noteParticleSpecs } from './particles';
import type { Reader } from './read';
import { RUNTIME_PACKAGE } from './runtime-client-sources.generated';
import {
  copiedClass,
  copyClientComponents,
  copyRuntime,
  decodeExpression,
  writeRuntimeStandIn,
} from './runtime-copies';

/** A block's `msm:display`, as written, with what the generator needs of it. */
export interface DisplaySpec {
  /** The component's JSON, decoded at start with the copied `ClientComponents.Display.CODEC`. */
  readonly json: JsonObject;
  /** The slots of `items`, in the written order. */
  readonly slots: readonly number[];
  /** Whether it has a `model`. */
  readonly model: boolean;
}

/** Reads `msm:display` with the runtime's shape checks (the closed Codec checks the rest at start). */
export function readDisplay(component: Reader | undefined): DisplaySpec | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['items', 'model'], 'msm:display field');
  const items = component.has('items') ? component.objects('items') : [];
  if (component.has('items') && (items.length < 1 || items.length > 9)) {
    component.fail(`items must list 1 to 9 items, not ${items.length}`);
  }
  const slots = items.map((item) => {
    const slot = item.requiredInteger('slot');
    if (slot < 0 || slot > 53) item.fail('slot must be 0 to 53');
    return slot;
  });
  const model = component.object('model');
  if (model !== undefined) {
    model.onlyKeys(['geometry', 'texture', 'animations', 'play'], 'msm:display model field');
    model.requiredString('geometry');
    model.requiredString('texture');
  }
  if (slots.length === 0 && model === undefined) {
    component.fail('needs items or a model (an empty display draws nothing)');
  }
  return { json: component.value, slots, model: model !== undefined };
}

/** What a display block is, for its entry. */
export interface DisplayBlock {
  readonly blockId: string;
  /** The `ModBlocks` field, also the `ModBlockEntities` field of its block entity type. */
  readonly field: string;
  readonly display: DisplaySpec;
  /**
   * The slots the block has: a container's (0 for a per-player chest), a machine's, or
   * `undefined` for a display-only block (the display's own block entity, no slots).
   */
  readonly slots: number | undefined;
  readonly perPlayer: boolean;
  /** Set for a double chest or a weathering block without a block entity: nothing is shown. */
  readonly shows: 'nothing-double-chest' | 'nothing-weathering' | 'yes';
}

/**
 * Whether a block with this display and no `msm:container` or `msm:machine` gets a display block
 * entity of its own (`BlockDisplays.wantsOwnEntity`): a model, and no weathering.
 */
export function wantsOwnDisplayEntity(
  display: DisplaySpec | undefined,
  weathers: boolean,
): boolean {
  return display?.model === true && !weathers;
}

/** The display classes every container or machine block entity names (`DisplaySync`). */
export function copyDisplayServer(context: GenerationContext): string {
  writeRuntimeStandIn(context);
  copyClientComponents(context, () => noteParticleSpecs(context));
  copyRuntime(context, 'registry/display/BlockAnimPayload.java');
  copyRuntime(context, 'registry/display/BlockDisplays.java', {
    cuts: [
      {
        start:
          '    /**\n     * Whether a block of {@code definition} needs a display block entity of its own',
        end: '        return Optional.of(new Entry(id, block, type, display, items));\n    }\n',
        to: `    /**
     * Registers the payload type and the display blocks the mod's {@code ModDisplays} hands over (MCSuperMods resolved
     * them when it ejected the project, with the runtime's rules; {@code ModDisplays} logs the runtime's warnings); logs
     * {@code registered N display block(s)}. Called once from the mod initialiser, after every block and block entity
     * type is registered.
     */
    public static void register(List<Entry> entries) {
        if (!payloadRegistered) {
            payloadRegistered = true;
            PayloadTypeRegistry.clientboundPlay().register(BlockAnimPayload.TYPE, BlockAnimPayload.CODEC);
        }
        BY_BLOCK.clear();
        ENTRIES.clear();
        for (Entry entry : entries) {
            BY_BLOCK.put(entry.block(), entry);
            ENTRIES.add(entry);
        }
        MsmRuntime.LOGGER.info("[{}] registered {} display block(s)", MsmRuntime.MOD_ID, ENTRIES.size());
    }
`,
      },
    ],
    edits: [
      ...[
        'components.BlockComponents',
        'loader.BlockDefinition',
        'loader.BlockType',
        'loader.LoadReport',
        'loader.RawDefinition',
        'registry.types.DrivenBlock',
        'registry.container.BlockEntityHooks',
        'registry.container.MsmContainerBlock',
        'registry.container.MsmDoubleChestBlock',
        'registry.screen.MsmScreens',
      ].map((name) => [`import ${RUNTIME_PACKAGE}.${name};\n`, ''] as const),
      // The payload type is registered by the version seam in the runtime and here by the cut above.
      [
        'import java.util.Set;\n',
        'import java.util.Set;\nimport net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;\n',
      ],
      [
        '    private static final Map<Block, BlockEntityType<MsmDisplayBlockEntity>> OWN_TYPES = new IdentityHashMap<>();\n',
        '',
      ],
      [
        '({@link #registerOwnEntity}, from {@code BlockEntityHooks})',
        '(the generated {@code <Name>Entity})',
      ],
    ],
  });
  copyRuntime(context, 'registry/display/MsmDisplayBlockEntity.java');
  copyRuntime(context, 'registry/display/DisplayPose.java');
  return copyRuntime(context, 'registry/display/DisplaySync.java');
}

/** The runtime's warning prefix of a display block. */
function prefix(blockId: string): string {
  return `block ${blockId}: components: msm:display: `;
}

/**
 * Generates `block/ModDisplays.java` and the client renderers when any block shows something;
 * returns the registration line's class (`block.ModDisplays`), or `undefined`.
 */
export function generateDisplays(
  context: GenerationContext,
  blocks: readonly DisplayBlock[],
): string | undefined {
  if (blocks.length === 0) return undefined;
  const pkg = context.input.javaPackage;
  const file = new JavaFile(
    packageOf(context, 'block'),
    'the msm:display components of the block definitions',
  );
  copyDisplayServer(context);
  const displays = file.use(copiedClass(context, 'registry/display/BlockDisplays.java'));
  const components = file.use(copiedClass(context, 'components/ClientComponents.java'));
  const runtime = file.use(`${pkg}.msm.MsmRuntime`);
  const list = file.use('java.util.List');
  const modBlocks = file.use(`${pkg}.ModBlocks`);
  const modEntities = file.use(`${pkg}.ModBlockEntities`);
  const warnings: string[] = [];
  const entries: string[][] = [];
  for (const block of blocks) {
    const where = prefix(block.blockId);
    const { display } = block;
    if (block.shows === 'nothing-double-chest') {
      warnings.push(
        `${where}a double chest is drawn by vanilla's chest renderer; it shows nothing`,
      );
      continue;
    }
    if (block.shows === 'nothing-weathering') {
      warnings.push(
        `${where}a weathering block without msm:container or msm:machine has no block entity; it shows nothing`,
      );
      continue;
    }
    let slots: number;
    if (block.slots === undefined) {
      slots = 0;
      if (display.slots.length > 0) {
        warnings.push(
          `${where}items need msm:container or msm:machine, whose slots they show; ${display.model ? 'only the model is shown' : 'nothing is shown'}`,
        );
      }
      if (!display.model) continue;
    } else {
      slots = block.slots;
      if (block.perPlayer && display.slots.length > 0) {
        warnings.push(
          `${where}a per-player chest keeps each player's items apart and its own slots empty; its items are not shown`,
        );
      }
    }
    const shown: number[] = [];
    display.slots.forEach((slot, index) => {
      if (slot < slots) shown.push(index);
      else if (slots > 0) {
        warnings.push(
          `${where}item slot ${slot} is past the block's ${slots} slot(s); it is not shown`,
        );
      }
    });
    if (shown.length === 0 && !display.model) continue;
    const decoded = decodeExpression(
      context,
      file,
      `${components}.Display.CODEC`,
      display.json,
      `block ${block.blockId}: components: msm:display`,
    );
    const items =
      shown.length === display.slots.length
        ? 'display.items()'
        : `${list}.of(${shown.map((i) => `display.items().get(${javaInt(i)})`).join(', ')})`;
    entries.push([
      `entry(${identifierExpression(file, block.blockId)}, ${modBlocks}.${block.field}, ${modEntities}.${block.field},`,
      `        ${decoded},`,
      `        display -> ${items})`,
    ]);
  }
  if (entries.length === 0 && warnings.length === 0) return undefined;
  const identifier = file.use('net.minecraft.resources.Identifier');
  const blockType = file.use('net.minecraft.world.level.block.Block');
  const entityType = file.use('net.minecraft.world.level.block.entity.BlockEntityType');
  const fn = file.use('java.util.function.Function');
  const body: string[] = [];
  if (warnings.length > 0) {
    body.push(
      '// What the runtime warns of at load time, resolved when the project was ejected.',
      ...warnings.map(
        (w) => `${runtime}.LOGGER.warn("[{}] {}", ${runtime}.MOD_ID, ${javaString(w)});`,
      ),
    );
  }
  if (entries.length > 0) {
    body.push(`${displays}.register(${list}.of(`);
    entries.forEach((entry, i) => {
      const end = i === entries.length - 1 ? '));' : ',';
      body.push(...indent([...entry.slice(0, -1), `${entry[entry.length - 1]}${end}`], 2));
    });
  }
  const lines = [
    '/**',
    " * The display blocks (ADR 0142 D4): items of a container's or machine's slots drawn on the block, and animated",
    " * models, resolved with the runtime's rules when the project was ejected. Registered after the blocks and their block",
    ' * entity types; the client draws one renderer per entry ({@code msm/client/blockentity/BlockEntityClient}).',
    ' */',
    'public final class ModDisplays {',
    '    private ModDisplays() {}',
    '',
    '    /** Hands every display block to {@code BlockDisplays} and logs what is left out. */',
    '    public static void register() {',
    ...indent(body, 2),
    '    }',
    '',
    `    private static ${displays}.Entry entry(${identifier} id, ${blockType} block, ${entityType}<?> type,`,
    `            ${components}.Display display, ${fn}<${components}.Display, ${list}<${components}.DisplayItem>> items) {`,
    `        return new ${displays}.Entry(id, block, type, display, items.apply(display));`,
    '    }',
    '}',
  ];
  context.files.push({
    path: classPath(context, 'block', 'ModDisplays'),
    contents: file.render(lines),
  });
  if (entries.length > 0) writeDisplayClient(context);
  return 'block.ModDisplays';
}

/** The client half: the renderers and the animation payload's receiver (`BlockEntityClient.init`). */
function writeDisplayClient(context: GenerationContext): void {
  copyRuntime(context, 'client/blockentity/BlockEntityRendererRegistration.java');
  // The renderer's light, model and camera calls are version seams (ADR 0158 D8): copied from the target.
  copyRuntime(context, 'client/RenderCalls.java');
  copyRuntime(context, 'client/blockentity/VersionedBlockEntityRenderer.java');
  for (const path of [
    'model/GeoMesh.java',
    'model/GeoMeshReader.java',
    'model/GeoAnimationClip.java',
    'model/GeoAnimationReader.java',
    'client/vanilla/GeoModelBaker.java',
    'client/vanilla/GeoAnimationBaker.java',
    'client/blockentity/MsmDisplayRenderer.java',
  ]) {
    copyRuntime(context, path);
  }
  const client = copyRuntime(context, 'client/blockentity/BlockEntityClient.java');
  context.clientInit.push((file) => [
    '// Block displays (ADR 0142 D4): a renderer per display block, and block animations from the server.',
    `${file.use(client)}.init();`,
  ]);
}

/** The block entity class of a display-only block: the copied `MsmDisplayBlockEntity`, typed. */
export function writeDisplayEntityClass(
  context: GenerationContext,
  blockId: string,
  entityClass: string,
  typeField: string,
): void {
  const file = new JavaFile(packageOf(context, 'block'), `the msm:display of ${blockId}`);
  const base = file.use(copyDisplayServerClass(context, 'MsmDisplayBlockEntity'));
  const blockPos = file.use('net.minecraft.core.BlockPos');
  const blockState = file.use('net.minecraft.world.level.block.state.BlockState');
  const types = file.use(`${context.input.javaPackage}.ModBlockEntities`);
  context.files.push({
    path: classPath(context, 'block', entityClass),
    contents: file.render([
      `/** The block entity of {@code ${blockId}}, whose display model the client draws (ADR 0142 D4). */`,
      `public class ${entityClass} extends ${base} {`,
      `    public ${entityClass}(${blockPos} pos, ${blockState} state) {`,
      `        super(${types}.${typeField}, pos, state);`,
      '    }',
      '}',
    ]),
  });
}

function copyDisplayServerClass(context: GenerationContext, name: string): string {
  copyDisplayServer(context);
  return copiedClass(context, `registry/display/${name}.java`);
}

/** A container's slots (`ContainerSpec.slotCount`). */
export function containerSlots(info: {
  readonly layout: string;
  readonly rows: number;
  readonly size: number;
}): number {
  switch (info.layout) {
    case 'CHEST':
      return 9 * info.rows;
    case 'HOPPER':
      return 5;
    case 'DISPENSER':
      return 9;
    default:
      return info.size;
  }
}

/** A machine's slots: the furnace layout's input, fuel and output (`MachineLayout.FURNACE`). */
export const MACHINE_SLOTS = 3;
