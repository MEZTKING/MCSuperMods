package dev.mcsupermods.runtime.client.screen;

import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.MenuAccess;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuType;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): registers the screen of a menu type. 26.3: vanilla's private
 * {@code MenuScreens.register(type, constructor)}, made accessible by fabric-transitive-access-wideners-v1 (no access
 * widener of our own). Nothing calls it yet (B1001); B1004 does from {@code ScreenClient}.
 */
public final class ScreenRegistration {
    private ScreenRegistration() {}

    public static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(
            MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor) {
        MenuScreens.register(type, constructor);
    }
}
