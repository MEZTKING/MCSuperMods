package dev.mcsupermods.runtime.registry.machine;

import static dev.mcsupermods.runtime.loader.MsmCodecs.floatAtLeast;
import static dev.mcsupermods.runtime.loader.MsmCodecs.intRange;
import static dev.mcsupermods.runtime.loader.MsmCodecs.optional;
import static dev.mcsupermods.runtime.loader.MsmCodecs.required;

import com.mojang.serialization.Codec;
import com.mojang.serialization.DataResult;
import com.mojang.serialization.MapCodec;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import dev.mcsupermods.runtime.loader.MsmCodecs;
import java.util.List;
import java.util.Optional;

/**
 * The fields of a machine recipe file ({@code ::msm::recipe::MachineRecipe}, ADR 0075 D2) with their ranges and defaults,
 * closed, independent of how the ingredient and the result are decoded: the runtime plugs in vanilla's
 * {@code Ingredient.CODEC} and {@code ItemStackTemplate.MAP_CODEC} ({@link MsmMachineRecipe}), and the JUnit corpus test
 * plugs in registry-free stand-ins. Pure: it touches no Minecraft registry.
 *
 * <p>{@code type} is consumed by vanilla's recipe dispatch, which hands the whole map to the recipe's codec, so it is an
 * allowed key here but not a field.
 *
 * <p>ADR 0142 D3 adds a second shape: {@code ingredients} (one to four inputs, matched shapeless) instead of
 * {@code ingredient} and {@code count}, and {@code results} (one to four outputs with chances) instead of {@code result}.
 * {@link #fullMapCodec} reads both shapes (B1001, for the corpus); the runtime's {@link #mapCodec} still reads only the
 * first, so a recipe file of the second shape is refused until B1003 moves the runtime onto {@link #fullMapCodec}.
 */
public final class MachineRecipeFormat {
    /** Every key of a recipe file of the first shape, {@code type} included. */
    public static final List<String> KEYS = List.of("type", "ingredient", "count", "result", "time", "experience");
    /** Every key of a recipe file of either shape (ADR 0142 D3), {@code type} included. */
    public static final List<String> FULL_KEYS = List.of("type", "ingredient", "count", "ingredients", "result", "results", "time",
            "experience");
    /** The most inputs and outputs of a recipe and a machine (ADR 0142 D3). */
    public static final int MAX_SLOTS = 4;
    /** The highest {@code time} (and machine {@code default_time}): menu data is 16-bit (limit C5). */
    public static final int MAX_TIME = 32767;

    private MachineRecipeFormat() {}

    /** The decoded fields of a recipe. */
    public interface Fields<I, R> {
        /** What the input slot must hold. */
        I ingredient();

        /** Inputs used per output, 1 to 64; default 1. */
        int count();

        /** The output. */
        R result();

        /** Ticks at speed 1, 1 to 32767; absent means the machine's {@code default_time}. */
        Optional<Integer> time();

        /** Experience stored per output, at least 0; default 0. */
        float experience();
    }

    /** Builds a recipe from its decoded fields. */
    @FunctionalInterface
    public interface Factory<I, R, X> {
        X create(I ingredient, int count, R result, Optional<Integer> time, float experience);
    }

    /** The recipe's map codec: {@code ingredient} and {@code result} required, the rest optional, unknown keys errors. */
    public static <I, R, X extends Fields<I, R>> MapCodec<X> mapCodec(Codec<I> ingredient, Codec<R> result, Factory<I, R, X> factory) {
        return MsmCodecs.closedMap(RecordCodecBuilder.mapCodec(i -> i.group(
                required("ingredient", ingredient).forGetter((X x) -> x.ingredient()),
                optional("count", intRange(1, 64), 1).forGetter((X x) -> x.count()),
                required("result", result).forGetter((X x) -> x.result()),
                optional("time", intRange(1, MAX_TIME)).forGetter((X x) -> x.time()),
                optional("experience", floatAtLeast(0), 0f).forGetter((X x) -> x.experience()))
                .apply(i, factory::create)), KEYS);
    }

    /**
     * One input of {@code ingredients} ({@code ::msm::recipe::MachineRecipeInput}, ADR 0142 D3), or the first shape's
     * {@code ingredient} with its {@code count}.
     *
     * @param count used per output, 1 to 64; default 1
     */
    public record Input<I>(I ingredient, int count) {
        public static final List<String> KEYS = List.of("ingredient", "count");

        public static <I> Codec<Input<I>> codec(Codec<I> ingredient) {
            return MsmCodecs.closed(RecordCodecBuilder.<Input<I>>create(i -> i.group(
                    required("ingredient", ingredient).forGetter(Input::ingredient),
                    optional("count", intRange(1, 64), 1).forGetter(Input::count)).apply(i, Input::new)), KEYS);
        }
    }

    /**
     * One output of {@code results} ({@code ::msm::recipe::MachineRecipeOutput}, ADR 0142 D3), or the first shape's
     * {@code result} with chance 1. The first output is the main result; the others are byproducts.
     *
     * @param chance 0 to 1 that it is made each time; default 1
     */
    public record Output<R>(R item, float chance) {
        public static final List<String> KEYS = List.of("item", "chance");

        public static <R> Codec<Output<R>> codec(Codec<R> result) {
            return MsmCodecs.closed(RecordCodecBuilder.<Output<R>>create(i -> i.group(
                    required("item", result).forGetter(Output::item),
                    optional("chance", MsmCodecs.floatRange(0f, 1f), 1f).forGetter(Output::chance)).apply(i, Output::new)), KEYS);
        }
    }

    /**
     * The decoded fields of a recipe of either shape (ADR 0142 D3): a first-shape recipe has one input and one output with
     * chance 1.
     */
    public record Full<I, R>(List<Input<I>> inputs, List<Output<R>> outputs, Optional<Integer> time, float experience) {}

    /** Every field of either shape as written, before the one-of checks. */
    private record Written<I, R>(Optional<I> ingredient, Optional<Integer> count, Optional<List<Input<I>>> ingredients,
            Optional<R> result, Optional<List<Output<R>>> results, Optional<Integer> time, float experience) {}

    /**
     * The map codec of either shape (ADR 0142 D3): exactly one of {@code ingredient} and {@code ingredients}, exactly one
     * of {@code result} and {@code results}, {@code count} only beside {@code ingredient}; unknown keys are errors.
     */
    public static <I, R> MapCodec<Full<I, R>> fullMapCodec(Codec<I> ingredient, Codec<R> result) {
        MapCodec<Written<I, R>> written = RecordCodecBuilder.mapCodec(i -> i.group(
                optional("ingredient", ingredient).forGetter((Written<I, R> w) -> w.ingredient()),
                optional("count", intRange(1, 64)).forGetter((Written<I, R> w) -> w.count()),
                optional("ingredients", MsmCodecs.listOfLength(Input.codec(ingredient), 1, MAX_SLOTS))
                        .forGetter((Written<I, R> w) -> w.ingredients()),
                optional("result", result).forGetter((Written<I, R> w) -> w.result()),
                optional("results", MsmCodecs.listOfLength(Output.codec(result), 1, MAX_SLOTS)).forGetter((Written<I, R> w) -> w.results()),
                optional("time", intRange(1, MAX_TIME)).forGetter((Written<I, R> w) -> w.time()),
                optional("experience", floatAtLeast(0), 0f).forGetter((Written<I, R> w) -> w.experience()))
                .apply(i, Written::new));
        return MsmCodecs.closedMap(written.flatXmap(MachineRecipeFormat::full, MachineRecipeFormat::written), FULL_KEYS);
    }

    private static <I, R> DataResult<Full<I, R>> full(Written<I, R> w) {
        if (w.ingredient().isPresent() && w.ingredients().isPresent()) {
            return DataResult.error(() -> "ingredients: not allowed beside ingredient (a recipe uses one of them)");
        }
        if (w.ingredient().isEmpty() && w.ingredients().isEmpty()) {
            return DataResult.error(() -> "ingredient: missing (a recipe needs ingredient or ingredients)");
        }
        if (w.ingredients().isPresent() && w.count().isPresent()) {
            return DataResult.error(() -> "count: unknown field beside ingredients (each input has its own count)");
        }
        if (w.result().isPresent() && w.results().isPresent()) {
            return DataResult.error(() -> "results: not allowed beside result (a recipe uses one of them)");
        }
        if (w.result().isEmpty() && w.results().isEmpty()) {
            return DataResult.error(() -> "result: missing (a recipe needs result or results)");
        }
        List<Input<I>> inputs = w.ingredients().orElseGet(() -> List.of(new Input<>(w.ingredient().get(), w.count().orElse(1))));
        List<Output<R>> outputs = w.results().orElseGet(() -> List.of(new Output<>(w.result().get(), 1f)));
        return DataResult.success(new Full<>(List.copyOf(inputs), List.copyOf(outputs), w.time(), w.experience()));
    }

    /** Writes a recipe back in the first shape when it fits (one input, one certain output), else the second. */
    private static <I, R> DataResult<Written<I, R>> written(Full<I, R> f) {
        boolean oneIn = f.inputs().size() == 1;
        boolean oneOut = f.outputs().size() == 1 && f.outputs().getFirst().chance() == 1f;
        return DataResult.success(new Written<>(
                oneIn ? Optional.of(f.inputs().getFirst().ingredient()) : Optional.empty(),
                oneIn ? Optional.of(f.inputs().getFirst().count()) : Optional.empty(),
                oneIn ? Optional.empty() : Optional.of(f.inputs()),
                oneOut ? Optional.of(f.outputs().getFirst().item()) : Optional.empty(),
                oneOut ? Optional.empty() : Optional.of(f.outputs()),
                f.time(), f.experience()));
    }
}
