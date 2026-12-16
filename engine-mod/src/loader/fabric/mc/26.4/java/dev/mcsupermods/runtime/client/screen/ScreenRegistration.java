package dev.mcsupermods.runtime.client.screen;

import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.core.WritableRegistry;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.MenuAccess;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuType;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): registers the screen of a menu type. 26.4: menu screens are the
 * built-in client registry {@code BuiltInClientRegistries.MENU_SCREEN}, which {@code MenuScreens.register} takes
 * first (on the release as a {@code WritableRegistry}, which the built-in registry is: the field is typed
 * {@code Registry}, so it is cast; B1211); still private in vanilla, made accessible by fabric-transitive-access-wideners-v1 (no access widener of our
 * own). Called once at client init by {@code ScreenClient} (B1004).
 */
public final class ScreenRegistration {
    private ScreenRegistration() {}

    @SuppressWarnings("unchecked")
    public static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(
            MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor) {
        MenuScreens.register((WritableRegistry<MenuScreens.ScreenConstructor<?, ?>>) BuiltInClientRegistries.MENU_SCREEN, type, constructor);
    }
}
