/**
 * Screens of a container's or machine's own in the eject (ADR 0142 D2, D3, D10; B1014b): the
 * runtime's screen classes copied under `msm/` (`runtime-copies.ts`) with the eject's block entity
 * and spec classes in place of the runtime's, `MsmScreens.register` taking the blocks' specs in
 * place of the load report (its problems logged, as the runtime's load report logs them), and
 * `ModScreens.java`, which keeps the project's `msm:screen` definitions (decoded at start with the
 * copied closed Codec) and registers the menu type `<mod id>:screen`. The client draws them with the
 * copied `MsmScreen` (`ScreenClient.init()` in the client entrypoint).
 *
 * The machine recipes' four shapes (ADR 0142 D3) need the runtime's `MachineRecipeFormat`, copied
 * for every machine ({@link copyRecipeFormat}).
 *
 * Mojang names.
 *
 * @packageDocumentation
 */

import { classPath, type GenerationContext, packageOf } from './context';
import { JavaFile, javaString } from './java';
import { noteParticleSpecs } from './particles';
import { Reader } from './read';
import {
  copiedClass,
  copyClientComponents,
  copyRuntime,
  decodeExpression,
  writeRuntimeStandIn,
} from './runtime-copies';

/** A block whose `msm:container` or `msm:machine` names a `screen`. */
export interface ScreenBlock {
  /** The definition file, for the start-up messages. */
  readonly path: string;
  readonly component: 'msm:container' | 'msm:machine';
  /** The block entity class (fully qualified), whose `SPEC` it is; absent for a double chest. */
  readonly spec?: string;
  /** A double chest's screen, which the runtime does not use (a warning at start). */
  readonly doubleChest?: string;
}

const BLOCKS = new WeakMap<GenerationContext, ScreenBlock[]>();

function blocksOf(context: GenerationContext): ScreenBlock[] {
  let list = BLOCKS.get(context);
  if (list === undefined) {
    list = [];
    BLOCKS.set(context, list);
  }
  return list;
}

/** Notes a block that names a screen (from the block generator, before the shared classes are written). */
export function noteScreenBlock(context: GenerationContext, block: ScreenBlock): void {
  blocksOf(context).push(block);
}

/** The runtime path of `MsmScreens`. */
const MSM_SCREENS = 'registry/screen/MsmScreens.java';

/**
 * The copied `MsmScreens`' class name when a container or machine of the project opens a screen
 * of its own, else `undefined` (the block entities then keep the vanilla menus).
 */
export function screensClass(context: GenerationContext): string | undefined {
  return blocksOf(context).some((block) => block.spec !== undefined)
    ? copiedClass(context, MSM_SCREENS)
    : undefined;
}

/** Copies the runtime's `MachineRecipeFormat` (the recipes' four shapes) and returns its class name. */
export function copyRecipeFormat(context: GenerationContext): string {
  return copyRuntime(context, 'registry/machine/MachineRecipeFormat.java');
}

/** `msm:screen` keys (`ScreenDefinition.KEYS`); the copied closed Codec checks the rest at start. */
const SCREEN_KEYS = [
  'format',
  'size',
  'background',
  'title',
  'player_inventory',
  'slots',
  'bars',
  'labels',
];

/**
 * Writes the screen classes and `ModScreens.java` when a block names a screen; returns the class
 * to register (`ModScreens`), or `undefined` without one.
 */
export function writeScreens(context: GenerationContext): string | undefined {
  const blocks = blocksOf(context);
  if (blocks.length === 0) return undefined;
  const modPackage = context.input.javaPackage;
  const blockPackage = packageOf(context, 'block');
  const file = new JavaFile(modPackage, 'the msm:screen definitions and the blocks that open them');
  const body: string[] = [];
  const own = blocks.filter((block) => block.spec !== undefined);
  if (own.length > 0) {
    writeRuntimeStandIn(context);
    copyClientComponents(context, () => noteParticleSpecs(context));
    const screens = copyScreenClasses(context, blockPackage);
    const definition = file.use(copiedClass(context, 'loader/ScreenDefinition.java'));
    const map = file.use('java.util.Map');
    const entries = (context.input.screens ?? []).map((screen) => {
      const reader = new Reader(screen, screen.definition, screen.path);
      reader.onlyKeys(SCREEN_KEYS, 'msm:screen field');
      const decoded = decodeExpression(
        context,
        file,
        `${definition}.CODEC`,
        screen.definition,
        screen.path,
      );
      return `${map}.entry(${file.use('net.minecraft.resources.Identifier')}.parse(${javaString(screen.id)}), ${decoded})`;
    });
    body.push(
      '        // The screen definitions, decoded with the closed Codec copied from the runtime.',
      `        ${definition}.remember(${map}.ofEntries(`,
      ...entries.map(
        (entry, index) => `                ${entry}${index < entries.length - 1 ? ',' : '));'}`,
      ),
      "        // The menu type and each block's screen checked as the runtime checks it (problems logged).",
      `        ${file.use(screens)}.register(${map}.ofEntries(`,
      ...own.map(
        (block, index) =>
          `                ${map}.entry(${javaString(block.path)}, ${file.use(block.spec as string)}.SPEC)${index < own.length - 1 ? ',' : '));'}`,
      ),
    );
    const client = copiedClass(context, 'client/screen/ScreenClient.java');
    context.clientInit.push((clientFile: JavaFile) => [`${clientFile.use(client)}.init();`]);
  }
  for (const block of blocks) {
    if (block.doubleChest === undefined) continue;
    const runtime = file.use(writeRuntimeStandIn(context));
    // MsmScreens.register: a double chest opens the vanilla chest menu, with a warning.
    body.push(
      `        ${runtime}.LOGGER.warn(${javaString(`[{}] ${block.path}: components: msm:container: screen ${block.doubleChest}: a double chest opens the vanilla chest menu; its screen is not used`)}, ${runtime}.MOD_ID);`,
    );
  }
  context.files.push({
    path: classPath(context, '', 'ModScreens'),
    contents: file.render([
      '/**',
      " * Screens of a container's or machine's own (ADR 0142 D2, D3): the project's screen definitions and the menu type",
      ` * {@code ${context.input.modId}:screen}, registered at start on both sides; a block whose screen does not fit opens its`,
      ' * vanilla menu, with the problem in the log.',
      ' */',
      'public final class ModScreens {',
      '    private ModScreens() {}',
      '',
      '    /** Keeps the screen definitions and registers the menu type. */',
      '    public static void register() {',
      ...body,
      '    }',
      '}',
    ]),
  });
  return 'ModScreens';
}

/** Copies the runtime's screen classes, server and client; returns `MsmScreens`' class name. */
function copyScreenClasses(context: GenerationContext, blockPackage: string): string {
  const machineEntity = `${blockPackage}.MachineBlockEntity`;
  const storageEntity = `${blockPackage}.StorageBlockEntity`;
  const machineLayout = `${blockPackage}.MachineLayout`;
  const runtime = 'dev.mcsupermods.runtime';
  copyRuntime(context, 'loader/ScreenDefinition.java', {
    cuts: [
      {
        // Parsing is the loader's; the eject decodes each definition with the same Codec at start.
        start: '    /**\n     * The screen definitions among {@code definitions} that parse',
        end: '        return new ParseResult<>(Optional.of(decoded.getOrThrow()), List.of(), List.of());\n    }\n\n',
        to: '',
      },
    ],
    edits: [
      ['import com.google.gson.JsonElement;\n', ''],
      ['import com.google.gson.JsonObject;\n', ''],
    ],
  });
  copyRuntime(context, 'registry/container/SlotRole.java');
  copyRuntime(context, 'registry/container/SlotMaker.java');
  copyRuntime(context, 'registry/container/SlotFactory.java');
  copyRuntime(context, 'registry/screen/ScreenOpening.java');
  copyRuntime(context, 'registry/screen/QuickMoveOrder.java');
  // The fuel check and the menu type are version seams (ADR 0158 D8): copied from the target.
  copyRuntime(context, 'registry/machine/Fuels.java');
  copyRuntime(context, 'registry/screen/ScreenMenus.java');
  copyRuntime(context, 'registry/screen/ScreenSlot.java');
  copyRuntime(context, 'registry/screen/ScreenResultSlot.java', {
    classes: { [`${runtime}.registry.machine.MsmMachineBlockEntity`]: machineEntity },
  });
  copyRuntime(context, 'registry/screen/ScreenLayout.java', {
    classes: { [`${runtime}.registry.machine.MachineLayout`]: machineLayout },
  });
  copyRuntime(context, 'registry/screen/MsmScreenMenu.java');
  const screens = copyRuntime(context, MSM_SCREENS, {
    cuts: [
      {
        // The runtime checks the loaded blocks into its load report; the eject is given their specs.
        start:
          "    /** Registers the menu type and checks every project block's {@code screen}; problems join the report. */\n",
        end: '        return report.withProblems(errors, warnings);\n    }\n',
        to: [
          '    /**',
          "     * Registers the menu type and checks each block's {@code screen} as the runtime does: {@code blocks} maps a",
          "     * block's definition file to its {@link MachineSpec} or {@link ContainerSpec}; the problems are logged.",
          '     */',
          '    public static void register(Map<String, Object> blocks) {',
          '        if (menuType == null) {',
          '            menuType = Registry.register(BuiltInRegistries.MENU, MENU_ID, ScreenMenus.create());',
          '        }',
          '        int used = 0;',
          '        for (Map.Entry<String, Object> block : blocks.entrySet()) {',
          '            Optional<Resolved> resolved = Optional.empty();',
          '            String component = "";',
          '            if (block.getValue() instanceof MachineSpec machine) {',
          '                resolved = Optional.of(machine(machine));',
          '                component = "msm:machine";',
          '            } else if (block.getValue() instanceof ContainerSpec container) {',
          '                resolved = Optional.of(container(container));',
          '                component = "msm:container";',
          '            }',
          '            if (resolved.isPresent()) {',
          '                String prefix = block.getKey() + ": components: " + component + ": ";',
          '                resolved.get().errors().forEach(e -> MsmRuntime.LOGGER.error("[{}] {}{}", MsmRuntime.MOD_ID, prefix, e));',
          '                resolved.get().warnings().forEach(w -> MsmRuntime.LOGGER.warn("[{}] {}{}", MsmRuntime.MOD_ID, prefix, w));',
          '                if (resolved.get().use().isPresent()) {',
          '                    used++;',
          '                }',
          '            }',
          '        }',
          '        MsmRuntime.LOGGER.info("[{}] {} block(s) open a screen of their own", MsmRuntime.MOD_ID, used);',
          '    }',
          '',
        ].join('\n'),
      },
    ],
    edits: [
      [
        `import ${runtime}.components.BlockComponents;\n`,
        `import ${blockPackage}.ContainerSpec;\nimport ${blockPackage}.MachineSpec;\n`,
      ],
      [`import ${runtime}.loader.LoadReport;\n`, ''],
      [`import ${runtime}.loader.RawDefinition;\n`, ''],
      [`import ${runtime}.registry.container.MsmContainerBlock;\n`, ''],
      [`import ${runtime}.registry.container.MsmDoubleChestBlock;\n`, ''],
      ['BlockComponents.MachineSlots', 'MachineSpec.Slots', 'all'],
      ['BlockComponents.MachinePower', 'MachineSpec.Power', 'all'],
      ['BlockComponents.Machine', 'MachineSpec', 'all'],
      ['BlockComponents.ContainerLayout', 'ContainerSpec.Layout', 'all'],
      ['BlockComponents.Container', 'ContainerSpec', 'all'],
    ],
    classes: {
      [`${runtime}.registry.machine.MsmMachineBlockEntity`]: machineEntity,
      [`${runtime}.registry.container.MsmStorageBlockEntity`]: storageEntity,
      [`${runtime}.registry.machine.MachineLayout`]: machineLayout,
    },
  });
  // The client: the screen, its geometry and pictures, and the target's seams.
  copyRuntime(context, 'client/screen/DrawnSlot.java');
  copyRuntime(context, 'client/screen/ScreenPictures.java');
  copyRuntime(context, 'client/screen/ScreenGeometry.java', {
    edits: [
      [`import ${runtime}.client.hud.HudLayout;\n`, ''],
      ['({@link HudLayout#guiSize})', "(the runtime's {@code HudLayout.guiSize})"],
    ],
  });
  copyRuntime(context, 'client/screen/ScreenDraw.java');
  copyRuntime(context, 'client/screen/VersionedContainerScreen.java');
  copyRuntime(context, 'client/screen/ScreenRegistration.java');
  copyRuntime(context, 'client/screen/MsmScreen.java');
  copyRuntime(context, 'client/screen/ScreenClient.java');
  return screens;
}
