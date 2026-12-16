package dev.msmspike;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileSystem;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.stream.Stream;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.FunctionGameTestInstance;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.gametest.framework.TestData;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Rarity;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.BlockHitResult;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.ModList;
import net.neoforged.fml.common.Mod;
import net.neoforged.fml.event.lifecycle.FMLCommonSetupEvent;
import net.neoforged.fml.loading.FMLPaths;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.RegisterGameTestsEvent;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.registries.RegisterEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** B1400 scratch seam: the runtime's one-pass scan and registration on NeoForge, and five GameTests. Not committed. */
@Mod("msmspike")
public final class MsmSpike {
    static final Logger LOG = LoggerFactory.getLogger("msmspike");
    static final Map<String, String> SCANNED = new LinkedHashMap<>();
    static final List<String> REGISTERED = new ArrayList<>();
    static String firstRegisterEvent;
    static final Identifier ORE = Identifier.fromNamespaceAndPath("msm_spike", "glow_ore");
    static final Identifier SHARD = Identifier.fromNamespaceAndPath("msm_spike", "shard");

    public MsmSpike(IEventBus modBus) {
        long t0 = System.nanoTime();
        scanVisitor();
        scanPaths();
        LOG.info("[B1400] scan: {} msm/ file(s) in {} ms: {}", SCANNED.size(), (System.nanoTime() - t0) / 1_000_000, SCANNED.keySet());
        try {
            Registry.register(BuiltInRegistries.ITEM, Identifier.fromNamespaceAndPath("msmspike", "too_early"),
                    new Item(new Item.Properties().setId(ResourceKey.create(Registries.ITEM, Identifier.fromNamespaceAndPath("msmspike", "too_early")))));
            LOG.info("[B1400] constructor: Registry.register worked (registries open)");
        } catch (RuntimeException e) {
            LOG.info("[B1400] constructor: Registry.register refused: {}", e.toString());
        }
        try {
            Object r = Class.forName("org.mozilla.javascript.Context").getMethod("enter").invoke(null);
            LOG.info("[B1400] rhino: Context.enter gave {}", r.getClass().getName());
        } catch (Throwable e) {
            LOG.info("[B1400] rhino: not loadable: {}", e.toString());
        }
        modBus.addListener(RegisterEvent.class, MsmSpike::onRegister);
        modBus.addListener(RegisterGameTestsEvent.class, MsmSpike::onGameTests);
        modBus.addListener(FMLCommonSetupEvent.class, e -> LOG.info("[B1400] common setup: block {} item {} shard {}; frozen-time check done",
                BuiltInRegistries.BLOCK.containsKey(ORE), BuiltInRegistries.ITEM.containsKey(ORE), BuiltInRegistries.ITEM.containsKey(SHARD)));
        NeoForge.EVENT_BUS.addListener(ServerStartedEvent.class, MsmSpike::onServerStarted);
    }

    /** NeoForge 26.x way: JarContents.visitContent over every mod file. */
    static void scanVisitor() {
        for (var info : ModList.get().getModFiles()) {
            var file = info.getFile();
            try {
                file.getContents().visitContent("msm", (path, res) -> {
                    try {
                        SCANNED.put(file.getFileName() + "!" + path, new String(res.readAllBytes(), StandardCharsets.UTF_8));
                    } catch (IOException e) {
                        throw new RuntimeException(e);
                    }
                });
            } catch (RuntimeException e) {
                LOG.info("[B1400] visitContent failed on {}: {}", file.getFileName(), e.toString());
            }
            LOG.info("[B1400] mod file {} roots {}", file.getFileName(), file.getContents().getContentRoots());
        }
    }

    /** The Fabric runtime's way: a Path per mod and Files.walk; here from the content roots. */
    static void scanPaths() {
        int n = 0;
        for (var info : ModList.get().getModFiles()) {
            for (Path root : info.getFile().getContents().getContentRoots()) {
                try {
                    Path msm;
                    FileSystem fs = null;
                    if (Files.isDirectory(root)) msm = root.resolve("msm");
                    else {
                        fs = FileSystems.newFileSystem(root);
                        msm = fs.getPath("msm");
                    }
                    if (Files.isDirectory(msm)) {
                        try (Stream<Path> walk = Files.walk(msm)) {
                            n += (int) walk.filter(p -> p.toString().endsWith(".json")).count();
                        }
                    }
                    if (fs != null) fs.close();
                } catch (Exception e) {
                    LOG.info("[B1400] path scan failed on {}: {}", root, e.toString());
                }
            }
        }
        LOG.info("[B1400] path scan: {} json file(s) under msm/ through content roots", n);
    }

    static boolean once;

    static void onRegister(RegisterEvent e) {
        if (firstRegisterEvent == null) firstRegisterEvent = e.getRegistryKey().toString();
        if (once) return;
        once = true;
        long t0 = System.nanoTime();
        JsonObject ore = json("msm/msm_spike/block/glow_ore.json");
        JsonObject shard = json("msm/msm_spike/item/shard.json");
        JsonObject breakable = ore.getAsJsonObject("components").getAsJsonObject("msm:breakable");
        int light = ore.getAsJsonObject("components").getAsJsonObject("msm:light_emitter").get("level").getAsInt();
        ResourceKey<Block> bk = ResourceKey.create(Registries.BLOCK, ORE);
        BlockBehaviour.Properties props = BlockBehaviour.Properties.of().setId(bk).lightLevel(s -> light)
                .strength(breakable.get("hardness").getAsFloat(), breakable.get("resistance").getAsFloat());
        if (breakable.get("requires_tool").getAsBoolean()) props = props.requiresCorrectToolForDrops();
        try {
            Block block = Registry.register(BuiltInRegistries.BLOCK, ORE, new SpikeBlock(props));
            REGISTERED.add("block " + ORE);
            Registry.register(BuiltInRegistries.ITEM, ORE, new BlockItem(block,
                    new Item.Properties().setId(ResourceKey.create(Registries.ITEM, ORE)).useBlockDescriptionPrefix()));
            REGISTERED.add("item " + ORE);
            Registry.register(BuiltInRegistries.ITEM, SHARD, new Item(new Item.Properties().setId(ResourceKey.create(Registries.ITEM, SHARD))
                    .stacksTo(shard.get("max_stack_size").getAsInt()).rarity(Rarity.valueOf(shard.get("rarity").getAsString().toUpperCase()))));
            REGISTERED.add("item " + SHARD);
            for (String name : List.of("definitions_are_registered", "placed_block_has_light_and_hardness", "interaction_runs_event",
                    "mod_data_loads_without_pack_mcmeta", "registered_json_written", "snbt_structure_loads")) {
                Identifier id = Identifier.fromNamespaceAndPath("msmspike", name);
                Registry.register(BuiltInRegistries.TEST_FUNCTION, id, TESTS.get(name));
                REGISTERED.add("test_function " + id);
            }
            LOG.info("[B1400] one pass at the first RegisterEvent ({}) wrote {} entries in {} ms: {}", e.getRegistryKey(), REGISTERED.size(),
                    (System.nanoTime() - t0) / 1_000_000, REGISTERED);
        } catch (RuntimeException ex) {
            LOG.error("[B1400] one pass at the first RegisterEvent ({}) failed after {}", e.getRegistryKey(), REGISTERED, ex);
        }
    }

    static JsonObject json(String suffix) {
        return SCANNED.entrySet().stream().filter(en -> en.getKey().endsWith(suffix)).findFirst()
                .map(en -> JsonParser.parseString(en.getValue()).getAsJsonObject()).orElseThrow(() -> new IllegalStateException("not scanned: " + suffix));
    }

    static void onGameTests(RegisterGameTestsEvent e) {
        var env = e.registerEnvironment(Identifier.fromNamespaceAndPath("msmspike", "default"));
        for (String name : TESTS.keySet()) {
            Identifier id = Identifier.fromNamespaceAndPath("msmspike", name);
            Identifier structure = name.equals("snbt_structure_loads") ? Identifier.fromNamespaceAndPath("msmspike", "tiny")
                    : Identifier.withDefaultNamespace("empty");
            e.registerTest(id, new FunctionGameTestInstance(ResourceKey.create(Registries.TEST_FUNCTION, id),
                    new TestData<>(env, structure, 100, 0, true)));
        }
        LOG.info("[B1400] RegisterGameTestsEvent: {} test(s) registered", TESTS.size());
    }

    static void onServerStarted(ServerStartedEvent e) {
        Path dev = FMLPaths.GAMEDIR.get().resolve("msm-dev");
        try {
            Files.createDirectories(dev);
            Files.writeString(dev.resolve("registered.json"), "{\"registered\":" + REGISTERED.size() + "}");
            LOG.info("[B1400] server started; wrote {}; first RegisterEvent was {}", dev.resolve("registered.json"), firstRegisterEvent);
        } catch (IOException ex) {
            LOG.error("[B1400] could not write registered.json", ex);
        }
    }

    static final class SpikeBlock extends Block {
        SpikeBlock(BlockBehaviour.Properties p) {
            super(p);
        }

        @Override
        protected InteractionResult useWithoutItem(BlockState state, Level level, BlockPos pos, Player player, BlockHitResult hit) {
            player.getInventory().add(new ItemStack(BuiltInRegistries.ITEM.getValue(SHARD), 2));
            return InteractionResult.SUCCESS;
        }
    }

    static final Map<String, Consumer<GameTestHelper>> TESTS = new LinkedHashMap<>();

    static {
        TESTS.put("definitions_are_registered", SpikeTests::definitionsAreRegistered);
        TESTS.put("placed_block_has_light_and_hardness", SpikeTests::placedBlockHasLightAndHardness);
        TESTS.put("interaction_runs_event", SpikeTests::interactionRunsEvent);
        TESTS.put("mod_data_loads_without_pack_mcmeta", SpikeTests::modDataLoadsWithoutPackMcmeta);
        TESTS.put("registered_json_written", SpikeTests::registeredJsonWritten);
        TESTS.put("snbt_structure_loads", SpikeTests::snbtStructureLoads);
    }
}
