package dev.mcsupermods.runtime.gametest;

import com.mojang.logging.LogUtils;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.neoforged.neoforge.client.event.ScreenEvent;
import net.neoforged.neoforge.common.NeoForge;
import org.slf4j.Logger;

/**
 * The NeoForge client start (ADR 0159 D4 as decided at the fold, D-i; B1410): NeoForge has no client GameTests, so CI
 * starts a NeoForge client with the runtime and the GameTest mod under Xvfb and checks that it reaches the title screen.
 * The first time the title screen is set up this logs {@value #LINE}, and quits the game when the system property
 * {@value #QUIT_PROPERTY} is {@code true} (the run {@code clientStart} of {@code engine-mod/neoforge}). Only the client
 * loads this class.
 */
final class ClientStartCheck {
    private ClientStartCheck() {}

    private static final Logger LOGGER = LogUtils.getLogger();

    /** The line the client start's check looks for. */
    static final String LINE = "[msm_runtime_gametest] NeoForge client start: the title screen";

    /** The system property that makes the client quit at the title screen. */
    static final String QUIT_PROPERTY = "msm.clientStart.quit";

    private static boolean reached;

    static void listen() {
        NeoForge.EVENT_BUS.addListener(ScreenEvent.Init.Post.class, event -> {
            if (reached) {
                return;
            }
            if (!(event.getScreen() instanceof TitleScreen)) {
                LOGGER.info("[msm_runtime_gametest] NeoForge client start: a screen before the title screen, {}",
                        event.getScreen().getClass().getName());
                return;
            }
            reached = true;
            LOGGER.info(LINE);
            if (Boolean.getBoolean(QUIT_PROPERTY)) {
                Minecraft.getInstance().stop();
            }
        });
    }
}
