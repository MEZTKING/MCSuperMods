package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonParser;
import com.mojang.serialization.Codec;
import com.mojang.serialization.JsonOps;
import dev.mcsupermods.runtime.registry.inventory.BagMenus.Click;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import net.minecraft.advancements.predicates.ItemPredicate;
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
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.FilteredText;
import net.minecraft.util.Prediction;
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
import net.minecraft.world.entity.ai.goal.TryFindLiquidGoal;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.JukeboxPlayable;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.component.BundleContents;
import net.minecraft.world.item.component.Compostable;
import net.minecraft.world.item.component.CookingFuel;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.item.crafting.BrewingInput;
import net.minecraft.world.item.crafting.BrewingRecipe;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeInput;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.item.equipment.Equippable;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.block.AbstractBedBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.BonemealSource;
import net.minecraft.world.level.block.BonemealableBlock;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.level.block.entity.SignText;
import net.minecraft.world.level.block.entity.SignTextSlot;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.saveddata.WeatherData;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): the game's calls the tests make whose names or
 * shapes differ between versions, each in the shape of 26.3 and 26.4. A call that reads a 26.x-only thing serves tests
 * that {@link LeftOut} leaves out on an older version.
 */
final class TestCalls {
    private TestCalls() {}

    /** The command tags of {@code entity} ({@code /tag}). */
    static Set<String> entityTags(Entity entity) {
        return entity.entityTags();
    }

    /** {@code player} uses {@code hand} on {@code target}, hitting it at {@code at} (relative to the target). */
    static InteractionResult interactOn(Player player, Entity target, InteractionHand hand, Vec3 at) {
        return player.interactOn(target, hand, at);
    }

    /** {@code player} uses {@code hand} on {@code mob}, hitting it at {@code at}, as the mob itself handles it. */
    static InteractionResult interact(Mob mob, Player player, InteractionHand hand, Vec3 at) {
        return mob.interact(player, hand, at);
    }

    /** {@code player} clicks {@code slot} of {@code menu} with {@code button} as {@code click}. */
    static void click(AbstractContainerMenu menu, int slot, int button, Click click, Player player) {
        menu.clicked(slot, button, input(click), player);
    }

    private static ContainerInput input(Click click) {
        return switch (click) {
            case PICKUP -> ContainerInput.PICKUP;
            case QUICK_MOVE -> ContainerInput.QUICK_MOVE;
            case SWAP -> ContainerInput.SWAP;
            case CLONE -> ContainerInput.CLONE;
            case THROW -> ContainerInput.THROW;
            case QUICK_CRAFT -> ContainerInput.QUICK_CRAFT;
            case PICKUP_ALL -> ContainerInput.PICKUP_ALL;
        };
    }

    /** {@code player} drops {@code stack} on the server, as a thrown item. */
    static void dropFromServer(ServerPlayer player, ItemStack stack) {
        player.drop(stack, false, Prediction.SERVER_ONLY);
    }

    /** The natural spawns of {@code category} in {@code biome}: 26.x keeps them in the {@code natural_mob_spawns} attribute. */
    static List<NaturalSpawn> naturalSpawns(Biome biome, MobCategory category) {
        MobSpawnSettings spawns = biome.getAttributes().applyModifier(EnvironmentAttributes.NATURAL_MOB_SPAWNS,
                EnvironmentAttributes.NATURAL_MOB_SPAWNS.defaultValue());
        return spawns.getMobsInCategory(category).unwrap().stream().map(w -> new NaturalSpawn(w.value().type(), w.weight(),
                w.value().count().minInclusive(), w.value().count().maxInclusive())).toList();
    }

    /** A particle packet as the tests read it. */
    static ParticlePacket particlePacket(ClientboundLevelParticlesPacket p) {
        return new ParticlePacket(p.particle(), p.overrideLimiter(), p.alwaysShow(), p.x(), p.y(), p.z(), p.xDist(), p.yDist(),
                p.zDist(), p.xMaxSpeed(), p.yMaxSpeed(), p.zMaxSpeed(), p.count());
    }

    /** The item an item particle shows. */
    static Item particleItem(ItemParticleOption option) {
        return option.getItem().typeHolder().value();
    }

    /** The {@code minecraft:cooking_fuel} component of {@code item}, or null. */
    static Object cookingFuel(Item item) {
        return item.components().get(DataComponents.COOKING_FUEL);
    }

    /** A {@code minecraft:cooking_fuel} component decoded from {@code json}. */
    static Object cookingFuel(String json) {
        return CookingFuel.CODEC.parse(JsonOps.INSTANCE, JsonParser.parseString(json)).getOrThrow();
    }

    /** The {@code minecraft:compostable} component of {@code item}, or null. */
    static Object compostable(Item item) {
        return item.components().get(DataComponents.COMPOSTABLE);
    }

    /** A {@code minecraft:compostable} component decoded from {@code json}. */
    static Object compostable(String json) {
        return Compostable.CODEC.parse(JsonOps.INSTANCE, JsonParser.parseString(json)).getOrThrow();
    }

    /** Copies of the items stored contents hold, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return contents.nonEmptyItemCopyStream();
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopies();
    }

    /** Bundle contents of {@code stacks}. */
    static BundleContents bundleOf(ItemStack... stacks) {
        return BundleContents.EMPTY.copyWithContents(Stream.of(stacks));
    }

    /** Empty bundle contents to insert into. */
    static BundleContents.Mutable mutableBundle() {
        return new BundleContents.Mutable();
    }

    /** The packed key of the chunk holding {@code pos}. */
    static long chunkKey(BlockPos pos) {
        return ChunkPos.containing(pos).pack();
    }

    /** Whether the spawn egg {@code stack} spawns {@code type}. */
    static boolean spawnsEntity(ItemStack stack, EntityType<?> type) {
        return SpawnEggItem.spawnsEntity(stack, type);
    }

    /** The spawn egg item of {@code type}, or null. */
    static Item spawnEgg(EntityType<?> type) {
        return SpawnEggItem.byId(type).map(h -> h.value()).orElse(null);
    }

    /** The bed rule of {@code bed} at {@code pos}: 26.x reads the bed's own environment attribute. */
    static BedRule bedRule(Block bed, Level level, BlockPos pos) {
        return ((AbstractBedBlock) bed).getBedRule(level, pos);
    }

    /** Whether {@code rule} blows the bed up when it is used. */
    static boolean destroysOnUse(BedRule rule) {
        return rule.destroyOnUse();
    }

    /** The front text of {@code sign}. */
    static SignText frontText(SignBlockEntity sign) {
        return sign.getText(SignTextSlot.FRONT);
    }

    /** Line {@code line} (from 0) of the front of {@code sign}, unfiltered. */
    static Component frontLine(SignBlockEntity sign, int line) {
        return frontText(sign).getMessages(false).get(line);
    }

    /** {@code player} writes {@code lines} on the front of {@code sign}. */
    static void writeFrontText(SignBlockEntity sign, Player player, List<FilteredText> lines) {
        sign.updateSignText(player, SignTextSlot.FRONT, lines);
    }

    /** The server's game rules. */
    static GameRules gameRules(MinecraftServer server) {
        return server.getGameRules();
    }

    /** The component a spear's attack animation is in. */
    static DataComponentType<?> attackAnimation() {
        return DataComponents.ATTACK_ANIMATION;
    }

    /** Whether an entity of {@code type} can wear {@code equippable}. */
    static boolean canBeEquippedBy(Equippable equippable, EntityType<?> type) {
        return equippable.canBeEquippedBy(type.builtInRegistryHolder());
    }

    /** The id of the song a disc plays. */
    static Optional<Identifier> jukeboxSong(JukeboxPlayable playable) {
        return playable.song().unwrapKey().map(k -> k.identifier());
    }

    /** Whether bone meal used by a player takes on {@code block}. */
    static boolean isValidBonemealTarget(BonemealableBlock block, LevelReader level, BlockPos pos, BlockState state) {
        return block.isValidBonemealTarget(level, pos, state, BonemealSource.INTERACTION);
    }

    /** Bone meal used by a player on {@code block}. */
    static void performBonemeal(BonemealableBlock block, ServerLevel level, RandomSource random, BlockPos pos, BlockState state) {
        block.performBonemeal(level, random, pos, state, BonemealSource.INTERACTION);
    }

    /** The result {@code recipe} makes from {@code input}. */
    static <I extends RecipeInput> ItemStack assemble(Recipe<I> recipe, I input, ServerLevel level) {
        return recipe.assemble(input);
    }

    /** The codec of a recipe file. */
    static Codec<Recipe<?>> recipeCodec() {
        return Recipe.DIRECT_CODEC;
    }

    /** The potion a brewing stand makes from {@code input} and {@code reagent}, by the brewing recipes as data. */
    static Optional<ItemStack> brew(ServerLevel level, ItemStack input, ItemStack reagent) {
        BrewingInput in = new BrewingInput(input, reagent);
        return level.recipeAccess().getRecipeFor(RecipeType.BREWING, in, level).map(h -> h.value().assemble(in));
    }

    /** Whether {@code recipe} is a brewing recipe. */
    static boolean isBrewingRecipe(Object recipe) {
        return recipe instanceof BrewingRecipe;
    }

    /** The id of the trade set {@code profession} trades from at {@code level}. */
    static Identifier defaultTradeSet(VillagerProfession profession, int level) {
        return profession.getTrades(level).identifier();
    }

    /** The goal that sends a mob out of water to dry land or a fish into it. */
    static Class<? extends Goal> findWaterGoal() {
        return TryFindLiquidGoal.class;
    }

    /** The server's weather: 26.x keeps it in its own saved data. */
    static WeatherView weather(MinecraftServer server) {
        WeatherData data = server.getWeatherData();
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
        server.setWeatherParameters(clearTicks, weatherTicks, raining, thundering);
    }

    /** The time of day {@code level} shows: its own clock, or the Overworld's. */
    static long dayTime(ServerLevel level) {
        return level.dimensionType().defaultClock().isPresent() ? level.getDefaultClockTime() : level.getOverworldClockTime();
    }

    /** The game rules a save wrote: 26.x keeps them in the world's {@code data/minecraft/game_rules.dat}. */
    static CompoundTag savedGameRules(MinecraftServer server) throws IOException {
        Path file = server.getWorldPath(LevelResource.ROOT).resolve("data").resolve("minecraft").resolve("game_rules.dat");
        if (!Files.exists(file)) throw new IOException("no " + file);
        return NbtIo.readCompressed(file, NbtAccounter.unlimitedHeap());
    }

    /** The route by which {@code PoiTypes} (the runtime's seam) registers a profession's point of interest here. */
    static String poiRoute() {
        return "reflection PoiTypes.register";
    }

    /** The world's generation options. */
    static WorldOptions worldOptions(MinecraftServer server) {
        return server.getWorldGenSettings().options();
    }

    /** How much light {@code state} takes away. */
    static int lightDampening(BlockState state) {
        return state.getLightDampening();
    }

    /** Whether {@code state} blocks the view at {@code pos}. */
    static boolean isViewBlocking(BlockState state, BlockGetter level, BlockPos pos) {
        return state.isViewBlocking(level, pos, new AABB(pos));
    }

    /** A lock that {@code item} opens. */
    static LockCode lockFor(HolderGetter<Item> items, Item item) {
        return new LockCode(ItemPredicate.Builder.item().of(items, item).build());
    }
}
