// Copied by MCSuperMods from its runtime (msm_runtime 1.5.24; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.registry.display;

import msm_test.msm.MsmRuntime;
import io.netty.buffer.ByteBuf;
import net.minecraft.core.BlockPos;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.Identifier;

/**
 * The clientbound {@code msm_test:block_anim_v1} payload (ADR 0142 D4, D12): play a display model's animation once
 * at a block. Sent by {@link BlockDisplays#playAnimation} to the players tracking the block's chunk; received by
 * {@code client.blockentity.BlockEntityClient}. Nothing is serverbound.
 *
 * <p>Wire format: the block position ({@code BlockPos.STREAM_CODEC}), then the animation's name in the display's
 * animation file as UTF-8 of at most {@link #MAX_NAME} characters. The name, not an index, is sent because a dedicated
 * server never reads the client's animation files (B1005: a script may name any animation of the file).
 *
 * @param pos       the display block
 * @param animation the animation's name in the display model's animation file
 */
public record BlockAnimPayload(BlockPos pos, String animation) implements CustomPacketPayload {
    /** Longest animation name. */
    public static final int MAX_NAME = 256;

    public static final Type<BlockAnimPayload> TYPE = new Type<>(Identifier.fromNamespaceAndPath(MsmRuntime.MOD_ID, "block_anim_v1"));

    public static final StreamCodec<ByteBuf, BlockAnimPayload> CODEC = StreamCodec.composite(
            BlockPos.STREAM_CODEC, BlockAnimPayload::pos,
            ByteBufCodecs.stringUtf8(MAX_NAME), BlockAnimPayload::animation,
            BlockAnimPayload::new);

    public BlockAnimPayload {
        if (animation.isEmpty() || animation.length() > MAX_NAME) {
            throw new IllegalArgumentException("a block_anim_v1 animation name has 1 to " + MAX_NAME + " characters");
        }
    }

    @Override
    public Type<BlockAnimPayload> type() {
        return TYPE;
    }
}
