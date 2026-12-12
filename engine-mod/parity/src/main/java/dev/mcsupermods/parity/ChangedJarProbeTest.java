package dev.mcsupermods.parity;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import java.nio.file.Path;
import java.security.CodeSource;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import net.fabricmc.api.DedicatedServerModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.ModContainer;
import net.minecraft.advancements.AdvancementNode;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.tags.TagKey;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.display.SlotDisplayContext;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSets;

/**
 * The B1341 spike's probe (ADR 0151 R2; answers in {@code docs/reference/spikes/b1341/README.md}): what the game does
 * with a changed copy of a mod's jar, written from the original's entries as stored. The mod under test is
 * {@code msm_changed_jar_probe} ({@code fixtures/changed-jar-probe}, MSM's own files and code: a class of its own, a
 * Mixin of MSM's, two nested mods), in one of its variants; the readings are taken through the game's public methods
 * only (Fabric Loader's mod list, the recipe manager and the recipe book's displays, loot tables rolled, tags' members,
 * the advancement tree, a class's code source; on the client the language, the block atlas and the block state models'
 * particle pictures).
 *
 * <p>Three routes, each doing nothing without {@value #PACKS_ENV}, so no other parity run is touched:
 *
 * <ul>
 *   <li>the GameTest {@code changed_jar_probe_test_probe} ({@value #STAGE_ENV} {@code gametest}), run by
 *       {@code tools/run-fabric-server --gametest-filter msm_parity_tests:changed_jar_probe_test_*} on the changed
 *       copy: it measures the copy ({@code changed.*}), then enables the add-on's data pack above it with a reload as
 *       {@code /datapack enable} does ({@code addon.*}, CJ7);
 *   <li>{@link #onInitializeServer}, the parity mod's {@code server} entry point ({@value #STAGE_ENV} {@code start}):
 *       on a plain dedicated server, measures at the end of the first tick ({@code start.*}), once the probe mod's
 *       Mixin has run;
 *   <li>{@link ChangedJarProbeClientGameTest}, a client GameTest ({@value #CLIENT_STAGE_ENV} {@code mods} or
 *       {@code addon}): the pictures, models, block states and language lines of the variant in {@code run/mods/},
 *       then, for {@code addon}, with the add-on's resource pack selected above it.
 * </ul>
 *
 * <p>Every reading goes to the JSON file named by {@value #OUT_ENV}; {@code fixtures/changed-jar-probe/probe.ts}
 * compares the readings with the spike's measured answers.
 */
public class ChangedJarProbeTest implements DedicatedServerModInitializer {
    static final String PACKS_ENV = "MSM_CHANGED_JAR_PROBE_PACKS";
    static final String OUT_ENV = "MSM_CHANGED_JAR_PROBE_OUT";
    static final String STAGE_ENV = "MSM_CHANGED_JAR_PROBE_STAGE";
    static final String CLIENT_STAGE_ENV = "MSM_CHANGED_JAR_PROBE_CLIENT_STAGE";
    static final String LOG = "[msm_changed_jar_probe]";
    static final String NS = "msm_changed_jar_probe";
    private static final String ARENA = "msm_parity_tests:arena";
    private static final String ADDON = "msm_changed_jar_probe_addon";
    private static final List<String> NESTED = List.of(NS + "_stored", NS + "_deflated");
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();

    @GameTest(structure = ARENA, maxTicks = 2400)
    public void probe(GameTestHelper helper) {
        String packs = System.getenv(PACKS_ENV);
        if (packs == null || packs.isBlank() || !"gametest".equals(System.getenv(STAGE_ENV))) {
            LOGGER.info("{} {} is not set or the stage is not gametest: nothing measured", LOG, PACKS_ENV);
            helper.succeed();
            return;
        }
        ServerLevel level = helper.getLevel();
        MinecraftServer server = level.getServer();
        Map<String, Object> out = new TreeMap<>();
        measure(level, "changed", out);
        // CJ7: the add-on's data pack above the changed copy, enabled with a reload.
        Path folder = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(ADDON);
        ModOverrideProbeTest.copyTree(Path.of(packs).resolve("addon-data"), folder);
        PackRepository repository = server.getPackRepository();
        repository.reload();
        Pack pack = repository.getPack("file/" + ADDON);
        out.put("addon.listed", pack == null ? "no" : "yes");
        Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
        selected.add("file/" + ADDON);
        CompletableFuture<Void> reload = server.reloadResources(selected);
        AtomicBoolean done = new AtomicBoolean();
        helper.onEachTick(() -> {
            if (done.get() || !reload.isDone()) {
                return;
            }
            done.set(true);
            out.put("addon.reload", reload.isCompletedExceptionally() ? "failed" : "done");
            out.put("addon.selected", ModOverrideProbeTest.selected(server.getPackRepository().getSelectedIds()));
            measure(level, "addon", out);
            write(out);
        });
        helper.succeedWhen(() -> helper.assertTrue(done.get(), "waiting for the add-on's reload"));
    }

    /** The plain dedicated server route: measures at the end of the first tick, then {@code probe.ts} stops the server. */
    @Override
    public void onInitializeServer() {
        if (System.getenv(PACKS_ENV) == null || !"start".equals(System.getenv(STAGE_ENV))) {
            return;
        }
        AtomicBoolean done = new AtomicBoolean();
        ServerTickEvents.END_SERVER_TICK.register(server -> {
            if (done.getAndSet(true)) {
                return;
            }
            Map<String, Object> out = new TreeMap<>();
            out.put("start.selected", ModOverrideProbeTest.selected(server.getPackRepository().getSelectedIds()));
            measure(server.overworld(), "start", out);
            write(out);
        });
    }

    // ---------------------------------------------------------------------------------------------------------------
    // The server's readings
    // ---------------------------------------------------------------------------------------------------------------

    static void measure(ServerLevel level, String state, Map<String, Object> out) {
        MinecraftServer server = level.getServer();
        String p = state + ".";
        // CJ8 and CJ10: the mod, its nested mods, its class and its Mixin.
        out.put(p + "mod." + NS, version(NS));
        for (String nested : NESTED) {
            out.put(p + "mod." + nested, version(nested));
            out.put(p + "recipe." + nested + ":nested", recipe(level, nested + ":nested"));
        }
        out.put(p + "class.init", property("msm.changed_jar_probe.init"));
        out.put(p + "class.mixin", property("msm.changed_jar_probe.mixin"));
        out.put(p + "class.signers", signers("dev.mcsupermods.changedjarprobe.ProbeInit"));
        // CJ2: a replaced recipe and loot table.
        out.put(p + "recipe." + NS + ":probe_recipe", recipe(level, NS + ":probe_recipe"));
        out.put(p + "loot." + NS + ":probe_table", loot(level, NS + ":probe_table"));
        // CJ3: a tag written whole (with an addition and an entry taken out).
        out.put(p + "tag.block." + NS + ":probe", members(NS + ":probe"));
        // CJ5: a recipe taken out with its recipe advancement, and (in its own variant) without it.
        for (String id : List.of("probe_removed", "probe_removed_alone")) {
            out.put(p + "recipe." + NS + ":" + id, recipe(level, NS + ":" + id));
            AdvancementNode node = server.getAdvancements().tree().get(Identifier.parse(NS + ":recipes/misc/" + id));
            out.put(p + "advancement." + NS + ":recipes/misc/" + id, node == null ? "absent" : "present");
        }
        // CJ6: a filter in the jar's own pack.mcmeta over its own loot table and over Minecraft's.
        out.put(p + "loot." + NS + ":probe_filtered", loot(level, NS + ":probe_filtered"));
        out.put(p + "loot.minecraft:blocks/calcite", loot(level, "minecraft:blocks/calcite"));
        for (Map.Entry<String, Object> entry : out.entrySet()) {
            if (entry.getKey().startsWith(p)) {
                LOGGER.info("{} {} = {}", LOG, entry.getKey(), entry.getValue());
            }
        }
    }

    private static String version(String id) {
        return FabricLoader.getInstance().getModContainer(id).map(ModContainer::getMetadata)
                .map(metadata -> "loaded " + metadata.getVersion().getFriendlyString()).orElse("not loaded");
    }

    private static String property(String name) {
        String value = System.getProperty(name);
        return value == null ? "not set" : value;
    }

    /** How many signers the class's code source names (the class loader's view of a signed jar). */
    private static String signers(String name) {
        try {
            Class<?> type = Class.forName(name, false, ChangedJarProbeTest.class.getClassLoader());
            CodeSource source = type.getProtectionDomain().getCodeSource();
            if (source == null) {
                return "no code source";
            }
            return (source.getCodeSigners() == null ? 0 : source.getCodeSigners().length) + " signer(s)";
        } catch (ClassNotFoundException | LinkageError e) {
            return "not loaded: " + e.getClass().getSimpleName();
        }
    }

    private static List<String> members(String tag) {
        TagKey<Block> key = TagKey.create(Registries.BLOCK, Identifier.parse(tag));
        Set<String> names = new TreeSet<>();
        for (Holder<Block> holder : BuiltInRegistries.BLOCK.getTagOrEmpty(key)) {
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

    /** The loot table: empty (missing or filtered), or what one roll gives. */
    private static String loot(ServerLevel level, String id) {
        LootTable table = level.getServer().reloadableRegistries().getLootTable(ResourceKey.create(Registries.LOOT_TABLE, Identifier.parse(id)));
        if (table == LootTable.EMPTY) {
            return "empty";
        }
        return "gives " + String.join(", ", ids(table.getRandomItems(new LootParams.Builder(level).create(LootContextParamSets.EMPTY))));
    }

    private static List<String> ids(List<ItemStack> stacks) {
        List<String> names = new ArrayList<>();
        for (ItemStack stack : stacks) {
            names.add(stack.getCount() + " " + BuiltInRegistries.ITEM.getKey(stack.getItem()));
        }
        return names;
    }

    static void write(Map<String, Object> out) {
        String file = System.getenv(OUT_ENV);
        Gson gson = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();
        String json = gson.toJson(out) + "\n";
        if (file == null || file.isBlank()) {
            LOGGER.info("{} {} is not set; the readings:\n{}", LOG, OUT_ENV, json);
            return;
        }
        ModOverrideProbeTest.writeString(Path.of(file), json);
        LOGGER.info("{} wrote {} readings to {}", LOG, out.size(), file);
    }
}
