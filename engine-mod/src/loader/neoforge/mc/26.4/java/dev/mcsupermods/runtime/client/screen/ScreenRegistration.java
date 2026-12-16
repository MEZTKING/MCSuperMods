package dev.mcsupermods.runtime.client.screen;

import dev.mcsupermods.runtime.platform.ClientEvents;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.MenuAccess;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuType;

/**
 * Registers a menu type's screen, NeoForge 26.4 (ADR 0159 D3; B1400 S2; B1408): an entry of the client registry of menu
 * screens under the menu type's id, through NeoForge's dependent client register (26.3's NeoForge has
 * {@code RegisterMenuScreensEvent} instead).
 */
public final class ScreenRegistration {
    private ScreenRegistration() {}

    /** Opens menus of {@code type} in the screen {@code constructor} makes. */
    public static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(
            MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor) {
        ClientEvents.menuScreens().register(BuiltInRegistries.MENU.wrapAsHolder(type), () -> constructor);
    }
}
