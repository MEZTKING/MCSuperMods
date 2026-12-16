package dev.mcsupermods.runtime.registry.screen;

import net.fabricmc.fabric.api.menu.v1.ExtendedMenuProvider;
import net.fabricmc.fabric.api.menu.v1.ExtendedMenuType;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuConstructor;
import net.minecraft.world.inventory.MenuType;

/**
 * Version seam (ADR 0038 D2, ADR 0142 D2, ADR 0158 D8): Fabric's menu type that sends opening data with the menu, and the
 * provider that hands the data over; the module was renamed between versions. 26.x: {@code menu.v1}'s
 * {@link ExtendedMenuType} and {@link ExtendedMenuProvider}.
 */
public final class ScreenMenus {
    private ScreenMenus() {}

    /** The menu type {@code msm_runtime:screen}, not yet registered: the client builds its menu from the opening. */
    public static MenuType<MsmScreenMenu> create() {
        return new ExtendedMenuType<>(MsmScreenMenu::client, ScreenOpening.STREAM_CODEC);
    }

    /** A menu provider that also sends {@code opening}, as Fabric's extended menu type needs. */
    public static MenuProvider provider(Component name, ScreenOpening opening, MenuConstructor constructor) {
        return new Provider(name, opening, constructor);
    }

    private record Provider(Component name, ScreenOpening opening, MenuConstructor constructor) implements ExtendedMenuProvider<ScreenOpening> {
        @Override
        public ScreenOpening getScreenOpeningData(ServerPlayer player) {
            return opening;
        }

        @Override
        public Component getDisplayName() {
            return name;
        }

        @Override
        public AbstractContainerMenu createMenu(int id, Inventory inventory, Player player) {
            return constructor.createMenu(id, inventory, player);
        }
    }
}
