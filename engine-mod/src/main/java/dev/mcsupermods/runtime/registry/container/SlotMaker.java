package dev.mcsupermods.runtime.registry.container;

import net.minecraft.world.Container;
import net.minecraft.world.inventory.Slot;

/**
 * Makes a slot of a shared subclass (ADR 0142, the {@code SlotFactory} seam's second form): shared code names a
 * subclass of {@code SlotFactory.VersionedSlot}, whose constructor takes a {@link SlotRole} on both versions, as
 * {@code MySlot::new}, and {@code SlotFactory.create(maker, ...)} calls it. Nothing uses it yet (B1001); the machine
 * screens of B1004 do.
 *
 * @param <S> the slot class made
 */
@FunctionalInterface
public interface SlotMaker<S extends Slot> {
    /** A slot of {@code container}'s slot {@code index}, drawn at {@code x}, {@code y}, for {@code role}. */
    S make(Container container, int index, int x, int y, SlotRole role);
}
