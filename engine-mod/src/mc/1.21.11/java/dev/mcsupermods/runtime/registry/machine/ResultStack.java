package dev.mcsupermods.runtime.registry.machine;

import com.mojang.serialization.Codec;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam (ADR 0038 D2, ADR 0075 D2, ADR 0158 D8): one result of a machine recipe, in the form the version keeps a
 * recipe's result in. 1.21.11: an {@link ItemStack}, decoded with {@code ItemStack.STRICT_CODEC} as vanilla's cooking
 * results are (checked with {@code javap}, 2026-12-16).
 *
 * @param stack the result, never changed
 */
public record ResultStack(ItemStack stack) {
    /** The data pack codec ({@code id}, {@code count}, {@code components}). */
    public static final Codec<ResultStack> CODEC = ItemStack.STRICT_CODEC.xmap(ResultStack::new, ResultStack::stack);
    /** The network codec. */
    public static final StreamCodec<RegistryFriendlyByteBuf, ResultStack> STREAM_CODEC =
            ItemStack.STREAM_CODEC.map(ResultStack::new, ResultStack::stack);

    /** A new stack of the result. */
    public ItemStack create() {
        return stack.copy();
    }
}
