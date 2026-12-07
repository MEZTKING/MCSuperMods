package dev.mcsupermods.runtime.client.blockentity;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.registry.display.BlockAnimPayload;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayNetworking;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;

/**
 * Client side of block displays (ADR 0142 D4): one {@link MsmDisplayRenderer} per display block of
 * {@link BlockDisplays#entries()}, registered through the version seam {@link BlockEntityRendererRegistration}, and the
 * receiver of {@code msm_runtime:block_anim_v1} ({@link BlockAnimPayload}), which plays the named animation once at the
 * block. Named only from {@code MsmRuntimeClient}, so a dedicated server never loads it.
 */
public final class BlockEntityClient {
    private BlockEntityClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}, after the server half registered the displays. */
    public static void init() {
        int count = 0;
        for (BlockDisplays.Entry entry : BlockDisplays.entries()) {
            register(entry.type(), entry);
            count++;
        }
        ClientPlayNetworking.registerGlobalReceiver(BlockAnimPayload.TYPE, (payload, context) -> play(payload));
        MsmRuntime.LOGGER.info("[{}] registered {} display renderer(s)", MsmRuntime.MOD_ID, count);
    }

    private static <T extends BlockEntity> void register(BlockEntityType<T> type, BlockDisplays.Entry entry) {
        BlockEntityRendererRegistration.<BlockEntity, MsmDisplayRenderer.State>register(type,
                context -> new MsmDisplayRenderer(context, entry));
    }

    /** Plays the payload's animation at its block; nothing when the block there shows no model (logged by the renderer). */
    static void play(BlockAnimPayload payload) {
        ClientLevel level = Minecraft.getInstance().level;
        if (level == null) {
            return;
        }
        BlockEntity blockEntity = level.getBlockEntity(payload.pos());
        if (blockEntity != null) {
            MsmDisplayRenderer.trigger(blockEntity, payload.animation());
        }
    }
}
