package dev.mcsupermods.runtime.registry.screen;

import io.netty.buffer.ByteBuf;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.resources.Identifier;

/**
 * The opening data of the menu type {@code msm_runtime:screen} (ADR 0142 D2, B1000 CS1): the screen's id and the block
 * entity's slot count, sent with the open packet so the client builds the same slots.
 *
 * @param screen the screen definition's id
 * @param slots the block entity's slot count
 */
public record ScreenOpening(Identifier screen, int slots) {
    public static final StreamCodec<ByteBuf, ScreenOpening> STREAM_CODEC = StreamCodec.composite(
            Identifier.STREAM_CODEC, ScreenOpening::screen,
            ByteBufCodecs.VAR_INT, ScreenOpening::slots,
            ScreenOpening::new);
}
