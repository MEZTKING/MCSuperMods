package dev.mcsupermods.parity;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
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
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import net.fabricmc.api.DedicatedServerModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.SharedConstants;
import net.minecraft.advancements.AdvancementNode;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.metadata.pack.PackFormat;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.tags.TagKey;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.display.SlotDisplayContext;
import net.minecraft.world.level.levelgen.placement.PlacedFeature;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSets;

/**
 * The B1247 spike's server probe (ADR 0151, {@code docs/PLAN-import-packs-and-mods.md}; answers in
 * {@code docs/reference/spikes/b1247/README.md}): how the game takes a data pack's file at a mod's own path, two mods'
 * files at one path, JSON with comments, older pack formats and the plural folders of 1.20, read through the game's
 * public methods only (recipes and the recipe book's displays, loot tables rolled, functions run, tags' members, the
 * advancement tree, predicates, structure templates, the placed feature registry, the pack repository).
 *
 * <p>The mods under test are {@code msm_bring_probe_a} and {@code msm_bring_probe_b} ({@code fixtures/bring-in-probe},
 * MSM's own files, no code). Two routes, chosen by {@value #STAGE_ENV}:
 *
 * <ul>
 *   <li>{@code reload}: this GameTest, run by {@code tools/run-fabric-server} with
 *       {@code --gametest-filter msm_parity_tests:mod_override_probe_test_*}. It measures the mods alone, then enables
 *       each pack of {@link #PHASES} in turn on top of the ones before, as {@code /datapack enable} does (a pack whose
 *       reload failed is not kept).
 *   <li>{@code start}: {@link #onInitializeServer}, the parity mod's {@code server} entry point, which measures once the server has started, so a
 *       world's data pack that was in {@code world/datapacks/} before the first start (worldgen included) and the order
 *       of the mods' own packs after a restart are read as a player's server has them.
 * </ul>
 *
 * <p>Every reading goes to the JSON file named by {@value #OUT_ENV} (sorted keys); {@code fixtures/bring-in-probe/probe.ts}
 * compares it with the spike's measured answers. {@value #PACKS_ENV} names the folder holding the packs. Without it both
 * routes do nothing (the GameTest passes at once), so no other parity run is touched.
 */
public class ModOverrideProbeTest implements DedicatedServerModInitializer {
    static final String PACKS_ENV = "MSM_BRING_PROBE_PACKS";
    static final String OUT_ENV = "MSM_BRING_PROBE_OUT";
    static final String STAGE_ENV = "MSM_BRING_PROBE_STAGE";
    static final String LOG = "[msm_bring_probe]";
    private static final String ARENA = "msm_parity_tests:arena";
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    static final String A = "msm_bring_probe_a";
    static final String SHARED = "msm_bring_probe_shared";
    static final String G9 = "msm_bring_probe_g9";

    /**
     * A pack enabled on top of the ones before. {@code folder} is the fixture folder under {@value #PACKS_ENV}, or
     * {@code null} for the G8 packs this class writes itself (their formats come from the running game). {@code topics}
     * says which readings follow it.
     */
    record Phase(String name, String folder, Set<String> topics) {
        String pack() {
            return "msm_bring_probe_" + name;
        }
    }

    static final List<Phase> PHASES = List.of(
            new Phase("datapack", "datapack", Set.of("g1", "g3", "g5", "g6", "g7")),
            new Phase("filter_alone", "datapack-filter-alone", Set.of("g5")),
            new Phase("g7_recipe_comment", "datapack-g7-recipe-comment", Set.of("g7")),
            new Phase("g7_recipe_comma", "datapack-g7-recipe-comma", Set.of("g7")),
            new Phase("g7_loot_comment", "datapack-g7-loot-comment", Set.of("g7")),
            new Phase("g7_loot_comma", "datapack-g7-loot-comma", Set.of("g7")),
            new Phase("g7_tag_comment", "datapack-g7-tag-comment", Set.of("g7")),
            new Phase("g7_tag_comma", "datapack-g7-tag-comma", Set.of("g7")),
            new Phase("g7_mcmeta", "datapack-g7-mcmeta", Set.of("g7m")),
            new Phase("g8a", null, Set.of("g8")),
            new Phase("g8b", null, Set.of("g8")),
            new Phase("g8c", null, Set.of("g8")),
            new Phase("g8d", null, Set.of("g8")),
            new Phase("g9", "datapack-g9", Set.of("g9")));

    @GameTest(structure = ARENA, maxTicks = 6000)
    public void probe(GameTestHelper helper) {
        String packs = System.getenv(PACKS_ENV);
        if (packs == null || packs.isBlank() || !"reload".equals(System.getenv(STAGE_ENV))) {
            LOGGER.info("{} {} is not set or the stage is not reload: nothing measured", LOG, PACKS_ENV);
            helper.succeed();
            return;
        }
        ServerLevel level = helper.getLevel();
        MinecraftServer server = level.getServer();
        Map<String, Object> out = new TreeMap<>();
        measure(level, "mods", Set.of("g1", "g3", "g5", "g6", "g7"), out);
        @SuppressWarnings("unchecked")
        CompletableFuture<Void>[] reload = new CompletableFuture[1];
        int[] at = {0};
        reload[0] = enable(server, Path.of(packs), PHASES.get(0), out);
        helper.onEachTick(() -> {
            if (at[0] >= PHASES.size() || !reload[0].isDone()) {
                return;
            }
            Phase phase = PHASES.get(at[0]);
            String p = phase.name() + ".";
            if (out.containsKey(p + "listed") && "no".equals(out.get(p + "listed"))) {
                out.put(p + "reload", "not tried");
            } else {
                out.put(p + "reload", reload[0].isCompletedExceptionally() ? "failed" : "done");
            }
            out.put(p + "selected", selected(server.getPackRepository().getSelectedIds()));
            measure(level, phase.name(), phase.topics(), out);
            at[0]++;
            if (at[0] < PHASES.size()) {
                reload[0] = enable(server, Path.of(packs), PHASES.get(at[0]), out);
            } else {
                write(out);
            }
        });
        helper.succeedWhen(() -> helper.assertTrue(at[0] >= PHASES.size(), "waiting at phase " + at[0]));
    }

    /**
     * The dedicated server route ({@value #STAGE_ENV} {@code start}), the parity mod's {@code server} entry point: measures
     * once the server has started and writes the readings; {@code probe.ts} then stops the server from its console.
     */
    @Override
    public void onInitializeServer() {
        if (System.getenv(PACKS_ENV) == null || !"start".equals(System.getenv(STAGE_ENV))) {
            return;
        }
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            Map<String, Object> out = new TreeMap<>();
            out.put("start.selected", selected(server.getPackRepository().getSelectedIds()));
            measure(server.overworld(), "start", Set.of("g1", "g3", "g5", "g6", "g9", "g9start"), out);
            write(out);
        });
    }

    // ---------------------------------------------------------------------------------------------------------------
    // One state
    // ---------------------------------------------------------------------------------------------------------------

    static void measure(ServerLevel level, String state, Set<String> topics, Map<String, Object> out) {
        MinecraftServer server = level.getServer();
        String p = state + ".";
        if (state.equals("mods")) {
            out.put("mods.selected", selected(server.getPackRepository().getSelectedIds()));
        }
        if (topics.contains("g1")) {
            // G1: a data pack's recipe, loot table, function and placed feature at the mod's own path.
            out.put(p + "recipe." + A + ":probe_recipe", recipe(level, A + ":probe_recipe"));
            out.put(p + "loot." + A + ":probe_table", loot(level, A + ":probe_table"));
            out.put(p + "function." + A + ":probe", run(level, "function " + A + ":probe"));
            out.put(p + "placed_feature." + A + ":probe_placed", placed(server, A + ":probe_placed"));
        }
        if (topics.contains("g3")) {
            // G3: the mod's tags with a pack's tag of the same id, merged or replaced.
            out.put(p + "tag.block." + A + ":probe", members(BuiltInRegistries.BLOCK, A + ":probe"));
            out.put(p + "tag.block." + A + ":probe_replaced", members(BuiltInRegistries.BLOCK, A + ":probe_replaced"));
            out.put(p + "tag.item." + A + ":probe", members(BuiltInRegistries.ITEM, A + ":probe"));
        }
        if (topics.contains("g5")) {
            // G5: a pack's filter over the mod's recipe (with and without its recipe advancement) and loot table.
            for (String id : List.of("probe_hidden", "probe_unlocked", "probe_unlocked_alone", "probe_prefix_more")) {
                out.put(p + "recipe." + A + ":" + id, recipe(level, A + ":" + id));
            }
            for (String id : List.of("recipes/misc/probe_unlocked", "recipes/misc/probe_unlocked_alone")) {
                AdvancementNode node = server.getAdvancements().tree().get(Identifier.parse(A + ":" + id));
                out.put(p + "advancement." + A + ":" + id, node == null ? "absent" : "present");
            }
            out.put(p + "loot." + A + ":probe_table_hidden", loot(level, A + ":probe_table_hidden"));
        }
        if (topics.contains("g6")) {
            // G6: two mods' files at one path; the tag is merged by design, the rest is one file.
            out.put(p + "recipe." + SHARED + ":shared", recipe(level, SHARED + ":shared"));
            out.put(p + "loot." + SHARED + ":shared", loot(level, SHARED + ":shared"));
            out.put(p + "function." + SHARED + ":shared", run(level, "function " + SHARED + ":shared"));
            out.put(p + "tag.block." + SHARED + ":shared", members(BuiltInRegistries.BLOCK, SHARED + ":shared"));
        }
        if (topics.contains("g7")) {
            // G7: a pack's file with a comment or a trailing comma over the mod's good one.
            for (String id : List.of("probe_g7_comment", "probe_g7_comma")) {
                out.put(p + "recipe." + A + ":" + id, recipe(level, A + ":" + id));
                out.put(p + "loot." + A + ":" + id, loot(level, A + ":" + id));
                out.put(p + "tag.block." + A + ":" + id, members(BuiltInRegistries.BLOCK, A + ":" + id));
            }
            out.put(p + "recipe." + A + ":probe_recipe", recipe(level, A + ":probe_recipe"));
        }
        if (topics.contains("g7m")) {
            out.put(p + "recipe.msm_bring_probe_g7m:ok", recipe(level, "msm_bring_probe_g7m:ok"));
        }
        if (topics.contains("g8")) {
            out.put(p + "function.msm_bring_probe_" + state + ":base", run(level, "function msm_bring_probe_" + state + ":base"));
        }
        if (topics.contains("g9")) {
            // G9: the plural folders of 1.20 beside the singular ones of 1.21 and later.
            for (String name : List.of("old", "new")) {
                String id = G9 + ":" + name;
                out.put(p + "g9.recipe." + name, recipe(level, id));
                out.put(p + "g9.loot." + name, loot(level, id));
                AdvancementNode node = server.getAdvancements().tree().get(Identifier.parse(id));
                out.put(p + "g9.advancement." + name, node == null ? "absent" : "present");
                out.put(p + "g9.function." + name, run(level, "function " + id));
                out.put(p + "g9.function_tag." + name, run(level, "function #" + id));
                out.put(p + "g9.predicate." + name, run(level, "execute if predicate " + id));
                out.put(p + "g9.structure." + name, level.getStructureTemplateManager().get(Identifier.parse(id))
                        .map(template -> template.getSize().toShortString()).orElse("absent"));
                out.put(p + "g9.tag.block." + name, members(BuiltInRegistries.BLOCK, id));
                out.put(p + "g9.tag.item." + name, members(BuiltInRegistries.ITEM, id));
                out.put(p + "g9.tag.entity_type." + name, members(BuiltInRegistries.ENTITY_TYPE, id));
            }
        }
        if (topics.contains("g9start")) {
            Registry<?> features = server.registryAccess().lookupOrThrow(Registries.FEATURE);
            for (String name : List.of("old", "new")) {
                out.put(p + "g9.feature." + name, features.containsKey(Identifier.parse(G9 + ":" + name)) ? "present" : "absent");
            }
        }
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("{} {} = {}", LOG, entry.getKey(), entry.getValue());
            }
        }
    }

    /** Copies (or, for G8, writes) the phase's pack into the world's data pack folder and enables it with a reload. */
    private static CompletableFuture<Void> enable(MinecraftServer server, Path packs, Phase phase, Map<String, Object> out) {
        String name = phase.pack();
        Path folder = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(name);
        if (phase.folder() == null) {
            writeG8Pack(folder, phase.name());
        } else {
            copyTree(packs.resolve(phase.folder()), folder);
        }
        PackRepository repository = server.getPackRepository();
        repository.reload();
        String id = "file/" + name;
        String p = phase.name() + ".";
        Pack pack = repository.getPack(id);
        out.put(p + "listed", pack == null ? "no" : "yes");
        if (pack == null) {
            return CompletableFuture.completedFuture(null);
        }
        out.put(p + "compatibility", pack.getCompatibility().name());
        Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
        selected.add(id);
        LOGGER.info("{} enabling {}", LOG, id);
        return server.reloadResources(selected);
    }

    /**
     * G8 for data packs, the same four shapes as the client probe's resource packs ({@link #g8Mcmeta}). {@code old} is the format before the
     * minor versions began (one less than the last such), {@code top} far past this version. g8a: {@code pack_format}
     * old with {@code supported_formats} [old, top] and an overlay over that range, as packs of that time were written;
     * g8b: the same with {@code min_format} and {@code max_format}; g8c: the old format alone; g8d: the newer shape,
     * {@code min_format} and {@code max_format} only, with one overlay for this version and one for a later one. The base
     * function returns 1, the overlay {@code msm_overlay} 2, the overlay {@code msm_other} 3.
     */
    static void writeG8Pack(Path folder, String variant) {
        String ns = "msm_bring_probe_" + variant;
        writeString(folder.resolve("pack.mcmeta"), g8Mcmeta(PackType.SERVER_DATA, variant));
        writeString(folder.resolve("data/" + ns + "/function/base.mcfunction"), "return 1\n");
        writeString(folder.resolve("msm_overlay/data/" + ns + "/function/base.mcfunction"), "return 2\n");
        writeString(folder.resolve("msm_other/data/" + ns + "/function/base.mcfunction"), "return 3\n");
    }

    /** The pack.mcmeta of a G8 pack of {@code type} (see {@link #writeG8Pack}); every number from the running game. */
    static String g8Mcmeta(PackType type, String variant) {
        PackFormat current = SharedConstants.getCurrentVersion().packVersion(type);
        int old = PackFormat.lastPreMinorVersion(type) - 1;
        int top = current.major() + 50;
        String range = "[" + old + ", " + top + "]";
        return switch (variant) {
            case "g8a" -> "{\n  \"overlays\": {\n    \"entries\": [\n      {\n        \"directory\": \"msm_overlay\",\n        \"formats\": " + range
                    + "\n      }\n    ]\n  },\n  \"pack\": {\n    \"description\": \"MSM probe, older format\",\n    \"pack_format\": " + old
                    + ",\n    \"supported_formats\": " + range + "\n  }\n}\n";
            case "g8b" -> "{\n  \"overlays\": {\n    \"entries\": [\n      {\n        \"directory\": \"msm_overlay\",\n        \"formats\": " + range
                    + ",\n        \"max_format\": " + top + ",\n        \"min_format\": " + old + "\n      }\n    ]\n  },\n  \"pack\": {\n"
                    + "    \"description\": \"MSM probe, older format with a range\",\n    \"max_format\": " + top + ",\n    \"min_format\": " + old
                    + ",\n    \"pack_format\": " + old + ",\n    \"supported_formats\": " + range + "\n  }\n}\n";
            case "g8c" -> "{\n  \"pack\": {\n    \"description\": \"MSM probe, older format alone\",\n    \"pack_format\": " + old + "\n  }\n}\n";
            default -> "{\n  \"overlays\": {\n    \"entries\": [\n      {\n        \"directory\": \"msm_overlay\",\n        \"max_format\": "
                    + current.major() + ",\n        \"min_format\": " + current.major() + "\n      },\n      {\n        \"directory\": \"msm_other\",\n"
                    + "        \"max_format\": " + top + ",\n        \"min_format\": " + (current.major() + 1) + "\n      }\n    ]\n  },\n"
                    + "  \"pack\": {\n    \"description\": \"MSM probe, min_format and max_format only\",\n    \"max_format\": " + top
                    + ",\n    \"min_format\": " + (old + 2) + "\n  }\n}\n";
        };
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Readings
    // ---------------------------------------------------------------------------------------------------------------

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

    private static <T> List<String> members(Registry<T> registry, String tag) {
        TagKey<T> key = TagKey.create(registry.key(), Identifier.parse(tag));
        Set<String> names = new TreeSet<>();
        for (Holder<T> holder : registry.getTagOrEmpty(key)) {
            names.add(holder.getRegisteredName());
        }
        return List.copyOf(names);
    }

    /** The recipe: absent, or what the recipe book shows it makes. */
    private static String recipe(ServerLevel level, String id) {
        ResourceKey<Recipe<?>> key = ResourceKey.create(Registries.RECIPE, Identifier.parse(id));
        if (level.getServer().getRecipeManager().byKey(key).isEmpty()) {
            return "absent";
        }
        List<String> results = new ArrayList<>();
        level.getServer().getRecipeManager().listDisplaysForRecipe(key,
                entry -> results.addAll(ids(entry.resultItems(SlotDisplayContext.fromLevel(level)))));
        return "makes " + String.join(", ", results);
    }

    /** The loot table: empty (missing or taken out), or what one roll gives. */
    private static String loot(ServerLevel level, String id) {
        LootTable table = level.getServer().reloadableRegistries().getLootTable(ResourceKey.create(Registries.LOOT_TABLE, Identifier.parse(id)));
        if (table == LootTable.EMPTY) {
            return "empty";
        }
        return "gives " + String.join(", ", ids(table.getRandomItems(new LootParams.Builder(level).create(LootContextParamSets.EMPTY))));
    }

    /** The placed feature: its feature and how many placement steps it has. */
    private static String placed(MinecraftServer server, String id) {
        PlacedFeature feature = server.registryAccess().lookupOrThrow(Registries.PLACED_FEATURE).getValue(Identifier.parse(id));
        if (feature == null) {
            return "absent";
        }
        String name = feature.feature().unwrapKey().map(key -> key.identifier().toString()).orElse("an inline feature");
        return name + ", " + feature.placement().size() + " placement step(s)";
    }

    private static List<String> ids(List<ItemStack> stacks) {
        List<String> names = new ArrayList<>();
        for (ItemStack stack : stacks) {
            names.add(stack.getCount() + " " + BuiltInRegistries.ITEM.getKey(stack.getItem()));
        }
        return names;
    }

    /** Runs {@code command} as the server; returns its result, or {@code "failed"}. */
    private static String run(ServerLevel level, String command) {
        AtomicInteger result = new AtomicInteger(Integer.MIN_VALUE);
        CommandSourceStack source = level.getServer().createCommandSourceStack().withLevel(level)
                .withPermission(LevelBasedPermissionSet.GAMEMASTER).withSuppressedOutput()
                .withCallback((success, value) -> result.set(success ? value : Integer.MIN_VALUE));
        level.getServer().getCommands().performPrefixedCommand(source, command);
        return result.get() == Integer.MIN_VALUE ? "failed" : "result " + result.get();
    }

    static void write(Map<String, Object> out) {
        String file = System.getenv(OUT_ENV);
        Gson gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
        String json = gson.toJson(out) + "\n";
        if (file == null || file.isBlank()) {
            LOGGER.info("{} {} is not set; the readings:\n{}", LOG, OUT_ENV, json);
            return;
        }
        writeString(Path.of(file), json);
        LOGGER.info("{} wrote {} readings to {}", LOG, out.size(), file);
    }

    static void writeString(Path file, String text) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, text, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    static void copyTree(Path from, Path to) {
        if (!Files.isDirectory(from)) {
            throw new IllegalStateException("no pack folder " + from);
        }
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
