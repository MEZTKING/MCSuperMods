package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.registry.container.SlotRole;
import java.util.ArrayList;
import java.util.List;

/**
 * Where a shift-click in a screen of our own tries to put the clicked stack (ADR 0142 D2), written from the order
 * observed on vanilla's furnace (B1000 CS5) and chest menus, not from vanilla's code. Pure: JUnit runs every row of
 * CS5's table, and the Screen Studio's Run it (B1010) can mirror it.
 *
 * <ul>
 *   <li>From an {@code output} slot: the hotbar from its last slot, then the inventory from its last slot (CS5: the
 *       iron ingot lands in hotbar 38).
 *   <li>From a {@code storage} slot: the same, as a chest moves its items (the last hotbar slot first).
 *   <li>From an {@code input} or {@code fuel} slot: the inventory from its first slot, then the hotbar (CS5: raw iron
 *       and coal land in inventory 3).
 *   <li>From the player's slots: every {@code storage} and {@code input} slot in order when the block takes the item
 *       there ({@code takenByInput}: a machine's recipes take it, or any item for a container), then the {@code fuel}
 *       slots when it burns; an item that both smelts and burns goes to the input first (CS5: the oak log). An item no
 *       block slot takes moves between the inventory and the hotbar (CS5: dirt).
 * </ul>
 *
 * <p>The mover ({@code MsmScreenMenu}) first tops up stacks of the same item along the order, then fills the first
 * empty slot that takes it; slots that refuse the item are skipped.
 */
public final class QuickMoveOrder {
    private QuickMoveOrder() {}

    /**
     * The menu slots, in the order to try, for a shift-click on menu slot {@code from} of a menu whose slots have
     * {@code roles}; empty when the stack goes nowhere (for example the block's slot with the player's inventory hidden).
     *
     * @param takenByInput whether the block's {@code storage} and {@code input} slots take the stack (ignored for a
     *     click on a block slot)
     * @param burns whether the stack is a fuel (ignored for a click on a block slot)
     */
    public static List<Integer> targets(List<SlotRole> roles, int from, boolean takenByInput, boolean burns) {
        List<Integer> inventory = indicesOf(roles, SlotRole.PLAYER_INVENTORY);
        List<Integer> hotbar = indicesOf(roles, SlotRole.PLAYER_HOTBAR);
        List<Integer> out = new ArrayList<>();
        switch (roles.get(from)) {
            case OUTPUT, STORAGE -> {
                out.addAll(hotbar.reversed());
                out.addAll(inventory.reversed());
            }
            case INPUT, FUEL -> {
                out.addAll(inventory);
                out.addAll(hotbar);
            }
            case PLAYER_INVENTORY, PLAYER_HOTBAR -> {
                if (takenByInput) {
                    for (int i = 0; i < roles.size(); i++) {
                        if (roles.get(i) == SlotRole.STORAGE || roles.get(i) == SlotRole.INPUT) {
                            out.add(i);
                        }
                    }
                }
                if (burns) {
                    out.addAll(indicesOf(roles, SlotRole.FUEL));
                }
                if (out.isEmpty()) {
                    out.addAll(roles.get(from) == SlotRole.PLAYER_INVENTORY ? hotbar : inventory);
                }
            }
        }
        return List.copyOf(out);
    }

    private static List<Integer> indicesOf(List<SlotRole> roles, SlotRole role) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < roles.size(); i++) {
            if (roles.get(i) == role) {
                out.add(i);
            }
        }
        return out;
    }
}
