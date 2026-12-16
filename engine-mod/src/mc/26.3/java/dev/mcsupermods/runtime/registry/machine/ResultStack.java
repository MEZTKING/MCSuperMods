package dev.mcsupermods.runtime.registry.machine;

import com.mojang.serialization.Codec;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemStackTemplate;

/**
 * Version seam (ADR 0038 D2, ADR 0075 D2, ADR 0158 D8): one result of a machine recipe, in the form the version keeps a
 * recipe's result in. 26.x: an {@link ItemStackTemplate}, decoded as vanilla's recipe results are.
 *
 * @param template the result
 */
public record ResultStack(ItemStackTemplate template) {
    /** The data pack codec ({@code id}, {@code count}, {@code components}). */
    public static final Codec<ResultStack> CODEC = ItemStackTemplate.MAP_CODEC.codec().xmap(ResultStack::new, ResultStack::template);
    /** The network codec. */
    public static final StreamCodec<RegistryFriendlyByteBuf, ResultStack> STREAM_CODEC =
            ItemStackTemplate.STREAM_CODEC.map(ResultStack::new, ResultStack::template);

    /** A new stack of the result. */
    public ItemStack create() {
        return template.create();
    }
}
