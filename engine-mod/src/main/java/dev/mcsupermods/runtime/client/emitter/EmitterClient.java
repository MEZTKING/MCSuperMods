package dev.mcsupermods.runtime.client.emitter;

/**
 * Client side of particle emitters (ADR 0142): held particles, thrown items' trails and mobs' particles. Named only
 * from {@code MsmRuntimeClient}, so a dedicated server never loads it. B1001 adds the empty package and this stub; it
 * does nothing yet.
 */
public final class EmitterClient {
    private EmitterClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}; does nothing yet. */
    public static void init() {
        // B1007 starts the emitters.
    }
}
