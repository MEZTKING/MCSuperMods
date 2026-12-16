package dev.mcsupermods.runtime.registry.machine;

import com.mojang.serialization.Codec;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import net.minecraft.core.component.DataComponentPatch;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.util.ExtraCodecs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/**
 * Version seam (ADR 0038 D2, ADR 0075 D2, ADR 0158 D8): one result of a machine recipe, in the form the version keeps a
 * recipe's result in. 1.21.11: an {@link ItemStack}, checked as vanilla's shaped results are ({@code
 * ItemStack.validateStrict}: no more items than the item stacks to). Its fields are read here, not through {@code
 * ItemStack.CODEC}, whose {@code count} falls back to 1 on a value outside 1 to 99 (checked with {@code javap},
 * 2026-12-16): the format refuses such a count, as 26.x's {@code ItemStackTemplate} does.
 *
 * @param stack the result, never changed
 */
public record ResultStack(ItemStack stack) {
    private static final Codec<ItemStack> STACK = RecordCodecBuilder.<ItemStack>create(i -> i.group(
            Item.CODEC.fieldOf("id").forGetter(ItemStack::getItemHolder),
            ExtraCodecs.intRange(1, 99).optionalFieldOf("count", 1).forGetter(ItemStack::getCount),
            DataComponentPatch.CODEC.optionalFieldOf("components", DataComponentPatch.EMPTY).forGetter(ItemStack::getComponentsPatch))
            .apply(i, ItemStack::new)).validate(ItemStack::validateStrict);

    /** The data pack codec ({@code id}, {@code count}, {@code components}). */
    public static final Codec<ResultStack> CODEC = STACK.xmap(ResultStack::new, ResultStack::stack);
    /** The network codec. */
    public static final StreamCodec<RegistryFriendlyByteBuf, ResultStack> STREAM_CODEC =
            ItemStack.STREAM_CODEC.map(ResultStack::new, ResultStack::stack);

    /** A new stack of the result. */
    public ItemStack create() {
        return stack.copy();
    }
}
