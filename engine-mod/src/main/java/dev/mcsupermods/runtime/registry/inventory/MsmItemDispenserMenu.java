package dev.mcsupermods.runtime.registry.inventory;

import net.minecraft.world.Container;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;

/**
 * A dispenser bag (nine slots in a square): vanilla's dispenser menu. Overrides {@code clicked}, {@code quickMoveStack},
 * {@code stillValid} and {@code removed} only, each through {@link BagGuard} (ADR 0095 D2, D3); no {@code Slot} of
 * our own.
 */
public class MsmItemDispenserMenu extends BagMenus.Dispenser implements BagGuard.Menu {
    private final BagGuard guard;

    MsmItemDispenserMenu(int id, Inventory inventory, Container container, BagGuard guard) {
        super(id, inventory, container);
        this.guard = guard;
    }

    @Override
    public BagGuard guard() {
        return guard;
    }

    @Override
    protected boolean clickRefused(int slotId, int button, BagMenus.Click click, Player player) {
        return !guard.stillValid(player) || guard.refuses(this, slotId, button, click);
    }

    @Override
    protected void clickDone(Player player) {
        guard.afterClick(player);
    }

    @Override
    public ItemStack quickMoveStack(Player player, int index) {
        return guard.refusesQuickMove(this, index) ? ItemStack.EMPTY : super.quickMoveStack(player, index);
    }

    @Override
    public boolean stillValid(Player player) {
        return guard.stillValid(player) && super.stillValid(player);
    }

    @Override
    public void removed(Player player) {
        super.removed(player);
        guard.closed();
    }
}
