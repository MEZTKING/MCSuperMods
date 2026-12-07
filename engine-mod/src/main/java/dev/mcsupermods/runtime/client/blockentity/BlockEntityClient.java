package dev.mcsupermods.runtime.client.blockentity;

/**
 * Client side of block entity displays (ADR 0142): the items and models a block's {@code msm:display} shows. Named only
 * from {@code MsmRuntimeClient}, so a dedicated server never loads it. B1001 adds the empty package and this stub; it
 * does nothing yet.
 */
public final class BlockEntityClient {
    private BlockEntityClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}; does nothing yet. */
    public static void init() {
        // B1005 registers a renderer per display block through BlockEntityRendererRegistration.
    }
}
