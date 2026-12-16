package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.MenuAccess;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuType;

/**
 * The menu screen seam, NeoForge 26.3 (ADR 0159 D3; B1408): screens through NeoForge's {@code RegisterMenuScreensEvent}
 * (26.4's NeoForge has a client registry of them).
 */
public final class ScreenRegistration {
    private ScreenRegistration() {}

    /** Opens menus of {@code type} in the screen {@code constructor} makes. */
    public static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(
            MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor) {
        ClientEvents.menuScreens().add(event -> event.register(type, constructor));
    }
}
