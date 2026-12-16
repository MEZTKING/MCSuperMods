package dev.mcsupermods.runtime.registry.container;

import net.minecraft.world.Container;
import net.minecraft.world.inventory.Slot;

/**
 * Version seam (ADR 0142, B1000's "Seams"): makes a menu slot for a {@link SlotRole}. 26.3's {@code Slot} has no role
 * ({@code Slot(Container, int, int, int)}), so the role is dropped here; 26.4's twin passes vanilla's
 * {@code Slot.Section}. Shared slot subclasses extend {@link VersionedSlot} and are made through {@link SlotMaker}.
 * {@code registry.screen.MsmScreenMenu} makes its slots here (B1003).
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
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

    /** A slot whose constructor takes a {@link SlotRole} on both versions, for shared subclasses. */
    public static class VersionedSlot extends Slot {
        public VersionedSlot(Container container, int index, int x, int y, SlotRole role) {
            super(container, index, x, y);
        }
    }
}
