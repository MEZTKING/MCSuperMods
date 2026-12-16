package dev.mcsupermods.parity;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.renderer.item.ItemModel;
import net.minecraft.client.renderer.item.ItemStackRenderState;
import net.minecraft.client.renderer.texture.TextureAtlas;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import net.minecraft.client.resources.model.sprite.Material;
import net.minecraft.client.sounds.WeighedSoundEvents;
import net.minecraft.core.Direction;
import net.minecraft.data.AtlasIds;
import net.minecraft.locale.Language;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.util.RandomSource;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;

/**
 * The B1247 spike's client probe, the counterpart of {@link ModOverrideProbeTest} for what only a client loads: how the
 * game takes a resource pack's file at a mod's own path (a picture, a model, a block state, an item definition, a
 * language file), two mods' files at one path, files with comments or trailing commas, packs of an older format with
 * overlays, and OptiFine's folders. Read through the game's public methods only: the block atlas's sprites, the block
 * state models' and item models' particle pictures, the language, the sound manager's events and the pack repository.
 *
 * <p>The mods {@code msm_bring_probe_a} and {@code msm_bring_probe_b} ({@code fixtures/bring-in-probe}) are in the run
 * folder's {@code mods/} as a player has them. With {@value #STAGE_ENV} {@code order} the test reads only the mods' own
 * order (G6) and stops; otherwise it measures the mods alone ({@code mods.*}), then copies the fixture's resource pack,
 * the OptiFine pack and four packs of an older or newer shape (written here from the running game's formats, G8) into the
 * resource pack folder, selects them on top and reloads ({@code pack.*}), and last adds the pack of files with comments
 * and trailing commas ({@code g7.*}). The readings go to {@value ModOverrideProbeTest#OUT_ENV}. Run by
 * {@code fixtures/bring-in-probe/probe.ts} through {@code runClient} with {@code fixtures/bring-in-probe/client-probe.init.gradle}.
 * Without {@value ModOverrideProbeTest#PACKS_ENV} it does nothing.
 */
public class ModOverrideProbeClientGameTest implements FabricClientGameTest {
    static final String STAGE_ENV = "MSM_BRING_PROBE_CLIENT_STAGE";
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    private static final String A = ModOverrideProbeTest.A;
    private static final String RP = "msm_bring_probe_rp";
    private static final String G7 = "msm_bring_probe_g7";
    private static final String G10 = "msm_bring_probe_g10";
    private static final List<String> G8 = List.of("g8a", "g8b", "g8c", "g8d");
    private static final List<String> LINES = List.of(A + ".both", A + ".only_mod", A + ".only_pack", "msm_bring_probe_shared.who",
            "msm_bring_probe_shared.only_a", "msm_bring_probe_shared.only_b", "msm_bring_probe_g7c.key", "msm_bring_probe_g7c.pack_only",
            "msm_bring_probe_g7t.key", "msm_bring_probe_g7t.pack_only", "msm_bring_probe_g8a.layer", "msm_bring_probe_g8b.layer",
            "msm_bring_probe_g8c.layer", "msm_bring_probe_g8d.layer", "msm_bring_probe_g10.loaded");
    private static final List<String> EVENTS = List.of(A + ":probe.mod", A + ":probe.g7", "msm_bring_probe_g7t:probe.g7");
    private static final List<String> SPRITES = List.of(A + ":block/probe_picture", "msm_bring_probe_shared:block/shared");
    private static final List<String> ITEMS = List.of(A + ":probe", A + ":probe_g7_comment", A + ":probe_g7_comma");

    @Override
    public void runTest(ClientGameTestContext context) {
        String packs = System.getenv(ModOverrideProbeTest.PACKS_ENV);
        if (packs == null || packs.isBlank()) {
            LOGGER.info("{} {} is not set: nothing measured", ModOverrideProbeTest.LOG, ModOverrideProbeTest.PACKS_ENV);
            return;
        }
        Map<String, Object> out = new TreeMap<>();
        context.waitForScreen(TitleScreen.class);
        context.waitTicks(40);
        measure(context, "mods", out);
        if ("order".equals(System.getenv(STAGE_ENV))) {
            ModOverrideProbeTest.write(out);
            return;
        }

        Path folder = context.computeOnClient(Minecraft::getResourcePackDirectory);
        // The probe's own packs from an earlier run (every name it uses starts with msm_bring_probe).
        if (Files.isDirectory(folder)) {
            try (Stream<Path> earlier = Files.list(folder)) {
                for (Path pack : earlier.toList()) {
                    if (pack.getFileName().toString().startsWith("msm_bring_probe")) {
                        deleteTree(pack);
                    }
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        ModOverrideProbeTest.copyTree(Path.of(packs).resolve("resourcepack"), folder.resolve(RP));
        ModOverrideProbeTest.copyTree(Path.of(packs).resolve("resourcepack-g10"), folder.resolve(G10));
        for (String variant : G8) {
            writeG8Pack(folder.resolve("msm_bring_probe_" + variant), variant);
        }
        List<String> names = new java.util.ArrayList<>();
        for (String variant : G8) {
            names.add("msm_bring_probe_" + variant);
        }
        names.add(G10);
        names.add(RP);
        reload(context, out, "pack", names);
        context.runOnClient(mc -> {
            PackRepository repository = mc.getResourcePackRepository();
            for (String name : names) {
                Pack pack = repository.getPack("file/" + name);
                out.put("pack.compatibility." + name, pack == null ? "not listed" : pack.getCompatibility().name());
            }
        });
        measure(context, "pack", out);

        ModOverrideProbeTest.copyTree(Path.of(packs).resolve("resourcepack-g7"), folder.resolve(G7));
        reload(context, out, "g7", List.of(G7));
        measure(context, "g7", out);
        ModOverrideProbeTest.write(out);
    }

    /** Adds the packs on top of the selected ones, reloads, and records how it went and the selected packs. */
    private static void reload(ClientGameTestContext context, Map<String, Object> out, String state, List<String> names) {
        CompletableFuture<Void> reload = context.computeOnClient(mc -> {
            PackRepository repository = mc.getResourcePackRepository();
            repository.reload();
            Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
            for (String name : names) {
                if (repository.isAvailable("file/" + name)) {
                    selected.add("file/" + name);
                }
            }
            repository.setSelected(selected);
            return mc.reloadResourcePacks();
        });
        context.waitFor(mc -> reload.isDone(), 2400);
        context.setScreen(TitleScreen::new);
        context.waitTicks(40);
        out.put(state + ".reload", reload.isCompletedExceptionally() ? "failed" : "done");
    }

    private static void measure(ClientGameTestContext context, String state, Map<String, Object> out) {
        String p = state + ".";
        context.runOnClient(mc -> {
            out.put(p + "selected", ModOverrideProbeTest.selected(mc.getResourcePackRepository().getSelectedIds()));
            // G4, G6, G7, G8, G10: language lines.
            Language language = Language.getInstance();
            for (String key : LINES) {
                out.put(p + "lang." + key, language.has(key) ? language.getOrDefault(key) : "absent");
            }
            // G2 and G6: pictures in the block atlas, by their size.
            TextureAtlas blocks = mc.getAtlasManager().getAtlasOrThrow(AtlasIds.BLOCKS);
            for (String sprite : SPRITES) {
                out.put(p + "atlas." + sprite, describe(blocks.getSprite(Identifier.parse(sprite))));
            }
            // G2 and G7: which block state and model each block's states took, by the model's particle picture.
            for (Block block : List.of(Blocks.HAY_BLOCK, Blocks.DEEPSLATE, Blocks.BONE_BLOCK, Blocks.PURPUR_PILLAR, Blocks.QUARTZ_PILLAR)) {
                for (Direction.Axis axis : Direction.Axis.values()) {
                    Material.Baked particle = mc.getModelManager().getBlockStateModelSet()
                            .get(block.defaultBlockState().setValue(BlockStateProperties.AXIS, axis)).particleMaterial();
                    out.put(p + "block." + net.minecraft.core.registries.BuiltInRegistries.BLOCK.getKey(block).getPath() + ".axis=" + axis.getName(),
                            particle == null ? "no particle" : describe(particle.sprite()));
                }
            }
            // G2 and G7: item definitions at the mod's path, as an item whose item_model names them would show them.
            for (String id : ITEMS) {
                // At the title screen no item stack can be made (components are bound with a world), so the item
                // definition's baked model is asked directly, as the item_model component would ask it.
                ItemModel model = mc.getModelManager().getItemModel(Identifier.parse(id));
                ItemStackRenderState render = new ItemStackRenderState();
                model.update(render, ItemStack.EMPTY, mc.getItemModelResolver(), ItemDisplayContext.GUI, null, null, 0);
                Material.Baked particle = render.pickParticleMaterial(RandomSource.create(1247));
                out.put(p + "item." + id, model.getClass().getSimpleName() + ", "
                        + (particle == null ? "no particle" : describe(particle.sprite())));
            }
            // G7: sound events from sounds.json files with a comment or a trailing comma.
            for (String event : EVENTS) {
                WeighedSoundEvents sounds = mc.getSoundManager().getSoundEvent(Identifier.parse(event));
                out.put(p + "sound." + event, sounds == null ? "absent" : "present");
            }
        });
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("{} {} = {}", ModOverrideProbeTest.LOG, entry.getKey(), entry.getValue());
            }
        }
    }

    private static String describe(TextureAtlasSprite sprite) {
        return sprite.contents().name() + " " + sprite.contents().width() + "x" + sprite.contents().height();
    }

    /** G8 for resource packs: the shapes of {@link ModOverrideProbeTest#g8Mcmeta}, with a language line per layer. */
    private static void writeG8Pack(Path folder, String variant) {
        String ns = "msm_bring_probe_" + variant;
        ModOverrideProbeTest.writeString(folder.resolve("pack.mcmeta"), ModOverrideProbeTest.g8Mcmeta(PackType.CLIENT_RESOURCES, variant));
        for (String[] layer : List.of(new String[] {"", "base"}, new String[] {"msm_overlay/", "overlay"}, new String[] {"msm_other/", "other"})) {
            ModOverrideProbeTest.writeString(folder.resolve(layer[0] + "assets/" + ns + "/lang/en_us.json"),
                    "{\n  \"" + ns + ".layer\": \"" + layer[1] + "\"\n}\n");
        }
    }

    private static void deleteTree(Path folder) {
        if (!Files.exists(folder)) {
            return;
        }
        try (Stream<Path> paths = Files.walk(folder)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                Files.delete(path);
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
