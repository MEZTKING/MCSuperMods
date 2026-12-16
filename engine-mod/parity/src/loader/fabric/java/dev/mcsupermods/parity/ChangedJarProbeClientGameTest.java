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
import net.minecraft.client.renderer.texture.TextureAtlas;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import net.minecraft.client.resources.model.sprite.Material;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.data.AtlasIds;
import net.minecraft.locale.Language;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;

/**
 * The B1341 spike's client probe, the counterpart of {@link ChangedJarProbeTest} for what only a client loads (CJ1 a
 * replaced picture, model and whole block state; CJ4 language lines laid over; CJ6's picture behind the jar's own
 * filter; CJ7 the add-on's resource pack above the changed copy). Read through the game's public methods only: the
 * language, the block atlas's sprites and the block state models' particle pictures.
 *
 * <p>The variant of {@code msm_changed_jar_probe} under test is in the run folder's {@code mods/}, as a player has it.
 * With {@value ChangedJarProbeTest#CLIENT_STAGE_ENV} {@code mods} it measures that ({@code mods.*}); with {@code addon}
 * it then copies the add-on's resource pack into the resource pack folder, selects it on top, reloads and measures
 * again ({@code pack.*}). Run by {@code fixtures/changed-jar-probe/probe.ts} through {@code runClient} with
 * {@code fixtures/changed-jar-probe/client-probe.init.gradle}; without {@value ChangedJarProbeTest#PACKS_ENV} it does
 * nothing.
 */
public class ChangedJarProbeClientGameTest implements FabricClientGameTest {
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    private static final String NS = ChangedJarProbeTest.NS;
    private static final String LOG = ChangedJarProbeTest.LOG;
    private static final String RP = "msm_changed_jar_probe_addon_rp";
    private static final List<String> LINES = List.of(NS + ".kept", NS + ".changed", NS + ".added");
    private static final List<String> SPRITES = List.of(NS + ":block/probe_picture", NS + ":block/probe_filtered");

    @Override
    public void runTest(ClientGameTestContext context) {
        String packs = System.getenv(ChangedJarProbeTest.PACKS_ENV);
        if (packs == null || packs.isBlank()) {
            LOGGER.info("{} {} is not set: nothing measured", LOG, ChangedJarProbeTest.PACKS_ENV);
            return;
        }
        Map<String, Object> out = new TreeMap<>();
        context.waitForScreen(TitleScreen.class);
        context.waitTicks(40);
        measure(context, "mods", out);
        if ("addon".equals(System.getenv(ChangedJarProbeTest.CLIENT_STAGE_ENV))) {
            Path folder = context.computeOnClient(Minecraft::getResourcePackDirectory);
            Path pack = folder.resolve(RP);
            deleteTree(pack);
            ModOverrideProbeTest.copyTree(Path.of(packs).resolve("addon-resources"), pack);
            CompletableFuture<Void> reload = context.computeOnClient(mc -> {
                PackRepository repository = mc.getResourcePackRepository();
                repository.reload();
                Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
                selected.add("file/" + RP);
                repository.setSelected(selected);
                return mc.reloadResourcePacks();
            });
            context.waitFor(mc -> reload.isDone(), 2400);
            context.setScreen(TitleScreen::new);
            context.waitTicks(40);
            out.put("pack.reload", reload.isCompletedExceptionally() ? "failed" : "done");
            measure(context, "pack", out);
            deleteTree(pack);
        }
        ChangedJarProbeTest.write(out);
    }

    private static void measure(ClientGameTestContext context, String state, Map<String, Object> out) {
        String p = state + ".";
        context.runOnClient(mc -> {
            out.put(p + "selected", ModOverrideProbeTest.selected(mc.getResourcePackRepository().getSelectedIds()));
            Language language = Language.getInstance();
            for (String key : LINES) {
                out.put(p + "lang." + key, language.has(key) ? language.getOrDefault(key) : "absent");
            }
            TextureAtlas blocks = mc.getAtlasManager().getAtlasOrThrow(AtlasIds.BLOCKS);
            for (String sprite : SPRITES) {
                out.put(p + "atlas." + sprite, describe(blocks.getSprite(Identifier.parse(sprite))));
            }
            // The mod's block states sit at Minecraft's own pillar blocks (a mod registers no block without code of
            // that kind, as in B1247): which model each axis took, by the model's particle picture.
            for (Block block : List.of(Blocks.HAY_BLOCK, Blocks.DEEPSLATE)) {
                for (Direction.Axis axis : Direction.Axis.values()) {
                    Material.Baked particle = mc.getModelManager().getBlockStateModelSet()
                            .get(block.defaultBlockState().setValue(BlockStateProperties.AXIS, axis)).particleMaterial();
                    out.put(p + "block." + BuiltInRegistries.BLOCK.getKey(block).getPath() + ".axis=" + axis.getName(),
                            particle == null ? "no particle" : describe(particle.sprite()));
                }
            }
        });
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("{} {} = {}", LOG, entry.getKey(), entry.getValue());
            }
        }
    }

    private static String describe(TextureAtlasSprite sprite) {
        return sprite.contents().name() + " " + sprite.contents().width() + "x" + sprite.contents().height();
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
