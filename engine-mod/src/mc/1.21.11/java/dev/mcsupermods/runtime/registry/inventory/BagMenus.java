package dev.mcsupermods.runtime.registry.inventory;

import net.minecraft.world.Container;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.inventory.DispenserMenu;
import net.minecraft.world.inventory.HopperMenu;
import net.minecraft.world.inventory.MenuType;
import net.minecraft.world.inventory.ShulkerBoxMenu;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.ItemContainerContents;

/**
 * Version seam (ADR 0038 D2, ADR 0095 D2 and D3, ADR 0158 D8): the vanilla menus a bag opens, with the click that
 * {@link BagGuard} checks turned into a version-free {@link Click} (each case named, so it holds where names are not
 * the game's own), and the inventory members the guard uses whose shapes differ between versions. 1.21.11 (checked with
 * {@code javap}, 2026-12-16): a click is a {@code ClickType}; an item put back into the player's inventory says whether
 * to send the slot ({@code true}, the server's change); stored contents have no {@code size()}, so their stream is
 * counted.
 */
public final class BagMenus {
    private BagMenus() {}

    /** A click in a menu, vanilla's kinds by their names. */
    public enum Click {
        PICKUP, QUICK_MOVE, SWAP, CLONE, THROW, QUICK_CRAFT, PICKUP_ALL
    }

    /** The version-free kind of {@code input}. */
    static Click click(ClickType input) {
        return switch (input) {
            case PICKUP -> Click.PICKUP;
            case QUICK_MOVE -> Click.QUICK_MOVE;
            case SWAP -> Click.SWAP;
            case CLONE -> Click.CLONE;
            case THROW -> Click.THROW;
            case QUICK_CRAFT -> Click.QUICK_CRAFT;
            case PICKUP_ALL -> Click.PICKUP_ALL;
        };
    }

    /** Vanilla's {@code ChestMenu} with its click turned into a {@link Click}. */
    public abstract static class Chest extends ChestMenu {
        protected Chest(MenuType<?> type, int id, Inventory inventory, Container container, int rows) {
            super(type, id, inventory, container, rows);
        }

        /** Whether the click must do nothing (before vanilla handles it). */
        protected abstract boolean clickRefused(int slotId, int button, Click click, Player player);

        /** After every click vanilla handled. */
        protected abstract void clickDone(Player player);

        @Override
        public void clicked(int slotId, int button, ClickType input, Player player) {
            if (clickRefused(slotId, button, click(input), player)) {
                return;
            }
            super.clicked(slotId, button, input, player);
            clickDone(player);
        }
    }

    /** Vanilla's {@code DispenserMenu} with its click turned into a {@link Click}. */
    public abstract static class Dispenser extends DispenserMenu {
        protected Dispenser(int id, Inventory inventory, Container container) {
            super(id, inventory, container);
        }

        /** Whether the click must do nothing (before vanilla handles it). */
        protected abstract boolean clickRefused(int slotId, int button, Click click, Player player);

        /** After every click vanilla handled. */
        protected abstract void clickDone(Player player);

        @Override
        public void clicked(int slotId, int button, ClickType input, Player player) {
            if (clickRefused(slotId, button, click(input), player)) {
                return;
            }
            super.clicked(slotId, button, input, player);
            clickDone(player);
        }
    }

    /** Vanilla's {@code HopperMenu} with its click turned into a {@link Click}. */
    public abstract static class Hopper extends HopperMenu {
        protected Hopper(int id, Inventory inventory, Container container) {
            super(id, inventory, container);
        }

        /** Whether the click must do nothing (before vanilla handles it). */
        protected abstract boolean clickRefused(int slotId, int button, Click click, Player player);

        /** After every click vanilla handled. */
        protected abstract void clickDone(Player player);

        @Override
        public void clicked(int slotId, int button, ClickType input, Player player) {
            if (clickRefused(slotId, button, click(input), player)) {
                return;
            }
            super.clicked(slotId, button, input, player);
            clickDone(player);
        }
    }

    /** Vanilla's {@code ShulkerBoxMenu} with its click turned into a {@link Click}. */
    public abstract static class Shulker extends ShulkerBoxMenu {
        protected Shulker(int id, Inventory inventory, Container container) {
            super(id, inventory, container);
        }

        /** Whether the click must do nothing (before vanilla handles it). */
        protected abstract boolean clickRefused(int slotId, int button, Click click, Player player);

        /** After every click vanilla handled. */
        protected abstract void clickDone(Player player);

        @Override
        public void clicked(int slotId, int button, ClickType input, Player player) {
            if (clickRefused(slotId, button, click(input), player)) {
                return;
            }
            super.clicked(slotId, button, input, player);
            clickDone(player);
        }
    }

    /** Puts {@code stack} back into {@code player}'s inventory as the server's change (dropped when it does not fit). */
    static void placeBack(Player player, ItemStack stack) {
        player.getInventory().placeItemBackInInventory(stack, true);
    }

    /** How many slots {@code contents} stores, up to its last item. */
    static int size(ItemContainerContents contents) {
        return (int) contents.stream().count();
    }
}
