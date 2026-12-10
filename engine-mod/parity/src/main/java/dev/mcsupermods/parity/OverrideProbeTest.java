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
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.advancements.AdvancementNode;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.tags.TagKey;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.crafting.CraftingInput;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.item.crafting.display.SlotDisplayContext;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.dimension.DimensionType;
import net.minecraft.world.level.levelgen.NoiseGeneratorSettings;
import net.minecraft.world.level.levelgen.structure.templatesystem.StructureTemplate;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSets;

/**
 * The B1223 spike's server probe (ADR 0150, {@code docs/PLAN-change-minecraft.md}; answers in
 * {@code docs/reference/spikes/b1223/README.md}): how the game takes a data file at Minecraft's own path from a Fabric
 * mod jar and from a world's data pack, read through the game's public methods only (recipes by key and by crafting,
 * the recipe book's displays, the advancement tree, loot tables and a block's drops, tags' members, the structure
 * template manager and {@code place structure}, the levels' dimension types and sea levels).
 *
 * <p>The mod under test is {@code msm_change_probe} ({@code fixtures/change-minecraft-probe/mod}, MSM's own files),
 * loaded at the server's start. The one test then measures the mod alone ({@code mod.*}), and then each pack of
 * {@link #PHASES} in turn, copied into the world's {@code datapacks/} folder and enabled by a reload as
 * {@code /datapack enable} does ({@code datapack.*} and the rest). It writes every reading to the JSON file named by {@value #OUT_ENV} (sorted keys) and logs one
 * line a reading; {@code fixtures/change-minecraft-probe/probe.ts} compares the file with the spike's measured
 * answers. {@value #PACKS_ENV} names the folder holding the phases' pack folders with their {@code pack.mcmeta}
 * written for this version. Without it the test passes at once (it only runs on purpose, with
 * {@code --gametest-filter msm_parity_tests:override_probe_test_*}).
 */
public class OverrideProbeTest {
    static final String PACKS_ENV = "MSM_CHANGE_PROBE_PACKS";
    static final String OUT_ENV = "MSM_CHANGE_PROBE_OUT";
    private static final String ARENA = "msm_parity_tests:arena";
    /** A pack enabled on top of the ones before: its state's name, the fixture folder, and whether all is measured. */
    record Phase(String state, String folder, boolean full) {
        String pack() {
            return "msm_change_probe_" + state;
        }
    }

    /**
     * The packs in turn. Each is added to the packs selected after the one before (a pack whose reload failed is not
     * kept), so {@code datapack} stays under the later ones: a pack of JSON with comments (G7), one broken tag, one
     * broken recipe, loot table and advancement beside a good recipe (S13), one that only takes a recipe out, and one
     * that only takes out an advancement with a child.
     */
    static final List<Phase> PHASES = List.of(new Phase("datapack", "datapack", true), new Phase("g7", "datapack-g7", false),
            new Phase("broken_tag", "datapack-broken-tag", false), new Phase("broken", "datapack-broken", false),
            new Phase("clock", "datapack-clock", false), new Phase("parent", "datapack-parent", false));
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    private static final String TOWN_CENTRES = "minecraft:village/plains/town_centers/";
    private static final List<String> TOWN_CENTRE_NAMES =
            List.of("plains_fountain_01", "plains_meeting_point_1", "plains_meeting_point_2", "plains_meeting_point_3");
    /** Blocks around a village spot read back: this far either way, every height (a placed template is 48 away). */
    private static final int SCAN = 32;

    @GameTest(structure = ARENA, maxTicks = 6000)
    public void probe(GameTestHelper helper) {
        String packs = System.getenv(PACKS_ENV);
        if (packs == null || packs.isBlank()) {
            LOGGER.info("[msm_change_probe] {} is not set: nothing measured", PACKS_ENV);
            helper.succeed();
            return;
        }
        ServerLevel level = helper.getLevel();
        MinecraftServer server = level.getServer();
        Map<String, Object> out = new TreeMap<>();
        BlockPos origin = helper.absolutePos(BlockPos.ZERO);
        // Three village spots, one a state, far enough from the arena and from each other.
        List<BlockPos> spots = List.of(origin.offset(160, 0, 0), origin.offset(160, 0, 160), origin.offset(0, 0, 160));
        @SuppressWarnings("unchecked")
        CompletableFuture<Void>[] reload = new CompletableFuture[1];
        int[] at = {0};
        int[] waited = {0};
        // First the spots' land is forceloaded and waited for; then the mod alone is measured; then each pack in turn.
        for (BlockPos spot : spots) {
            run(level, "forceload add " + (spot.getX() - 80) + " " + (spot.getZ() - 80) + " " + (spot.getX() + 80) + " "
                    + (spot.getZ() + 80));
        }
        helper.onEachTick(() -> {
            waited[0]++;
            if (at[0] == 0) {
                if (spots.stream().allMatch(spot -> loaded(level, spot))) {
                    measure(helper, level, "mod", spots.get(0), out);
                    reload[0] = enable(server, Path.of(packs), PHASES.get(0));
                    at[0] = 1;
                } else if (waited[0] > 2400) {
                    helper.fail("the village spots' land never loaded");
                }
                return;
            }
            if (at[0] > PHASES.size() || !reload[0].isDone()) {
                return;
            }
            Phase phase = PHASES.get(at[0] - 1);
            out.put(phase.state() + ".reload", reload[0].isCompletedExceptionally() ? "failed" : "done");
            out.put(phase.state() + ".selected", List.copyOf(server.getPackRepository().getSelectedIds()));
            if (phase.full()) {
                measure(helper, level, phase.state(), spots.get(phase.state().equals("datapack") ? 1 : 2), out);
            } else {
                measureBriefly(level, phase.state(), out);
            }
            if (at[0] < PHASES.size()) {
                reload[0] = enable(server, Path.of(packs), PHASES.get(at[0]));
            } else {
                write(out);
            }
            at[0]++;
        });
        helper.succeedWhen(() -> helper.assertTrue(at[0] > PHASES.size(), "waiting at state " + at[0]));
    }

    // ---------------------------------------------------------------------------------------------------------------
    // One state
    // ---------------------------------------------------------------------------------------------------------------

    private static void measure(GameTestHelper helper, ServerLevel level, String state, BlockPos spot, Map<String, Object> out) {
        MinecraftServer server = level.getServer();
        String p = state + ".";
        if (state.equals("mod")) {
            out.put("mod.selected", List.copyOf(server.getPackRepository().getSelectedIds()));
        }
        // S5 tags, and G3 a pack's tag over the mod's own.
        for (String tag : List.of("minecraft:dirt", "minecraft:sand", "minecraft:wool", "minecraft:flowers",
                "msm_change_probe:probe", "msm_change_probe:probe_replaced")) {
            out.put(p + "tag." + tag, members(tag));
        }
        // S6 taken out by a filter, S11 replaced, G1 the mod's own replaced, G5 the mod's own taken out, G7, G9, S13.
        for (String recipe : List.of("minecraft:ladder", "minecraft:bowl", "minecraft:flint_and_steel", "minecraft:fishing_rod",
                "minecraft:compass", "minecraft:clock", "msm_change_probe:probe_recipe", "msm_change_probe:probe_hidden",
                "msm_probe_g7:commented", "msm_probe_g9:old", "msm_probe_g9:new", "msm_probe_broken:ok")) {
            out.put(p + "recipe." + recipe, recipe(server, recipe));
            out.put(p + "book." + recipe, book(level, recipe));
        }
        out.put(p + "craft.dirt", craft(level, Items.DIRT));
        out.put(p + "craft.gravel", craft(level, Items.GRAVEL));
        out.put(p + "craft.sand_dirt", craft(level, Items.SAND, Items.DIRT));
        for (String advancement : List.of("minecraft:story/cure_zombie_villager", "minecraft:nether/fast_travel",
                "minecraft:story/mine_stone", "minecraft:story/upgrade_tools", "minecraft:recipes/tools/flint_and_steel", "minecraft:recipes/tools/fishing_rod",
                "minecraft:recipes/tools/clock")) {
            AdvancementNode node = server.getAdvancements().tree().get(Identifier.parse(advancement));
            out.put(p + "advancement." + advancement, node == null ? "absent" : "children " + count(node.children()));
        }
        out.put(p + "advancements", server.getAdvancements().getAllAdvancements().size());
        for (String table : List.of("minecraft:blocks/dirt", "minecraft:blocks/sand", "minecraft:blocks/gravel",
                "msm_change_probe:probe_table")) {
            LootTable loot = server.reloadableRegistries().getLootTable(ResourceKey.create(Registries.LOOT_TABLE, Identifier.parse(table)));
            out.put(p + "loot." + table, loot == LootTable.EMPTY ? "empty" : "a table");
        }
        out.put(p + "roll.msm_change_probe:probe_table", ids(server.reloadableRegistries()
                .getLootTable(ResourceKey.create(Registries.LOOT_TABLE, Identifier.parse("msm_change_probe:probe_table")))
                .getRandomItems(new LootParams.Builder(level).create(LootContextParamSets.EMPTY))));
        BlockPos dropAt = helper.absolutePos(new BlockPos(1, 1, 1));
        for (Block block : List.of(Blocks.DIRT, Blocks.SAND, Blocks.GRAVEL)) {
            out.put(p + "drops." + BuiltInRegistries.BLOCK.getKey(block), ids(Block.getDrops(block.defaultBlockState(), level, dropAt, null, null, ItemStack.EMPTY)));
        }
        // S8 the structure template at Minecraft's path, read and placed by a new village.
        for (String name : TOWN_CENTRE_NAMES) {
            Optional<StructureTemplate> template = level.getStructureTemplateManager().get(Identifier.parse(TOWN_CENTRES + name));
            out.put(p + "template." + name, template.map(t -> t.getSize().toShortString()).orElse("absent"));
        }
        int top = level.getHeight(net.minecraft.world.level.levelgen.Heightmap.Types.WORLD_SURFACE, spot.getX(), spot.getZ());
        out.put(p + "village.place", run(level, "place structure minecraft:village_plains " + spot.getX() + " " + top + " " + spot.getZ()));
        out.put(p + "village.blocks", markers(level, spot, SCAN));
        BlockPos templateSpot = spot.offset(48, 0, 48);
        int templateTop = level.getHeight(net.minecraft.world.level.levelgen.Heightmap.Types.WORLD_SURFACE, templateSpot.getX(), templateSpot.getZ());
        out.put(p + "template.place", run(level, "place template " + TOWN_CENTRES + TOWN_CENTRE_NAMES.get(0) + " " + templateSpot.getX() + " "
                + templateTop + " " + templateSpot.getZ()));
        out.put(p + "template.blocks", markers(level, templateSpot, 4));
        // S9 the End's dimension type and noise settings, as the level uses them.
        ServerLevel end = server.getLevel(Level.END);
        if (end != null) {
            DimensionType type = end.dimensionType();
            out.put(p + "end.min_y", type.minY());
            out.put(p + "end.height", type.height());
            out.put(p + "end.sea_level", end.getChunkSource().getGenerator().getSeaLevel());
        }
        out.put(p + "noise.end.sea_level", server.registryAccess().lookupOrThrow(Registries.NOISE_SETTINGS)
                .getValue(NoiseGeneratorSettings.END).seaLevel());
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("[msm_change_probe] {} = {}", entry.getKey(), entry.getValue());
            }
        }
    }

    /** A few readings for a pack that may not load. */
    private static void measureBriefly(ServerLevel level, String state, Map<String, Object> out) {
        MinecraftServer server = level.getServer();
        String p = state + ".";
        for (String recipe : List.of("minecraft:compass", "minecraft:clock", "minecraft:bowl", "msm_probe_g7:commented",
                "msm_probe_broken:ok")) {
            out.put(p + "recipe." + recipe, recipe(server, recipe));
        }
        out.put(p + "tag.minecraft:flowers", members("minecraft:flowers"));
        out.put(p + "tag.minecraft:dirt", members("minecraft:dirt"));
        for (String advancement : List.of("minecraft:story/mine_stone", "minecraft:story/upgrade_tools", "minecraft:recipes/tools/clock")) {
            AdvancementNode node = server.getAdvancements().tree().get(Identifier.parse(advancement));
            out.put(p + "advancement." + advancement, node == null ? "absent" : "children " + count(node.children()));
        }
        out.put(p + "advancements", server.getAdvancements().getAllAdvancements().size());
        out.put(p + "drops.minecraft:gravel", ids(Block.getDrops(Blocks.GRAVEL.defaultBlockState(), level, BlockPos.ZERO, null, null,
                ItemStack.EMPTY)));
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("[msm_change_probe] {} = {}", entry.getKey(), entry.getValue());
            }
        }
    }

    /** Copies the phase's folder into the world's data pack folder and enables it with a reload. */
    private static CompletableFuture<Void> enable(MinecraftServer server, Path packs, Phase phase) {
        String name = phase.pack();
        Path folder = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(name);
        copyTree(packs.resolve(phase.folder()), folder);
        PackRepository repository = server.getPackRepository();
        repository.reload();
        String id = "file/" + name;
        if (!repository.isAvailable(id)) {
            throw new IllegalStateException("the data pack " + id + " is not available after copying it to " + folder
                    + "; available: " + repository.getAvailableIds());
        }
        Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
        selected.add(id);
        LOGGER.info("[msm_change_probe] enabling {} over {}", id, repository.getSelectedIds());
        return server.reloadResources(selected);
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Readings
    // ---------------------------------------------------------------------------------------------------------------

    private static List<String> members(String tag) {
        TagKey<Block> key = TagKey.create(Registries.BLOCK, Identifier.parse(tag));
        Set<String> names = new TreeSet<>();
        for (Holder<Block> holder : BuiltInRegistries.BLOCK.getTagOrEmpty(key)) {
            names.add(holder.getRegisteredName());
        }
        // Long tags are summed up: Minecraft's own members as a count, the probe's blocks by name.
        if (names.size() > 6) {
            List<String> summary = new ArrayList<>();
            for (String name : names) {
                if (PROBE_BLOCKS.contains(name)) {
                    summary.add(name);
                }
            }
            summary.add((names.size() - summary.size()) + " more");
            return summary;
        }
        return List.copyOf(names);
    }

    private static final Set<String> PROBE_BLOCKS = Set.of("minecraft:gold_block", "minecraft:diamond_block", "minecraft:lapis_block",
            "minecraft:emerald_block", "minecraft:coal_block", "minecraft:stone", "minecraft:cobblestone", "minecraft:andesite",
            "minecraft:dirt", "minecraft:sand", "minecraft:white_wool");

    private static String recipe(MinecraftServer server, String id) {
        ResourceKey<Recipe<?>> key = ResourceKey.create(Registries.RECIPE, Identifier.parse(id));
        return server.getRecipeManager().byKey(key).map(holder -> "present").orElse("absent");
    }

    /** What the recipe book shows for the recipe: its displays' results. */
    private static List<String> book(ServerLevel level, String id) {
        ResourceKey<Recipe<?>> key = ResourceKey.create(Registries.RECIPE, Identifier.parse(id));
        List<String> results = new ArrayList<>();
        level.getServer().getRecipeManager().listDisplaysForRecipe(key,
                entry -> results.addAll(ids(entry.resultItems(SlotDisplayContext.fromLevel(level)))));
        return results;
    }

    /** The crafting table's answer for these items in one row: the recipe's id and what it makes. */
    private static String craft(ServerLevel level, net.minecraft.world.item.Item... items) {
        List<ItemStack> stacks = new ArrayList<>();
        for (net.minecraft.world.item.Item item : items) {
            stacks.add(new ItemStack(item));
        }
        CraftingInput input = CraftingInput.of(items.length, 1, stacks);
        return level.getServer().getRecipeManager().getRecipeFor(RecipeType.CRAFTING, input, level)
                .map(holder -> holder.id().identifier() + " makes " + BuiltInRegistries.ITEM.getKey(holder.value().assemble(input).getItem()))
                .orElse("nothing");
    }

    private static List<String> ids(List<ItemStack> stacks) {
        List<String> names = new ArrayList<>();
        for (ItemStack stack : stacks) {
            names.add(stack.getCount() + " " + BuiltInRegistries.ITEM.getKey(stack.getItem()));
        }
        return names;
    }

    private static int count(Iterable<?> things) {
        int n = 0;
        for (Object ignored : things) {
            n++;
        }
        return n;
    }

    /**
     * The probe's marker blocks around a village spot (the mod's lodestone and the data pack's crying obsidian), counted
     * within {@code reach} blocks either way, at every height.
     */
    private static Map<String, Integer> markers(ServerLevel level, BlockPos spot, int reach) {
        Map<String, Integer> found = new TreeMap<>();
        found.put("minecraft:lodestone", 0);
        found.put("minecraft:crying_obsidian", 0);
        BlockPos.MutableBlockPos at = new BlockPos.MutableBlockPos();
        for (int x = -reach; x <= reach; x++) {
            for (int z = -reach; z <= reach; z++) {
                for (int y = level.getMinY(); y < level.getMaxY(); y++) {
                    at.set(spot.getX() + x, y, spot.getZ() + z);
                    BlockState state = level.getBlockState(at);
                    String name = BuiltInRegistries.BLOCK.getKey(state.getBlock()).toString();
                    if (found.containsKey(name)) {
                        found.merge(name, 1, Integer::sum);
                    }
                }
            }
        }
        return found;
    }

    private static boolean loaded(ServerLevel level, BlockPos spot) {
        for (int x = -80; x <= 80; x += 16) {
            for (int z = -80; z <= 80; z += 16) {
                if (!level.hasChunk((spot.getX() + x) >> 4, (spot.getZ() + z) >> 4)) {
                    return false;
                }
            }
        }
        return true;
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

    private static void write(Map<String, Object> out) {
        String file = System.getenv(OUT_ENV);
        Gson gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
        String json = gson.toJson(out) + "\n";
        if (file == null || file.isBlank()) {
            LOGGER.info("[msm_change_probe] {} is not set; the readings:\n{}", OUT_ENV, json);
            return;
        }
        try {
            Files.writeString(Path.of(file), json, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        LOGGER.info("[msm_change_probe] wrote {} readings to {}", out.size(), file);
    }

    private static void copyTree(Path from, Path to) {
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
