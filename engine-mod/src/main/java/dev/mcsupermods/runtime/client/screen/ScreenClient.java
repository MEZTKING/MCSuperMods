package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.registry.screen.MsmScreens;

/**
 * Client side of project screens (ADR 0142 D2, B1004): registers {@link MsmScreen} as the screen of the menu type
 * {@code msm_runtime:screen} (B1003) through the {@code ScreenRegistration} seam. Named only from
 * {@code MsmRuntimeClient}, so a dedicated server never loads it.
 */
public final class ScreenClient {
    private ScreenClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}, after the common init registered the menu type. */
    public static void init() {
        try {
            ScreenRegistration.register(MsmScreens.menuType(), MsmScreen::new);
        } catch (IllegalStateException e) {
            MsmRuntime.LOGGER.error("[{}] project screens are off: {}", MsmRuntime.MOD_ID, e.getMessage());
        }
    }
}
