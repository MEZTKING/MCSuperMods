package dev.mcsupermods.runtime.client.screen;

import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.MenuAccess;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuType;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): registers the screen of a menu type. 26.4: menu screens are the
 * built-in client registry {@code BuiltInClientRegistries.MENU_SCREEN}, which {@code MenuScreens.register} takes
 * first; still private in vanilla, made accessible by fabric-transitive-access-wideners-v1 (no access widener of our
 * own). Nothing calls it yet (B1001); B1004 does from {@code ScreenClient}.
 */
public final class ScreenRegistration {
    private ScreenRegistration() {}

    public static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(
            MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor) {
        MenuScreens.register(BuiltInClientRegistries.MENU_SCREEN, type, constructor);
    }
}
