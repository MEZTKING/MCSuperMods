package dev.mcsupermods.runtime.registry.machine;

import com.mojang.serialization.MapCodec;
import java.util.List;
import java.util.Optional;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemStackTemplate;
import net.minecraft.world.item.crafting.Ingredient;
import net.minecraft.world.item.crafting.PlacementInfo;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeBookCategories;
import net.minecraft.world.item.crafting.RecipeBookCategory;
import net.minecraft.world.item.crafting.RecipeSerializer;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.item.crafting.display.RecipeDisplay;
import net.minecraft.world.level.Level;

/**
 * A machine recipe (ADR 0075 D2, ADR 0142 D3): its inputs ({@code count} of an {@code ingredient} each, one to four,
 * matched shapeless over the input slots) make its results (one to four, the first the main result, each with a chance)
 * after {@code time} ticks at speed 1 (absent: the machine's {@code default_time}), storing {@code experience}. The first
 * shape ({@code ingredient}, {@code count}, {@code result}) is one input and one certain result. Its type and serialiser
 * are the machine's ({@link MachineRecipes.Kind}). Not shown in the recipe book: {@link #display()} is empty (limit C11),
 * the category {@code FURNACE_MISC}, no unlock notification.
 */
public final class MsmMachineRecipe implements Recipe<MachineInput> {
    private final MachineRecipes.Kind kind;
    private final List<Input> inputs;
    private final List<Output> outputs;
    private final Optional<Integer> time;
    private final float experience;
    private PlacementInfo placementInfo;

    /** One input: {@code count} of {@code ingredient} from one input slot. */
    public record Input(Ingredient ingredient, int count) {
        static final StreamCodec<RegistryFriendlyByteBuf, Input> STREAM_CODEC = StreamCodec.composite(
                Ingredient.CONTENTS_STREAM_CODEC, Input::ingredient,
                ByteBufCodecs.VAR_INT, Input::count,
                Input::new);
    }

    /** One result: {@code item}, made with {@code chance} (0 to 1) each time; the first is the main result. */
    public record Output(ItemStackTemplate item, float chance) {
        static final StreamCodec<RegistryFriendlyByteBuf, Output> STREAM_CODEC = StreamCodec.composite(
                ItemStackTemplate.STREAM_CODEC, Output::item,
                ByteBufCodecs.FLOAT, Output::chance,
                Output::new);
    }

    public MsmMachineRecipe(MachineRecipes.Kind kind, List<Input> inputs, List<Output> outputs, Optional<Integer> time, float experience) {
        this.kind = kind;
        this.inputs = List.copyOf(inputs);
        this.outputs = List.copyOf(outputs);
        this.time = time;
        this.experience = experience;
    }

    /** The data pack codec of {@code kind}'s recipes: vanilla's ingredient and result shapes in {@link MachineRecipeFormat}. */
    static MapCodec<MsmMachineRecipe> codec(MachineRecipes.Kind kind) {
        return MachineRecipeFormat.fullMapCodec(Ingredient.CODEC, ItemStackTemplate.MAP_CODEC.codec()).xmap(
                full -> new MsmMachineRecipe(kind,
                        full.inputs().stream().map(i -> new Input(i.ingredient(), i.count())).toList(),
                        full.outputs().stream().map(o -> new Output(o.item(), o.chance())).toList(),
                        full.time(), full.experience()),
                recipe -> new MachineRecipeFormat.Full<>(
                        recipe.inputs().stream().map(i -> new MachineRecipeFormat.Input<>(i.ingredient(), i.count())).toList(),
                        recipe.outputs().stream().map(o -> new MachineRecipeFormat.Output<>(o.item(), o.chance())).toList(),
                        recipe.time(), recipe.experience()));
    }

    /** The network codec of {@code kind}'s recipes (registry sync completeness; 26.x sends recipes to no client). */
    static StreamCodec<RegistryFriendlyByteBuf, MsmMachineRecipe> streamCodec(MachineRecipes.Kind kind) {
        return StreamCodec.composite(
                Input.STREAM_CODEC.apply(ByteBufCodecs.list()), MsmMachineRecipe::inputs,
                Output.STREAM_CODEC.apply(ByteBufCodecs.list()), MsmMachineRecipe::outputs,
                ByteBufCodecs.optional(ByteBufCodecs.VAR_INT), MsmMachineRecipe::time,
                ByteBufCodecs.FLOAT, MsmMachineRecipe::experience,
                (inputs, outputs, time, experience) -> new MsmMachineRecipe(kind, inputs, outputs, time, experience));
    }

    /** The inputs, one to four. */
    public List<Input> inputs() {
        return inputs;
    }

    /** The results, one to four; the first is the main result. */
    public List<Output> outputs() {
        return outputs;
    }

    /** The first input's ingredient. */
    public Ingredient ingredient() {
        return inputs.getFirst().ingredient();
    }

    /** The first input's count. */
    public int count() {
        return inputs.getFirst().count();
    }

    /** The main result. */
    public ItemStackTemplate result() {
        return outputs.getFirst().item();
    }

    public Optional<Integer> time() {
        return time;
    }

    public float experience() {
        return experience;
    }

    /** The machine whose recipe type this is. */
    public MachineRecipes.Kind kind() {
        return kind;
    }

    /**
     * The input slot of each input, in the order of {@link #inputs}: shapeless, each input from a different slot holding
     * at least its count, and every slot that holds anything used ({@link MachineMatching#assign}).
     */
    public Optional<int[]> assign(MachineInput input) {
        return MachineMatching.assign(inputs, input.items(),
                (need, stack) -> stack.getCount() >= need.count() && need.ingredient().test(stack), ItemStack::isEmpty);
    }

    @Override
    public boolean matches(MachineInput input, Level level) {
        return assign(input).isPresent();
    }

    /** The main result. */
    @Override
    public ItemStack assemble(MachineInput input) {
        return result().create();
    }

    @Override
    public boolean showNotification() {
        return false;
    }

    @Override
    public String group() {
        return "";
    }

    @Override
    public RecipeSerializer<MsmMachineRecipe> getSerializer() {
        return kind.serializer();
    }

    @Override
    public RecipeType<MsmMachineRecipe> getType() {
        return kind.type();
    }

    @Override
    public PlacementInfo placementInfo() {
        if (placementInfo == null) {
            placementInfo = PlacementInfo.create(inputs.stream().map(Input::ingredient).toList());
        }
        return placementInfo;
    }

    @Override
    public List<RecipeDisplay> display() {
        return List.of();
    }

    @Override
    public RecipeBookCategory recipeBookCategory() {
        return RecipeBookCategories.FURNACE_MISC;
    }
}
