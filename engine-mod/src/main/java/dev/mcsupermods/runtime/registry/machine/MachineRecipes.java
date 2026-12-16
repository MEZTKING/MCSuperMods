package dev.mcsupermods.runtime.registry.machine;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.components.BlockComponents;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.AbstractCookingRecipe;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeHolder;
import net.minecraft.world.item.crafting.RecipeManager;
import net.minecraft.world.item.crafting.RecipeSerializer;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.item.crafting.SingleRecipeInput;

/**
 * Per-machine recipe types and serialisers (ADR 0075 D2, limit C1) and the lookups a machine runs.
 *
 * <p>{@link #register} registers, for one machine, a {@link RecipeType} (an anonymous implementation whose
 * {@code toString} is the id, as vanilla's) and a {@link RecipeSerializer} with the machine block's id, through
 * {@code Registry.register} (never {@code RecipeType.register(String)}, which always takes the {@code minecraft}
 * namespace). A machine's {@code recipe_types} are resolved on first use, after every definition is registered: a
 * machine's own id or another machine's, or one of the four vanilla cooking types; anything else is logged once and
 * skipped.
 */
public final class MachineRecipes {
    private static final Map<Identifier, Kind> KINDS = new ConcurrentHashMap<>();
    private static final Set<String> LOGGED = ConcurrentHashMap.newKeySet();

    private MachineRecipes() {}

    /** One machine's recipe type and serialiser, both with the machine block's id. */
    public static final class Kind {
        private final Identifier id;
        private final RecipeType<MsmMachineRecipe> type;
        private final RecipeSerializer<MsmMachineRecipe> serializer;

        private Kind(Identifier id) {
            this.id = id;
            this.type = new RecipeType<>() {
                @Override
                public String toString() {
                    return id.toString();
                }
            };
            this.serializer = MachineRecipeParts.serializer(MsmMachineRecipe.codec(this), MsmMachineRecipe.streamCodec(this));
        }

        public Identifier id() {
            return id;
        }

        public RecipeType<MsmMachineRecipe> type() {
            return type;
        }

        public RecipeSerializer<MsmMachineRecipe> serializer() {
            return serializer;
        }
    }

    /**
     * Whether {@code id} is free in both the recipe type and the recipe serialiser registries, so {@link #register} can
     * take it.
     */
    public static boolean isFree(Identifier id) {
        return !BuiltInRegistries.RECIPE_TYPE.containsKey(id) && !BuiltInRegistries.RECIPE_SERIALIZER.containsKey(id);
    }

    /** Registers the recipe type and serialiser of the machine {@code id}; the caller checked {@link #isFree}. */
    public static Kind register(Identifier id) {
        Kind kind = new Kind(id);
        Registry.register(BuiltInRegistries.RECIPE_TYPE, id, kind.type);
        Registry.register(BuiltInRegistries.RECIPE_SERIALIZER, id, kind.serializer);
        KINDS.put(id, kind);
        return kind;
    }

    /** The machine recipe kind registered with {@code id}, if any. */
    public static Optional<Kind> kind(Identifier id) {
        return Optional.ofNullable(KINDS.get(id));
    }

    /**
     * A recipe found for the inputs: the holder, the inputs it uses (an input slot, counted in the machine's inputs, and
     * how many), its results with their chances (the first the main result), its own time (absent: the machine's
     * {@code default_time}) and its experience.
     */
    public record Match(RecipeHolder<?> recipe, List<Use> uses, List<Product> products, Optional<Integer> time, float experience) {
        /** The main result. */
        public ItemStack result() {
            return products.getFirst().stack();
        }
    }

    /** {@code count} items used from the input slot {@code input} (0 is the machine's first input). */
    public record Use(int input, int count) {}

    /** A result made with {@code chance} (0 to 1). */
    public record Product(ItemStack stack, float chance) {}

    /** The recipes of one accepted type, with the furnace's cached check (one per block entity). */
    public interface Lookup {
        /** The first recipe of this type for the input slots' stacks, through {@link RecipeManager#createCheck}. */
        Optional<Match> find(List<ItemStack> inputs, ServerLevel level);

        /** Whether any recipe of this type takes {@code stack} (its count ignored): shift-click into an input slot. */
        boolean accepts(ItemStack stack, ServerLevel level);
    }

    /**
     * Fresh lookups for the machine {@code machine}, one per entry of {@code types} that resolves; the order is kept, so
     * the first type with a match wins.
     */
    public static List<Lookup> lookups(Identifier machine, List<Identifier> types) {
        List<Lookup> out = new ArrayList<>();
        for (Identifier id : types) {
            Optional<Kind> kind = kind(id);
            if (kind.isPresent()) {
                out.add(machineLookup(kind.get().type()));
            } else if (BlockComponents.Machine.COOKING_TYPES.contains(id) && BuiltInRegistries.RECIPE_TYPE.getValue(id) != null) {
                out.add(cookingLookup(BuiltInRegistries.RECIPE_TYPE.getValue(id)));
            } else if (LOGGED.add(machine + " " + id)) {
                MsmRuntime.LOGGER.error("[{}] {}: msm:machine: recipe_types: {} is neither a machine's id nor a vanilla cooking"
                        + " recipe type; it is skipped", MsmRuntime.MOD_ID, machine, id);
            }
        }
        return List.copyOf(out);
    }

    private static Lookup machineLookup(RecipeType<MsmMachineRecipe> type) {
        RecipeManager.CachedCheck<MachineInput, MsmMachineRecipe> check = RecipeManager.createCheck(type);
        return new Lookup() {
            @Override
            public Optional<Match> find(List<ItemStack> inputs, ServerLevel level) {
                MachineInput in = new MachineInput(inputs);
                return check.getRecipeFor(in, level).flatMap(h -> h.value().assign(in).map(slots -> {
                    List<Use> uses = new ArrayList<>();
                    for (int i = 0; i < slots.length; i++) {
                        uses.add(new Use(slots[i], h.value().inputs().get(i).count()));
                    }
                    List<Product> products = h.value().outputs().stream().map(o -> new Product(o.item().create(), o.chance())).toList();
                    return new Match(h, List.copyOf(uses), products, h.value().time(), h.value().experience());
                }));
            }

            @Override
            public boolean accepts(ItemStack stack, ServerLevel level) {
                return anyTakes(type, stack, level);
            }
        };
    }

    /** A vanilla cooking type: one input, so it matches only when exactly one input slot holds anything. */
    @SuppressWarnings("unchecked")
    private static Lookup cookingLookup(RecipeType<?> raw) {
        RecipeType<AbstractCookingRecipe> type = (RecipeType<AbstractCookingRecipe>) raw; // one of the four cooking types
        RecipeManager.CachedCheck<SingleRecipeInput, AbstractCookingRecipe> check = RecipeManager.createCheck(type);
        return new Lookup() {
            @Override
            public Optional<Match> find(List<ItemStack> inputs, ServerLevel level) {
                int slot = -1;
                for (int i = 0; i < inputs.size(); i++) {
                    if (!inputs.get(i).isEmpty()) {
                        if (slot >= 0) {
                            return Optional.empty();
                        }
                        slot = i;
                    }
                }
                if (slot < 0) {
                    return Optional.empty();
                }
                int used = slot;
                SingleRecipeInput in = new SingleRecipeInput(inputs.get(slot));
                return check.getRecipeFor(in, level).map(h -> new Match(h, List.of(new Use(used, 1)),
                        List.of(new Product(MachineRecipeParts.assemble(h.value(), in, level), 1.0f)), Optional.of(h.value().cookingTime()), h.value().experience()));
            }

            @Override
            public boolean accepts(ItemStack stack, ServerLevel level) {
                return anyTakes(type, stack, level);
            }
        };
    }

    private static boolean anyTakes(RecipeType<?> type, ItemStack stack, ServerLevel level) {
        for (RecipeHolder<?> holder : level.recipeAccess().getRecipes()) {
            Recipe<?> recipe = holder.value();
            if (recipe.getType() == type && recipe.placementInfo().ingredients().stream().anyMatch(i -> i.test(stack))) {
                return true;
            }
        }
        return false;
    }
}
