package dev.mcsupermods.parity;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import net.minecraft.ChatFormatting;
import net.minecraft.advancements.AdvancementNode;
import net.minecraft.advancements.DisplayInfo;
import net.minecraft.core.BlockPos;
import net.minecraft.world.item.equipment.Equippable;
import net.minecraft.network.chat.Component;
import net.minecraft.core.RegistryAccess;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket;
import net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket;
import net.minecraft.network.protocol.game.ServerboundInteractPacket;
import net.minecraft.network.protocol.game.ServerboundMovePlayerPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.bossevents.CustomBossEvent;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.FilteredText;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.animal.Bucketable;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.component.BundleContents;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeInput;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.level.block.entity.SignText;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.levelgen.structure.templatesystem.StructureTemplate;
import net.minecraft.world.level.levelgen.structure.templatesystem.StructureTemplateManager;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.scores.PlayerTeam;

/**
 * Version seam of the parity GameTests (ADR 0038 D2, ADR 0158 D8; B1383): the game's calls the tests make whose names or
 * shapes differ between versions, in the shape of 26.x, made here as 1.21.11 makes them. A call for a 26.x-only thing
 * (trade sets and brewing recipes as data) throws here: it serves only tests the left-out list leaves out.
 */
final class ParityCalls {
    private ParityCalls() {}

    /** Whether a project fluid registers a {@code flowing_} fluid beside its source: as on 26.3 (the runtime's MsmFlowingFluid seam). */
    static final boolean FLOWING_FLUIDS = true;

    /** The chunk status after the noise, surface and carvers steps. */
    static final ChunkStatus TERRAIN = ChunkStatus.CARVERS;

    /** The command tags of {@code entity} ({@code /tag}). */
    static Set<String> entityTags(Entity entity) {
        return entity.getTags();
    }

    /** {@code player} uses {@code hand} on {@code target}, hitting it at {@code at}. */
    static InteractionResult interactOn(Player player, Entity target, InteractionHand hand, Vec3 at) {
        return player.interactOn(target, hand);
    }

    /** {@code player} clicks {@code slot} of {@code menu} with {@code button} as {@code click}. */
    static void click(AbstractContainerMenu menu, int slot, int button, ParityClick click, Player player) {
        menu.clicked(slot, button, switch (click) {
            case PICKUP -> ClickType.PICKUP;
            case QUICK_MOVE -> ClickType.QUICK_MOVE;
            case SWAP -> ClickType.SWAP;
            case THROW -> ClickType.THROW;
        }, player);
    }

    /** The packed key of the chunk at chunk coordinates {@code x}, {@code z}. */
    static long chunkKey(int x, int z) {
        return ChunkPos.asLong(x, z);
    }

    /** The packed key of the chunk holding {@code pos}. */
    static long chunkKey(BlockPos pos) {
        return ChunkPos.asLong(pos);
    }

    /** The packed key of {@code pos}. */
    static long chunkKey(ChunkPos pos) {
        return pos.toLong();
    }

    /** The chunk of a packed key. */
    static ChunkPos chunkPos(long key) {
        return new ChunkPos(key);
    }

    /** The chunk holding {@code pos}. */
    static ChunkPos chunkPos(BlockPos pos) {
        return new ChunkPos(pos);
    }

    static int chunkX(ChunkPos pos) {
        return pos.x;
    }

    static int chunkZ(ChunkPos pos) {
        return pos.z;
    }

    /** A particle packet as the tests read it. */
    static ParticleSeen particle(ClientboundLevelParticlesPacket p) {
        return new ParticleSeen(p.getParticle(), p.isOverrideLimiter(), p.getX(), p.getY(), p.getZ(), p.getXDist(),
                p.getYDist(), p.getZDist(), p.getMaxSpeed(), p.getCount());
    }

    /** A mock server player in the test's level, in {@code mode}. */
    static ServerPlayer mockServerPlayer(GameTestHelper helper, GameType mode) {
        ServerPlayer player = helper.makeMockServerPlayerInLevel();
        player.setGameMode(mode);
        return player;
    }

    /** How much light {@code state} takes away. */
    static int lightDampening(BlockState state) {
        return state.getLightBlock();
    }

    /** Whether {@code state} at {@code pos} blocks the view (suffocation overlay). */
    static boolean isViewBlocking(BlockState state, BlockGetter level, BlockPos pos) {
        return state.isViewBlocking(level, pos);
    }

    /** A team's colour by its serialised name, or {@code none}. */
    static String teamColour(PlayerTeam team) {
        return team.getColor() == ChatFormatting.RESET ? "none" : team.getColor().getName();
    }

    static int bossBarValue(CustomBossEvent bar) {
        return bar.getValue();
    }

    static int bossBarMax(CustomBossEvent bar) {
        return bar.getMax();
    }

    /** Unwaxed copper block. */
    static Block copper() {
        return Blocks.COPPER_BLOCK;
    }

    /** Exposed copper block. */
    static Block exposedCopper() {
        return Blocks.EXPOSED_COPPER;
    }

    static Item redDye() {
        return Items.RED_DYE;
    }

    static Block redBed() {
        return Blocks.RED_BED;
    }

    /** Copies of the items stored contents hold, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return contents.nonEmptyStream().map(ItemStack::copy);
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopyStream();
    }

    /** {@code player} writes {@code lines} on the front of {@code sign}. */
    static void writeFrontText(SignBlockEntity sign, Player player, List<FilteredText> lines) {
        sign.updateSignText(player, true, lines);
    }

    /** The front text of {@code sign}. */
    static SignText frontText(SignBlockEntity sign) {
        return sign.getText(true);
    }

    /** Whether an entity of {@code type} can wear {@code equippable}. */
    static boolean canBeEquippedBy(Equippable equippable, EntityType<?> type) {
        return equippable.canBeEquippedBy(type);
    }

    /** Line {@code line} (from 0) of the front of {@code sign}, unfiltered. */
    static Component frontLine(SignBlockEntity sign, int line) {
        return sign.getText(true).getMessages(false)[line];
    }

    /** A fixture's command as this version reads it: 1.21.11 keys an inline predicate by {@code condition}, where the fixtures write 26.x's {@code type}. */
    static String command(String command) {
        return command.replace("predicate {type:", "predicate {condition:");
    }

    /** The level's time of day in ticks, before taking the day's length off. */
    static long dayTicks(ServerLevel level) {
        return level.getDayTime();
    }

    /** Whether it rains on the server. */
    static boolean isRaining(MinecraftServer server) {
        return server.getWorldData().overworldData().isRaining();
    }

    /** The ticks of clear weather left. */
    static int clearWeatherTime(MinecraftServer server) {
        return server.getWorldData().overworldData().getClearWeatherTime();
    }

    /** {@code /weather}: clear and rain times, raining, thundering. */
    static void setWeather(MinecraftServer server, int clear, int rain, boolean raining, boolean thundering) {
        server.overworld().setWeatherParameters(clear, rain, raining, thundering);
    }

    /** The level's structure templates. */
    static StructureTemplateManager templates(ServerLevel level) {
        return level.getStructureManager();
    }

    /** The result {@code recipe} makes from {@code input}. */
    static <I extends RecipeInput> ItemStack assemble(Recipe<I> recipe, I input, ServerLevel level) {
        return recipe.assemble(input, level.registryAccess());
    }

    /** Whether the spawn egg {@code stack} spawns {@code type}. */
    static boolean spawnsEntity(ItemStack stack, EntityType<?> type) {
        return stack.getItem() instanceof SpawnEggItem egg && egg.spawnsEntity(stack, type);
    }

    /** The creature spawns of {@code biome}: 1.21.11 keeps them in the biome's mob settings. */
    static List<NaturalSpawn> creatureSpawns(Biome biome) {
        return biome.getMobSettings().getMobs(MobCategory.CREATURE).unwrap().stream().map(w -> new NaturalSpawn(
                w.value().type(), w.weight(), w.value().minCount(), w.value().maxCount())).toList();
    }

    /**
     * What a client answers to a teleport: on 1.21.11 two packets, as its ClientPacketListener.handleMovePlayer sends them,
     * the acceptance (an id alone) and then a move to the position it now stands at (not on the ground, no collision: the
     * two flags 26.x's acceptance passes on). Only the move makes the server move the player's chunk tickets
     * (ServerChunkCache.move); without it a stand-in's chunks stay where it joined, and a place it was sent to has no
     * entity ticking (items there neither fall nor merge: Bed Wars' generator then read an unmerged stack and filled past
     * its cap).
     */
    static void answerTeleport(ClientboundPlayerPositionPacket p, ServerPlayer player) {
        player.connection.handleAcceptTeleportPacket(new ServerboundAcceptTeleportationPacket(p.id()));
        player.connection.handleMovePlayer(new ServerboundMovePlayerPacket.PosRot(player.getX(), player.getY(), player.getZ(),
                player.getYRot(), player.getXRot(), false, false));
    }

    /** {@code player} hits {@code target}, as a left click on it does. */
    static void attack(ServerPlayer player, Entity target) {
        player.connection.handleInteract(ServerboundInteractPacket.createAttackPacket(target, false));
    }

    /**
     * {@code player} uses {@code target} with the main hand, as a right click on it does. A 1.21.11 client
     * (Minecraft.startUseItem) sends the use at a place first and, when its own copy of the entity did not take that, the
     * plain use; only an armour stand overrides Entity.interactAt, so every other entity gets both. The use at a place
     * alone reaches only interactAt: an interaction entity never saw the click and no player_interacted_with_entity
     * advancement was granted (Murder mystery's story stayed at its first step). 26.x's one packet does both on the server.
     */
    static void interact(ServerPlayer player, Entity target) {
        player.connection.handleInteract(ServerboundInteractPacket.createInteractionPacket(target, false, InteractionHand.MAIN_HAND,
                Vec3.ZERO));
        if (!(target instanceof ArmorStand)) {
            player.connection.handleInteract(ServerboundInteractPacket.createInteractionPacket(target, false, InteractionHand.MAIN_HAND));
        }
    }

    /** Whether {@code entity} can be caught in a bucket. */
    static boolean isBucketable(Entity entity) {
        return entity instanceof Bucketable;
    }

    /** Whether {@code entity} came out of a bucket. */
    static boolean fromBucket(Entity entity) {
        return ((Bucketable) entity).fromBucket();
    }

    /** The trade set of {@code job} at {@code level}: 26.x only (trades are code on 1.21.11). */
    static Identifier tradeSet(VillagerProfession job, int level) {
        throw notHere("trade sets");
    }

    /** The output of the brewing recipe for {@code input} and {@code reagent}: 26.x only (brewing is code on 1.21.11). */
    static Optional<ItemStack> brew(ServerLevel level, ItemStack input, Item reagent) {
        throw notHere("brewing recipes as data");
    }

    static BlockPos jigsawPos(StructureTemplate.JigsawBlockInfo jigsaw) {
        return jigsaw.info().pos();
    }

    static BlockState jigsawState(StructureTemplate.JigsawBlockInfo jigsaw) {
        return jigsaw.info().state();
    }

    /** The ids of the {@code minecraft:block_transformer} registry: 1.21.11 has none. */
    static Stream<Identifier> blockTransformers(RegistryAccess access) {
        return Stream.empty();
    }

    /** An advancement's frame by its serialised name. */
    static String frame(DisplayInfo display) {
        return display.getType().getSerializedName();
    }

    static boolean hidden(DisplayInfo display) {
        return display.isHidden();
    }

    /** The column of an advancement in its tab: 1.21.11 keeps it on the display (0 without one). */
    static float column(AdvancementNode node) {
        return node.advancement().display().map(DisplayInfo::getX).orElse(0f);
    }

    private static UnsupportedOperationException notHere(String what) {
        return new UnsupportedOperationException(what + ": not on Minecraft 1.21.11");
    }
}
