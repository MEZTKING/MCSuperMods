package dev.mcsupermods.runtime.gametest;

import com.mojang.serialization.Codec;
import dev.mcsupermods.runtime.registry.inventory.BagMenus.Click;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;
import net.minecraft.advancements.criterion.ItemPredicate;
import net.minecraft.core.BlockPos;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.particles.ItemParticleOption;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.NbtAccounter;
import net.minecraft.nbt.NbtIo;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.FilteredText;
import net.minecraft.util.RandomSource;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.LockCode;
import net.minecraft.world.attribute.BedRule;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.TryFindWaterGoal;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.JukeboxPlayable;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.component.BundleContents;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeInput;
import net.minecraft.world.item.equipment.Equippable;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.BonemealableBlock;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.level.block.entity.SignText;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.level.storage.ServerLevelData;
import net.minecraft.world.phys.Vec3;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): the game's calls the tests make whose names or
 * shapes differ between versions, each in the shape of 1.21.11. A call that reads a 26.x-only thing (the cooking fuel
 * and compostable components, brewing recipes as data) throws here: it serves only tests that {@link LeftOut} leaves
 * out.
 */
final class TestCalls {
    private TestCalls() {}

    /** The command tags of {@code entity} ({@code /tag}). */
    static Set<String> entityTags(Entity entity) {
        return entity.getTags();
    }

    /** {@code player} uses {@code hand} on {@code target}; 1.21.11 takes no hit position. */
    static InteractionResult interactOn(Player player, Entity target, InteractionHand hand, Vec3 at) {
        return player.interactOn(target, hand);
    }

    /** {@code player} uses {@code hand} on {@code mob}, as the mob itself handles it; 1.21.11 takes no hit position. */
    static InteractionResult interact(Mob mob, Player player, InteractionHand hand, Vec3 at) {
        return mob.interact(player, hand);
    }

    /** {@code player} clicks {@code slot} of {@code menu} with {@code button} as {@code click}. */
    static void click(AbstractContainerMenu menu, int slot, int button, Click click, Player player) {
        menu.clicked(slot, button, input(click), player);
    }

    private static ClickType input(Click click) {
        return switch (click) {
            case PICKUP -> ClickType.PICKUP;
            case QUICK_MOVE -> ClickType.QUICK_MOVE;
            case SWAP -> ClickType.SWAP;
            case CLONE -> ClickType.CLONE;
            case THROW -> ClickType.THROW;
            case QUICK_CRAFT -> ClickType.QUICK_CRAFT;
            case PICKUP_ALL -> ClickType.PICKUP_ALL;
        };
    }

    /** {@code player} drops {@code stack} on the server, as a thrown item. */
    static void dropFromServer(ServerPlayer player, ItemStack stack) {
        player.drop(stack, false, true);
    }

    /** The natural spawns of {@code category} in {@code biome}: 1.21.11 keeps them in the biome's mob settings. */
    static List<NaturalSpawn> naturalSpawns(Biome biome, MobCategory category) {
        return biome.getMobSettings().getMobs(category).unwrap().stream().map(w -> new NaturalSpawn(w.value().type(),
                w.weight(), w.value().minCount(), w.value().maxCount())).toList();
    }

    /** A particle packet as the tests read it; 1.21.11 has one speed for all three axes. */
    static ParticlePacket particlePacket(ClientboundLevelParticlesPacket p) {
        return new ParticlePacket(p.getParticle(), p.isOverrideLimiter(), p.alwaysShow(), p.getX(), p.getY(), p.getZ(),
                p.getXDist(), p.getYDist(), p.getZDist(), p.getMaxSpeed(), p.getMaxSpeed(), p.getMaxSpeed(), p.getCount());
    }

    /** The item an item particle shows. */
    static Item particleItem(ItemParticleOption option) {
        return option.getItem().getItem();
    }

    /** The {@code minecraft:cooking_fuel} component: 26.x only. */
    static Object cookingFuel(Item item) {
        throw notHere("the cooking_fuel component");
    }

    /** The {@code minecraft:cooking_fuel} component: 26.x only. */
    static Object cookingFuel(String json) {
        throw notHere("the cooking_fuel component");
    }

    /** The {@code minecraft:compostable} component: 26.x only. */
    static Object compostable(Item item) {
        throw notHere("the compostable component");
    }

    /** The {@code minecraft:compostable} component: 26.x only. */
    static Object compostable(String json) {
        throw notHere("the compostable component");
    }

    /** Copies of the items stored contents hold, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return StreamSupport.stream(contents.nonEmptyItemsCopy().spliterator(), false);
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopyStream();
    }

    /** Bundle contents of {@code stacks}. */
    static BundleContents bundleOf(ItemStack... stacks) {
        return new BundleContents(List.of(stacks));
    }

    /** Empty bundle contents to insert into. */
    static BundleContents.Mutable mutableBundle() {
        return new BundleContents.Mutable(BundleContents.EMPTY);
    }

    /** The packed key of the chunk holding {@code pos}. */
    static long chunkKey(BlockPos pos) {
        return ChunkPos.asLong(pos);
    }

    /** Whether the spawn egg {@code stack} spawns {@code type}. */
    static boolean spawnsEntity(ItemStack stack, EntityType<?> type) {
        return stack.getItem() instanceof SpawnEggItem egg && egg.spawnsEntity(stack, type);
    }

    /** The spawn egg item of {@code type}, or null. */
    static Item spawnEgg(EntityType<?> type) {
        return SpawnEggItem.byId(type);
    }

    /** The bed rule at {@code pos}: 1.21.11 reads it from the level's environment attributes, not the bed. */
    static BedRule bedRule(Block bed, Level level, BlockPos pos) {
        return level.environmentAttributes().getValue(EnvironmentAttributes.BED_RULE, pos);
    }

    /** Whether {@code rule} blows the bed up when it is used. */
    static boolean destroysOnUse(BedRule rule) {
        return rule.explodes();
    }

    /** The front text of {@code sign}. */
    static SignText frontText(SignBlockEntity sign) {
        return sign.getText(true);
    }

    /** Line {@code line} (from 0) of the front of {@code sign}, unfiltered. */
    static Component frontLine(SignBlockEntity sign, int line) {
        return sign.getText(true).getMessages(false)[line];
    }

    /** {@code player} writes {@code lines} on the front of {@code sign}. */
    static void writeFrontText(SignBlockEntity sign, Player player, List<FilteredText> lines) {
        sign.updateSignText(player, true, lines);
    }

    /** The server's game rules: 1.21.11 keeps them on the Overworld. */
    static GameRules gameRules(MinecraftServer server) {
        return server.overworld().getGameRules();
    }

    /** The component a spear's attack animation is in. */
    static DataComponentType<?> attackAnimation() {
        return DataComponents.SWING_ANIMATION;
    }

    /** Whether an entity of {@code type} can wear {@code equippable}. */
    static boolean canBeEquippedBy(Equippable equippable, EntityType<?> type) {
        return equippable.canBeEquippedBy(type);
    }

    /** The id of the song a disc plays. */
    static Optional<Identifier> jukeboxSong(JukeboxPlayable playable) {
        return playable.song().key().map(ResourceKey::identifier);
    }

    /** Whether bone meal takes on {@code block}; 1.21.11 has no bone meal source. */
    static boolean isValidBonemealTarget(BonemealableBlock block, LevelReader level, BlockPos pos, BlockState state) {
        return block.isValidBonemealTarget(level, pos, state);
    }

    /** Bone meal used on {@code block}; 1.21.11 has no bone meal source. */
    static void performBonemeal(BonemealableBlock block, ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
        block.performBonemeal(level, random, pos, state);
    }

    /** The result {@code recipe} makes from {@code input}. */
    static <I extends RecipeInput> ItemStack assemble(Recipe<I> recipe, I input, ServerLevel level) {
        return recipe.assemble(input, level.registryAccess());
    }

    /** The codec of a recipe file. */
    static Codec<Recipe<?>> recipeCodec() {
        return Recipe.CODEC;
    }

    /** Brewing recipes as data: 26.x only (ADR 0158 A5). */
    static Optional<ItemStack> brew(ServerLevel level, ItemStack input, ItemStack reagent) {
        throw notHere("brewing recipes as data");
    }

    /** Whether {@code recipe} is a brewing recipe: 1.21.11 has none as data. */
    static boolean isBrewingRecipe(Object recipe) {
        return false;
    }

    /** A profession's default trade set: 26.x only (data-driven traders). */
    static Identifier defaultTradeSet(VillagerProfession profession, int level) {
        throw notHere("trade sets");
    }

    /** The goal that sends a mob out of water to dry land or a fish into it. */
    static Class<? extends Goal> findWaterGoal() {
        return TryFindWaterGoal.class;
    }

    /** The server's weather: 1.21.11 keeps it in the Overworld's level data. */
    static WeatherView weather(MinecraftServer server) {
        ServerLevelData data = (ServerLevelData) server.overworld().getLevelData();
        return new WeatherView() {
            @Override
            public boolean isRaining() {
                return data.isRaining();
            }

            @Override
            public boolean isThundering() {
                return data.isThundering();
            }

            @Override
            public int getRainTime() {
                return data.getRainTime();
            }

            @Override
            public int getThunderTime() {
                return data.getThunderTime();
            }

            @Override
            public int getClearWeatherTime() {
                return data.getClearWeatherTime();
            }
        };
    }

    /** Sets the server's weather. */
    static void setWeather(MinecraftServer server, int clearTicks, int weatherTicks, boolean raining, boolean thundering) {
        server.overworld().setWeatherParameters(clearTicks, weatherTicks, raining, thundering);
    }

    /** The time of day {@code level} shows. */
    static long dayTime(ServerLevel level) {
        return level.getDayTime();
    }

    /** The game rules a save wrote: 1.21.11 keeps them in {@code level.dat}'s {@code Data.game_rules}. */
    static CompoundTag savedGameRules(MinecraftServer server) throws IOException {
        Path file = server.getWorldPath(LevelResource.LEVEL_DATA_FILE);
        if (!Files.exists(file)) throw new IOException("no " + file);
        return NbtIo.readCompressed(file, NbtAccounter.unlimitedHeap()).getCompoundOrEmpty("Data").getCompoundOrEmpty("game_rules");
    }

    /** The route by which {@code PoiTypes} (the runtime's seam) registers a profession's point of interest here. */
    static String poiRoute() {
        return "Fabric PointOfInterestHelper";
    }

    /** The world's generation options. */
    static WorldOptions worldOptions(MinecraftServer server) {
        return server.getWorldData().worldGenOptions();
    }

    /** How much light {@code state} takes away. */
    static int lightDampening(BlockState state) {
        return state.getLightBlock();
    }

    /** Whether {@code state} blocks the view at {@code pos}. */
    static boolean isViewBlocking(BlockState state, BlockGetter level, BlockPos pos) {
        return state.isViewBlocking(level, pos);
    }

    /** A lock that {@code item} opens. */
    static LockCode lockFor(HolderGetter<Item> items, Item item) {
        return new LockCode(ItemPredicate.Builder.item().of(items, item).build());
    }

    private static UnsupportedOperationException notHere(String what) {
        return new UnsupportedOperationException(what + " is not on Minecraft 1.21.11");
    }
}
