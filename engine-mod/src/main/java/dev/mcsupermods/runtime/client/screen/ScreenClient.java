package dev.mcsupermods.runtime.client.screen;

/**
 * Client side of project screens (ADR 0142 D2): the screens of containers and machines named by their {@code screen}
 * field. Named only from {@code MsmRuntimeClient}, so a dedicated server never loads it. B1001 adds the empty package
 * and this stub; it does nothing yet.
 */
public final class ScreenClient {
    private ScreenClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}; does nothing yet. */
    public static void init() {
        // B1004 registers the screen of the menu type msm_runtime:screen (B1003) through ScreenRegistration.
    }
}
