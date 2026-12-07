package dev.mcsupermods.runtime.client.portal;

/**
 * Client side of project portals (ADR 0142): a portal's own overlay while the player stands in it. Named only from
 * {@code MsmRuntimeClient}, so a dedicated server never loads it. B1001 adds the empty package and this stub; it does
 * nothing yet.
 */
public final class PortalClient {
    private PortalClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}; does nothing yet. */
    public static void init() {
        // B1007 draws the overlay.
    }
}
