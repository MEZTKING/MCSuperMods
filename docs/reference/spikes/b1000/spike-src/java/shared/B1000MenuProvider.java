package dev.mcsupermods.runtime.gametest.b1000;

import net.fabricmc.fabric.api.menu.v1.ExtendedMenuProvider;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerData;

/** B1000 spike (CS1): opens {@link B1000Menu} on the server with the opening data. */
public record B1000MenuProvider(B1000Spike.Opening opening, Container container, ContainerData data)
        implements ExtendedMenuProvider<B1000Spike.Opening> {
    @Override
    public B1000Spike.Opening getScreenOpeningData(ServerPlayer player) {
        return opening;
    }

    @Override
    public Component getDisplayName() {
        return Component.literal("B1000 screen");
    }

    @Override
    public AbstractContainerMenu createMenu(int syncId, Inventory inventory, Player player) {
        return new B1000Menu(syncId, inventory, opening, container, data);
    }
}
