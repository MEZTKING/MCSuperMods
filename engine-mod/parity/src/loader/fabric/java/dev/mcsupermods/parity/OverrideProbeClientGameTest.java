package dev.mcsupermods.parity;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.minecraft.SharedConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.renderer.texture.TextureAtlas;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import net.minecraft.client.resources.metadata.gui.GuiMetadataSection;
import net.minecraft.client.resources.sounds.Sound;
import net.minecraft.client.sounds.WeighedSoundEvents;
import net.minecraft.data.AtlasIds;
import net.minecraft.locale.Language;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.metadata.pack.PackFormat;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.util.RandomSource;

/**
 * The B1223 spike's client probe, the counterpart of {@link OverrideProbeTest} for what only a client loads: how the
 * game takes a resource file at Minecraft's own path from a Fabric mod jar and from a resource pack, read through the
 * game's public methods (the language, the sound manager's events, the font's widths, the atlases' sprites and their
 * GUI scaling) and two screenshots (the title screen's panorama, a screen of GUI fills drawn by the core shader
 * {@code gui}).
 *
 * <p>The mod {@code msm_change_probe} ({@code fixtures/change-minecraft-probe/mod}) is loaded from the start
 * ({@code -Dfabric.addMods}); the test measures the mod alone ({@code mod.*}), then copies the fixture's resource pack
 * and three packs written in an older pack format (the import plan's G8) into the resource pack folder, selects them
 * on top and reloads, and measures again ({@code pack.*}); last it adds a pack whose language file has a comment and a
 * trailing comma (G7) and reads the language again ({@code g7.*}). The readings go to {@value OverrideProbeTest#OUT_ENV}.
 * Run by {@code fixtures/change-minecraft-probe/probe.ts} through {@code runClient} with
 * {@code fixtures/change-minecraft-probe/client-probe.init.gradle} (headless: Mesa's EGL under Xvfb, as the runtime's
 * client GameTests). Without {@value OverrideProbeTest#PACKS_ENV} it does nothing.
 */
public class OverrideProbeClientGameTest implements FabricClientGameTest {
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    private static final String PACK = "msm_change_probe_rp";
    private static final String G7_PACK = "msm_probe_g7";
    /** The import plan's G8: three packs in the format before the minor versions began (see {@link #writeOldPacks}). */
    private static final List<String> OLD_PACKS = List.of("msm_probe_g8a", "msm_probe_g8b", "msm_probe_g8c");
    private static final List<String> LINES = List.of("block.minecraft.dirt", "block.minecraft.sand", "block.minecraft.gravel",
            "block.minecraft.stone", "msm_probe.subtitle.shear", "msm_change_probe.g4", "msm_probe_g7.key", "msm_probe_g8a.base",
            "msm_probe_g8a.overlay", "msm_probe_g8b.base", "msm_probe_g8b.overlay", "msm_probe_g8c.base");
    private static final List<String> EVENTS = List.of("entity.chicken.egg", "entity.cow.milk", "entity.sheep.shear");
    private static final List<String> SPRITES = List.of("msm_change_probe:probe/probe_mod", "msm_change_probe:probe/probe_pack",
            "msm_change_probe:probe/g2", "minecraft:block/stone");
    private static final List<String> GUI_SPRITES = List.of("widget/button", "widget/button_disabled", "widget/button_highlighted");

    @Override
    public void runTest(ClientGameTestContext context) {
        String packs = System.getenv(OverrideProbeTest.PACKS_ENV);
        if (packs == null || packs.isBlank()) {
            LOGGER.info("[msm_change_probe] {} is not set: nothing measured", OverrideProbeTest.PACKS_ENV);
            return;
        }
        Map<String, Object> out = new TreeMap<>();
        context.waitForScreen(TitleScreen.class);
        context.waitTicks(40);
        measure(context, "mod", out);

        Path folder = context.computeOnClient(Minecraft::getResourcePackDirectory);
        PackFormat current = SharedConstants.getCurrentVersion().packVersion(PackType.CLIENT_RESOURCES);
        // The probe's own packs from an earlier run (every name it uses starts with msm_change_probe or msm_probe).
        if (Files.isDirectory(folder)) {
            try (Stream<Path> earlier = Files.list(folder)) {
                for (Path pack : earlier.toList()) {
                    String name = pack.getFileName().toString();
                    if (name.startsWith("msm_change_probe") || name.startsWith("msm_probe")) {
                        deleteTree(pack);
                    }
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        copyTree(Path.of(packs).resolve("resourcepack"), folder.resolve(PACK));
        writeString(folder.resolve(PACK).resolve("pack.mcmeta"), currentMcmeta(current, "MSM change probe"));
        writeOldPacks(folder, current);
        reload(context, out, "pack", List.of(OLD_PACKS.get(0), OLD_PACKS.get(1), OLD_PACKS.get(2), PACK));
        context.runOnClient(mc -> {
            PackRepository repository = mc.getResourcePackRepository();
            for (String name : List.of(PACK, OLD_PACKS.get(0), OLD_PACKS.get(1), OLD_PACKS.get(2))) {
                Pack pack = repository.getPack("file/" + name);
                out.put("pack.compatibility." + name, pack == null ? "not listed" : pack.getCompatibility().name());
            }
        });
        measure(context, "pack", out);

        // G7: a language file with a comment and a trailing comma, in a pack of its own on top.
        copyTree(Path.of(packs).resolve("resourcepack-g7"), folder.resolve(G7_PACK));
        writeString(folder.resolve(G7_PACK).resolve("pack.mcmeta"), currentMcmeta(current, "MSM change probe, JSON with comments"));
        reload(context, out, "g7", List.of(G7_PACK));
        context.runOnClient(mc -> {
            Language language = Language.getInstance();
            for (String key : LINES) {
                out.put("g7.lang." + key, language.has(key) ? language.getOrDefault(key) : "absent");
            }
        });
        write(out);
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
        context.runOnClient(mc -> out.put(state + ".selected", selected(mc.getResourcePackRepository().getSelectedIds())));
    }

    /** The selected packs, with Fabric API's own modules counted rather than named. */
    static List<String> selected(java.util.Collection<String> ids) {
        List<String> names = new ArrayList<>();
        int fabric = 0;
        for (String id : ids) {
            if (id.startsWith("fabric")) {
                fabric++;
                continue;
            }
            if (fabric > 0) {
                names.add(fabric + " of Fabric API's");
                fabric = 0;
            }
            names.add(id);
        }
        if (fabric > 0) {
            names.add(fabric + " of Fabric API's");
        }
        return names;
    }

    private static String currentMcmeta(PackFormat current, String description) {
        return "{\n  \"pack\": {\n    \"description\": \"" + description + "\",\n    \"max_format\": [" + current.major() + ", "
                + current.minor() + "],\n    \"min_format\": [" + current.major() + ", " + current.minor() + "],\n    \"pack_format\": "
                + current.major() + "\n  }\n}\n";
    }

    private static void measure(ClientGameTestContext context, String state, Map<String, Object> out) {
        String p = state + ".";
        context.runOnClient(mc -> {
            if (state.equals("mod")) {
                out.put("mod.selected", selected(mc.getResourcePackRepository().getSelectedIds()));
            }
            // S1 language lines, G4 a mod's own line, G7 a commented file, G8 an older pack's overlay.
            Language language = Language.getInstance();
            for (String key : LINES) {
                out.put(p + "lang." + key, language.has(key) ? language.getOrDefault(key) : "absent");
            }
            // S2 sound events: the files each can play, sampled, and the subtitle.
            for (String event : EVENTS) {
                WeighedSoundEvents sounds = mc.getSoundManager().getSoundEvent(Identifier.withDefaultNamespace(event));
                if (sounds == null) {
                    out.put(p + "sound." + event, "absent");
                    continue;
                }
                out.put(p + "sound." + event, soundFiles(sounds));
                Component subtitle = sounds.getSubtitle();
                out.put(p + "subtitle." + event, subtitle == null ? "none" : subtitle.getString());
            }
            // S3 fonts: the widths of the probe's private-use characters, one never mapped, and two of Minecraft's letters.
            for (String text : List.of("", "", "", "i", "W")) {
                out.put(p + "font.width.U+" + String.format("%04X", (int) text.charAt(0)), mc.font.width(text));
            }
            // S4 atlases: the block atlas's sprites from the probe's sources and one of Minecraft's own; G2 a mod's picture.
            TextureAtlas blocks = mc.getAtlasManager().getAtlasOrThrow(AtlasIds.BLOCKS);
            for (String sprite : SPRITES) {
                out.put(p + "atlas.blocks." + sprite, describe(blocks, blocks.getSprite(Identifier.parse(sprite))));
            }
            // S10 the GUI sprites' scaling.
            TextureAtlas gui = mc.getAtlasManager().getAtlasOrThrow(AtlasIds.GUI);
            for (String sprite : GUI_SPRITES) {
                TextureAtlasSprite found = gui.getSprite(Identifier.withDefaultNamespace(sprite));
                out.put(p + "gui." + sprite, describe(gui, found) + "; " + found.contents().getAdditionalMetadata(GuiMetadataSection.TYPE)
                        .map(section -> section.scaling().toString()).orElse("no gui section (stretch)"));
            }
        });
        // S12 the title screen's panorama.
        context.setScreen(TitleScreen::new);
        context.waitTicks(60);
        out.put(p + "panorama", pixels(context.takeScreenshot("msm_change_probe_title_" + state), 0.04, 0.5));
        // S7 the core shader gui: a screen of one white fill.
        context.setScreen(ProbeFillScreen::new);
        context.waitTicks(10);
        out.put(p + "shader.gui", pixels(context.takeScreenshot("msm_change_probe_fill_" + state), 0.5, 0.5));
        context.setScreen(TitleScreen::new);
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("[msm_change_probe] {} = {}", entry.getKey(), entry.getValue());
            }
        }
    }

    /** The files an event can play, by sampling it: the probe's tones by name, Minecraft's own as a count. */
    private static List<String> soundFiles(WeighedSoundEvents sounds) {
        RandomSource random = RandomSource.create(1223);
        Set<String> files = new TreeSet<>();
        for (int i = 0; i < 4000; i++) {
            Sound sound = sounds.getSound(random);
            if (sound != null) {
                files.add(sound.getLocation().toString());
            }
        }
        List<String> summary = new ArrayList<>();
        int others = 0;
        for (String file : files) {
            if (file.startsWith("msm_change_probe:")) {
                summary.add(file);
            } else {
                others++;
            }
        }
        summary.add(others + " of Minecraft's");
        summary.add("weight " + sounds.getWeight());
        return summary;
    }

    private static String describe(TextureAtlas atlas, TextureAtlasSprite sprite) {
        String name = sprite.contents().name().toString();
        return name + " " + sprite.contents().width() + "x" + sprite.contents().height();
    }

    /** The colour of the screenshot at a point given as fractions of its width and height, and its plain name. */
    private static String pixels(Path screenshot, double fx, double fy) {
        try {
            BufferedImage image = ImageIO.read(screenshot.toFile());
            int rgb = image.getRGB((int) (image.getWidth() * fx), (int) (image.getHeight() * fy));
            int r = (rgb >> 16) & 0xFF;
            int g = (rgb >> 8) & 0xFF;
            int b = rgb & 0xFF;
            return String.format("#%02x%02x%02x %s", r, g, b, colourName(r, g, b));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    static String colourName(int r, int g, int b) {
        if (r > 2 * g && b > 2 * g && r > 40 && b > 40) {
            return "magenta";
        }
        if (g > 2 * r && g > 2 * b && g > 40) {
            return "green";
        }
        if (r > 2 * g && r > 2 * b && r > 40) {
            return "red";
        }
        if (b > 2 * r && b > 2 * g && b > 40) {
            return "blue";
        }
        if (r > 200 && g > 200 && b > 200) {
            return "white";
        }
        return "other";
    }

    /**
     * The import plan's G8, three packs in the format before the minor versions began (one less than the last such):
     * {@code g8a} with {@code supported_formats} reaching past this version and an overlay for the same range, as packs of
     * that time were written; {@code g8b} the same with {@code min_format} and {@code max_format} beside them; {@code g8c}
     * with its old format alone.
     */
    private static void writeOldPacks(Path folder, PackFormat current) {
        int old = PackFormat.lastPreMinorVersion(PackType.CLIENT_RESOURCES) - 1;
        int top = current.major() + 50;
        String range = "[" + old + ", " + top + "]";
        writeString(folder.resolve("msm_probe_g8a/pack.mcmeta"), "{\n  \"overlays\": {\n    \"entries\": [\n      {\n        \"directory\": \"msm_overlay\",\n"
                + "        \"formats\": " + range + "\n      }\n    ]\n  },\n  \"pack\": {\n    \"description\": \"MSM probe, older format\",\n"
                + "    \"pack_format\": " + old + ",\n    \"supported_formats\": " + range + "\n  }\n}\n");
        writeString(folder.resolve("msm_probe_g8b/pack.mcmeta"), "{\n  \"overlays\": {\n    \"entries\": [\n      {\n        \"directory\": \"msm_overlay\",\n"
                + "        \"formats\": " + range + ",\n        \"max_format\": " + top + ",\n        \"min_format\": " + old + "\n      }\n    ]\n  },\n"
                + "  \"pack\": {\n    \"description\": \"MSM probe, older format with a range\",\n    \"max_format\": " + top + ",\n"
                + "    \"min_format\": " + old + ",\n    \"pack_format\": " + old + ",\n    \"supported_formats\": " + range + "\n  }\n}\n");
        writeString(folder.resolve("msm_probe_g8c/pack.mcmeta"), "{\n  \"pack\": {\n    \"description\": \"MSM probe, older format alone\",\n"
                + "    \"pack_format\": " + old + "\n  }\n}\n");
        for (String name : OLD_PACKS) {
            String ns = name;
            writeString(folder.resolve(name + "/assets/" + ns + "/lang/en_us.json"), "{\n  \"" + ns + ".base\": \"base\"\n}\n");
            writeString(folder.resolve(name + "/msm_overlay/assets/" + ns + "/lang/en_us.json"), "{\n  \"" + ns + ".base\": \"base\",\n"
                    + "  \"" + ns + ".overlay\": \"overlay\"\n}\n");
        }
    }

    private static void write(Map<String, Object> out) {
        String file = System.getenv(OverrideProbeTest.OUT_ENV);
        Gson gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
        String json = gson.toJson(out) + "\n";
        if (file == null || file.isBlank()) {
            LOGGER.info("[msm_change_probe] {} is not set; the readings:\n{}", OverrideProbeTest.OUT_ENV, json);
            return;
        }
        writeString(Path.of(file), json);
        LOGGER.info("[msm_change_probe] wrote {} readings to {}", out.size(), file);
    }

    private static void writeString(Path file, String text) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, text, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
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

    private static void copyTree(Path from, Path to) {
        try (Stream<Path> paths = Files.walk(from)) {
            for (Path path : paths.sorted(Comparator.naturalOrder()).toList()) {
                Path target = to.resolve(from.relativize(path).toString());
                if (Files.isDirectory(path)) {
                    Files.createDirectories(target);
                } else {
                    Files.copy(path, target, StandardCopyOption.REPLACE_EXISTING);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
