package dev.mcsupermods.runtime.client.mob;

/**
 * Client side of project mobs (ADR 0142): held items in a mob's hands and variant models. Named only from {@code
 * MsmRuntimeClient}, so a dedicated server never loads it. B1001 adds the empty package and this stub; it does nothing
 * yet.
 */
public final class MobClient {
    private MobClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}; does nothing yet. */
    public static void init() {
        // B1006 adds the hand layer and the variant models.
    }
}
