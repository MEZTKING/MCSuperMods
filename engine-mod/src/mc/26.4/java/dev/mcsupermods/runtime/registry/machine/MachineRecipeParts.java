package dev.mcsupermods.runtime.registry.machine;

import com.mojang.serialization.MapCodec;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.AbstractCookingRecipe;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeInput;
import net.minecraft.world.item.crafting.RecipeSerializer;
import net.minecraft.world.item.crafting.SingleRecipeInput;

/**
 * Version seam (ADR 0038 D2, ADR 0075 D2, ADR 0158 D8): the recipe members a machine uses whose shapes differ between
 * versions. 26.x: a {@link RecipeSerializer} is a class built from its two codecs, and {@code assemble} takes only the
 * input.
 */
public final class MachineRecipeParts {
    private MachineRecipeParts() {}

    /** A recipe whose result needs nothing but its input. */
    public interface Assembled<I extends RecipeInput> extends Recipe<I> {
        /** The result made from {@code input}. */
        ItemStack result(I input);

        @Override
        default ItemStack assemble(I input) {
            return result(input);
        }
    }

    /** A serialiser of {@code codec} (data packs) and {@code streamCodec} (the network). */
    public static <T extends Recipe<?>> RecipeSerializer<T> serializer(MapCodec<T> codec,
            StreamCodec<RegistryFriendlyByteBuf, T> streamCodec) {
        return new RecipeSerializer<>(codec, streamCodec);
    }

    /** The result of a vanilla cooking recipe for {@code input}. */
    public static ItemStack assemble(AbstractCookingRecipe recipe, SingleRecipeInput input, ServerLevel level) {
        return recipe.assemble(input);
    }
}
