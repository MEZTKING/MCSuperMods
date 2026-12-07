package dev.mcsupermods.runtime.registry.container;

import net.minecraft.world.Container;
import net.minecraft.world.inventory.Slot;

/**
 * Version seam (ADR 0142, B1000's "Seams"): makes a menu slot for a {@link SlotRole}. 26.4's {@code Slot} takes a
 * {@code Slot.Section} ({@code Slot(Container, int, int, int, Slot.Section)}), which drives its quick-move and hover
 * rules: storage {@code CONTAINER}, every input {@code INPUT}, fuel {@code FUEL}, output {@code RESULT}, the player's
 * {@code INVENTORY} and {@code HOTBAR} (ADR 0142 as amended). Shared slot subclasses extend {@link VersionedSlot} and
 * are made through {@link SlotMaker}. {@code registry.screen.MsmScreenMenu} makes its slots here (B1003).
 */
public final class SlotFactory {
    private SlotFactory() {}

    /** A plain slot of {@code container}'s slot {@code index} at {@code x}, {@code y}. */
    public static Slot create(Container container, int index, int x, int y, SlotRole role) {
        return new VersionedSlot(container, index, x, y, role);
    }

    /** A slot made by {@code maker}, for a shared subclass of {@link VersionedSlot}. */
    public static <S extends Slot> S create(SlotMaker<S> maker, Container container, int index, int x, int y, SlotRole role) {
        return maker.make(container, index, x, y, role);
    }

    /** Vanilla's section of a role. */
    static Slot.Section section(SlotRole role) {
        return switch (role) {
            case STORAGE -> Slot.Section.CONTAINER;
            case INPUT -> Slot.Section.INPUT;
            case FUEL -> Slot.Section.FUEL;
            case OUTPUT -> Slot.Section.RESULT;
            case PLAYER_INVENTORY -> Slot.Section.INVENTORY;
            case PLAYER_HOTBAR -> Slot.Section.HOTBAR;
        };
    }

    /** A slot whose constructor takes a {@link SlotRole} on both versions, for shared subclasses. */
    public static class VersionedSlot extends Slot {
        public VersionedSlot(Container container, int index, int x, int y, SlotRole role) {
            super(container, index, x, y, section(role));
        }
    }
}
