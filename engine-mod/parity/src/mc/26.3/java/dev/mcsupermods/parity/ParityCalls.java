package dev.mcsupermods.parity;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import net.minecraft.advancements.AdvancementNode;
import net.minecraft.advancements.DisplayInfo;
import net.minecraft.core.BlockPos;
import net.minecraft.world.item.equipment.Equippable;
import net.minecraft.network.chat.Component;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket;
import net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket;
import net.minecraft.network.protocol.game.ServerboundAttackPacket;
import net.minecraft.network.protocol.game.ServerboundInteractPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.bossevents.CustomBossEvent;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.FilteredText;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Bucketable;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.component.BundleContents;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.item.crafting.BrewingInput;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeInput;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.level.block.entity.SignText;
import net.minecraft.world.level.block.entity.SignTextSlot;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.levelgen.structure.templatesystem.StructureTemplate;
import net.minecraft.world.level.levelgen.structure.templatesystem.StructureTemplateManager;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.scores.PlayerTeam;

/**
 * Version seam of the parity GameTests (ADR 0038 D2, ADR 0158 D8; B1383): the game's calls the tests make whose names or
 * shapes differ between versions, each in the shape of 26.x. 1.21.11's copy makes the same calls in its own shape.
 */
final class ParityCalls {
    private ParityCalls() {}

    /** Whether a project fluid registers a {@code flowing_} fluid beside its source: a source and a flowing_ fluid per liquid. */
    static final boolean FLOWING_FLUIDS = true;

    /** The chunk status after the noise, surface and carvers steps. */
    static final ChunkStatus TERRAIN = ChunkStatus.TERRAIN;

    /** The command tags of {@code entity} ({@code /tag}). */
    static Set<String> entityTags(Entity entity) {
        return entity.entityTags();
    }

    /** {@code player} uses {@code hand} on {@code target}, hitting it at {@code at}. */
    static InteractionResult interactOn(Player player, Entity target, InteractionHand hand, Vec3 at) {
        return player.interactOn(target, hand, at);
    }

    /** {@code player} clicks {@code slot} of {@code menu} with {@code button} as {@code click}. */
    static void click(AbstractContainerMenu menu, int slot, int button, ParityClick click, Player player) {
        menu.clicked(slot, button, switch (click) {
            case PICKUP -> ContainerInput.PICKUP;
            case QUICK_MOVE -> ContainerInput.QUICK_MOVE;
            case SWAP -> ContainerInput.SWAP;
            case THROW -> ContainerInput.THROW;
        }, player);
    }

    /** The packed key of the chunk at chunk coordinates {@code x}, {@code z}. */
    static long chunkKey(int x, int z) {
        return ChunkPos.pack(x, z);
    }

    /** The packed key of the chunk holding {@code pos}. */
    static long chunkKey(BlockPos pos) {
        return ChunkPos.pack(pos);
    }

    /** The packed key of {@code pos}. */
    static long chunkKey(ChunkPos pos) {
        return pos.pack();
    }

    /** The chunk of a packed key. */
    static ChunkPos chunkPos(long key) {
        return ChunkPos.unpack(key);
    }

    /** The chunk holding {@code pos}. */
    static ChunkPos chunkPos(BlockPos pos) {
        return ChunkPos.containing(pos);
    }

    static int chunkX(ChunkPos pos) {
        return pos.x();
    }

    static int chunkZ(ChunkPos pos) {
        return pos.z();
    }

    /** A particle packet as the tests read it. */
    static ParticleSeen particle(ClientboundLevelParticlesPacket p) {
        return new ParticleSeen(p.particle(), p.overrideLimiter(), p.x(), p.y(), p.z(), p.xDist(), p.yDist(), p.zDist(),
                p.xMaxSpeed(), p.count());
    }

    /** A mock server player in the test's level, in {@code mode}. */
    static ServerPlayer mockServerPlayer(GameTestHelper helper, GameType mode) {
        return (ServerPlayer) helper.makeMockServerPlayer(mode);
    }

    /** How much light {@code state} takes away. */
    static int lightDampening(BlockState state) {
        return state.getLightDampening();
    }

    /** Whether {@code state} at {@code pos} blocks the view (suffocation overlay). */
    static boolean isViewBlocking(BlockState state, BlockGetter level, BlockPos pos) {
        return state.isViewBlocking(level, pos, new AABB(pos));
    }

    /** A team's colour by its serialised name, or {@code none}. */
    static String teamColour(PlayerTeam team) {
        return team.getColor().map(c -> c.getSerializedName()).orElse("none");
    }

    static int bossBarValue(CustomBossEvent bar) {
        return bar.value();
    }

    static int bossBarMax(CustomBossEvent bar) {
        return bar.max();
    }

    /** Unwaxed copper block. */
    static Block copper() {
        return Blocks.COPPER_BLOCK.weathering().unaffected();
    }

    /** Exposed copper block. */
    static Block exposedCopper() {
        return Blocks.COPPER_BLOCK.weathering().exposed();
    }

    static Item redDye() {
        return Items.DYE.red();
    }

    static Block redBed() {
        return Blocks.BED.red();
    }

    /** Copies of the items stored contents hold, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return contents.nonEmptyItemCopyStream();
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopies();
    }

    /** {@code player} writes {@code lines} on the front of {@code sign}. */
    static void writeFrontText(SignBlockEntity sign, Player player, List<FilteredText> lines) {
        sign.updateSignText(player, SignTextSlot.FRONT, lines);
    }

    /** The front text of {@code sign}. */
    static SignText frontText(SignBlockEntity sign) {
        return sign.getText(SignTextSlot.FRONT);
    }

    /** Whether an entity of {@code type} can wear {@code equippable}. */
    static boolean canBeEquippedBy(Equippable equippable, EntityType<?> type) {
        return equippable.canBeEquippedBy(BuiltInRegistries.ENTITY_TYPE.wrapAsHolder(type));
    }

    /** Line {@code line} (from 0) of the front of {@code sign}, unfiltered. */
    static Component frontLine(SignBlockEntity sign, int line) {
        return sign.getText(SignTextSlot.FRONT).getMessages(false).get(line);
    }

    /** A fixture's command as this version reads it: 26.x keys an inline predicate by {@code type}, as the fixtures write it. */
    static String command(String command) {
        return command;
    }

    /** The level's time of day in ticks, before taking the day's length off. */
    static long dayTicks(ServerLevel level) {
        return level.dimensionType().defaultClock().isPresent() ? level.getDefaultClockTime() : level.getOverworldClockTime();
    }

    /** Whether it rains on the server. */
    static boolean isRaining(MinecraftServer server) {
        return server.getWeatherData().isRaining();
    }

    /** The ticks of clear weather left. */
    static int clearWeatherTime(MinecraftServer server) {
        return server.getWeatherData().getClearWeatherTime();
    }

    /** {@code /weather}: clear and rain times, raining, thundering. */
    static void setWeather(MinecraftServer server, int clear, int rain, boolean raining, boolean thundering) {
        server.setWeatherParameters(clear, rain, raining, thundering);
    }

    /** The level's structure templates. */
    static StructureTemplateManager templates(ServerLevel level) {
        return level.getStructureTemplateManager();
    }

    /** The result {@code recipe} makes from {@code input}. */
    static <I extends RecipeInput> ItemStack assemble(Recipe<I> recipe, I input, ServerLevel level) {
        return recipe.assemble(input);
    }

    /** Whether the spawn egg {@code stack} spawns {@code type}. */
    static boolean spawnsEntity(ItemStack stack, EntityType<?> type) {
        return SpawnEggItem.spawnsEntity(stack, type);
    }

    /** The creature spawns of {@code biome}, as Fabric's {@code BiomeModifications.addSpawn} writes them. */
    static List<NaturalSpawn> creatureSpawns(Biome biome) {
        MobSpawnSettings spawns = biome.getAttributes().applyModifier(EnvironmentAttributes.NATURAL_MOB_SPAWNS,
                EnvironmentAttributes.NATURAL_MOB_SPAWNS.defaultValue());
        return spawns.getMobsInCategory(MobCategory.CREATURE).unwrap().stream().map(w -> new NaturalSpawn(w.value().type(),
                w.weight(), w.value().count().minInclusive(), w.value().count().maxInclusive())).toList();
    }

    /**
     * What a client answers to a teleport: on 26.x one packet, the acceptance with the position it now stands at, which the
     * server takes as a move (its chunk tickets follow the player).
     */
    static void answerTeleport(ClientboundPlayerPositionPacket p, ServerPlayer player) {
        player.connection.handleAcceptTeleportPacket(new ServerboundAcceptTeleportationPacket(p.id(), player.getX(), player.getY(),
                player.getZ(), player.getYRot(), player.getXRot()));
    }

    /** {@code player} hits {@code target}, as a left click on it does. */
    static void attack(ServerPlayer player, Entity target) {
        player.connection.handleAttack(new ServerboundAttackPacket(target.getId()));
    }

    /** {@code player} uses {@code target} with the main hand, as a right click on it does. */
    static void interact(ServerPlayer player, Entity target) {
        player.connection.handleInteract(new ServerboundInteractPacket(target.getId(), InteractionHand.MAIN_HAND, Vec3.ZERO, false));
    }

    /** Whether {@code entity} can be caught in a bucket. */
    static boolean isBucketable(Entity entity) {
        return entity instanceof Bucketable;
    }

    /** Whether {@code entity} came out of a bucket. */
    static boolean fromBucket(Entity entity) {
        return ((Bucketable) entity).fromBucket();
    }

    /** The trade set of {@code job} at {@code level}. */
    static Identifier tradeSet(VillagerProfession job, int level) {
        return job.getTrades(level).identifier();
    }

    /** The output of the brewing recipe for {@code input} and {@code reagent}, or empty. */
    static Optional<ItemStack> brew(ServerLevel level, ItemStack input, Item reagent) {
        BrewingInput in = new BrewingInput(input, new ItemStack(reagent));
        return level.recipeAccess().getRecipeFor(RecipeType.BREWING, in, level).map(h -> h.value().assemble(in));
    }

    static BlockPos jigsawPos(StructureTemplate.JigsawBlockInfo jigsaw) {
        return jigsaw.pos();
    }

    static BlockState jigsawState(StructureTemplate.JigsawBlockInfo jigsaw) {
        return jigsaw.state();
    }

    /** The ids of the {@code minecraft:block_transformer} registry. */
    static Stream<Identifier> blockTransformers(RegistryAccess access) {
        return access.lookupOrThrow(Registries.BLOCK_TRANSFORMER).listElementIds().map(ResourceKey::identifier);
    }

    /** An advancement's frame by its serialised name. */
    static String frame(DisplayInfo display) {
        return display.type().getSerializedName();
    }

    static boolean hidden(DisplayInfo display) {
        return display.hidden();
    }

    /** The column of an advancement in its tab. */
    static float column(AdvancementNode node) {
        return node.x();
    }
}
