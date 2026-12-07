package dev.mcsupermods.runtime.registry.machine;

import java.util.stream.IntStream;

/**
 * The slots of a machine's block entity (ADR 0075 D1, ADR 0142 D3): the inputs first, then the fuel slot when there is
 * one, then the outputs. A machine without a screen of its own has the furnace's three ({@link #FURNACE}: input 0, fuel
 * 1, output 2; the fuel slot is there for every power, as the vanilla furnace menu needs three slots, and takes fuel only
 * with {@code power: fuel}); a machine with a screen has {@code slots}' inputs and outputs and a fuel slot only with
 * {@code power: fuel}. Pure: no Minecraft class.
 *
 * @param inputs input slots, 1 to 4
 * @param fuel whether there is a fuel slot (after the inputs)
 * @param outputs output slots, 1 to 4
 */
public record MachineLayout(int inputs, boolean fuel, int outputs) {
    /** The furnace's three slots, for a machine without a screen of its own. */
    public static final MachineLayout FURNACE = new MachineLayout(1, true, 1);

    public MachineLayout {
        if (inputs < 1 || inputs > 4 || outputs < 1 || outputs > 4) {
            throw new IllegalArgumentException("inputs " + inputs + " and outputs " + outputs + " (each 1 to 4)");
        }
    }

    /** The number of slots. */
    public int size() {
        return inputs + (fuel ? 1 : 0) + outputs;
    }

    /** The input slots in order. */
    public int[] inputSlots() {
        return IntStream.range(0, inputs).toArray();
    }

    /** The fuel slot, or -1 when there is none. */
    public int fuelSlot() {
        return fuel ? inputs : -1;
    }

    /** The output slots in order. */
    public int[] outputSlots() {
        int first = inputs + (fuel ? 1 : 0);
        return IntStream.range(first, first + outputs).toArray();
    }

    /** Whether {@code slot} is an input slot. */
    public boolean isInput(int slot) {
        return slot >= 0 && slot < inputs;
    }

    /** Whether {@code slot} is an output slot. */
    public boolean isOutput(int slot) {
        int first = inputs + (fuel ? 1 : 0);
        return slot >= first && slot < first + outputs;
    }
}
