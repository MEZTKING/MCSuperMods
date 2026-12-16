package dev.mcsupermods.runtime.registry.screen;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.MenuConstructor;
import net.minecraft.world.inventory.MenuType;
import net.neoforged.neoforge.common.extensions.IMenuTypeExtension;

/**
 * The menu type that sends opening data with the menu, and the provider that hands the data over, NeoForge (ADR 0142 D2;
 * ADR 0159 D3; B1408): NeoForge's extended menu type reads the data from the open packet's buffer, which the provider
 * writes through NeoForge's {@code writeClientSideData}, so vanilla's {@code openMenu} sends it.
 */
public final class ScreenMenus {
    private ScreenMenus() {}

    /** The runtime's screen menu type. */
    public static MenuType<MsmScreenMenu> create() {
        return IMenuTypeExtension.create((id, inventory, buffer) -> MsmScreenMenu.client(id, inventory, ScreenOpening.STREAM_CODEC.decode(buffer)));
    }

    /** A provider named {@code name} that opens {@code constructor}'s menu and sends {@code opening} with it. */
    public static MenuProvider provider(Component name, ScreenOpening opening, MenuConstructor constructor) {
        return new Provider(name, opening, constructor);
    }

    private record Provider(Component name, ScreenOpening opening, MenuConstructor constructor) implements MenuProvider {
        @Override
        public Component getDisplayName() {
            return name;
        }

        @Override
        public AbstractContainerMenu createMenu(int id, Inventory inventory, Player player) {
            return constructor.createMenu(id, inventory, player);
        }

        @Override
        public void writeClientSideData(AbstractContainerMenu menu, RegistryFriendlyByteBuf buffer) {
            ScreenOpening.STREAM_CODEC.encode(buffer, opening);
        }
    }
}
