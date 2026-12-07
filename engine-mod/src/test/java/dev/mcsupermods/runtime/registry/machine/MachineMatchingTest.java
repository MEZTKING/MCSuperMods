package dev.mcsupermods.runtime.registry.machine;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Optional;
import java.util.function.BiPredicate;
import net.minecraft.util.RandomSource;
import org.junit.jupiter.api.Test;

/**
 * Recipe matching with several inputs (shapeless) and the chance rolls of the results (seeded), ADR 0142 D3, and the
 * machine's slots ({@link MachineLayout}).
 */
class MachineMatchingTest {
    /** A need: an item name or several ("a|b") and a count. */
    private record Need(String items, int count) {}

    /** A slot's stack: an item name and a count; "" is empty. */
    private record Stack(String item, int count) {}

    private static final Stack EMPTY = new Stack("", 0);
    private static final BiPredicate<Need, Stack> FITS = (need, stack) ->
            stack.count() >= need.count() && List.of(need.items().split("\\|")).contains(stack.item());

    private static Optional<int[]> assign(List<Need> needs, List<Stack> slots) {
        return MachineMatching.assign(needs, slots, FITS, s -> s.item().isEmpty());
    }

    @Test
    void inputsMatchInAnySlotOrder() {
        List<Need> needs = List.of(new Need("iron", 1), new Need("coal", 2));
        assertArrayEquals(new int[] {0, 1}, assign(needs, List.of(new Stack("iron", 1), new Stack("coal", 2))).orElseThrow());
        assertArrayEquals(new int[] {1, 0}, assign(needs, List.of(new Stack("coal", 5), new Stack("iron", 3))).orElseThrow());
        assertArrayEquals(new int[] {2, 0}, assign(needs, List.of(new Stack("coal", 2), EMPTY, new Stack("iron", 1), EMPTY)).orElseThrow());
    }

    @Test
    void aCountShortOrAMissingInputDoesNotMatch() {
        List<Need> needs = List.of(new Need("iron", 1), new Need("coal", 2));
        assertTrue(assign(needs, List.of(new Stack("iron", 1), new Stack("coal", 1))).isEmpty());
        assertTrue(assign(needs, List.of(new Stack("iron", 1), EMPTY)).isEmpty());
    }

    @Test
    void anItemNoInputAsksForBlocksTheRecipe() {
        List<Need> needs = List.of(new Need("iron", 1));
        assertTrue(assign(needs, List.of(new Stack("iron", 1), new Stack("dirt", 1))).isEmpty());
        assertTrue(assign(List.of(), List.of(EMPTY)).isEmpty());
    }

    @Test
    void anIngredientOfSeveralItemsLeavesTheOtherSlotToTheInputThatNeedsIt() {
        List<Need> needs = List.of(new Need("iron|gold", 1), new Need("iron", 1));
        assertArrayEquals(new int[] {1, 0}, assign(needs, List.of(new Stack("iron", 1), new Stack("gold", 1))).orElseThrow());
    }

    @Test
    void chancesRollWithTheGivenRandom() {
        assertEquals(List.of(true, false), MachineMatching.rolls(List.of(1f, 0f), RandomSource.create(1)));
        assertEquals(MachineMatching.rolls(List.of(1f, 0.5f, 0.25f), RandomSource.create(42)),
                MachineMatching.rolls(List.of(1f, 0.5f, 0.25f), RandomSource.create(42)), "the same seed rolls the same");
        RandomSource random = RandomSource.create(7);
        int made = 0;
        for (int i = 0; i < 4000; i++) {
            if (MachineMatching.rolls(List.of(1f, 0.25f), random).get(1)) {
                made++;
            }
        }
        assertTrue(made > 880 && made < 1120, "a chance of 0.25 made " + made + " of 4000");
    }

    @Test
    void aCertainResultTakesNoRoll() {
        RandomSource a = RandomSource.create(3);
        RandomSource b = RandomSource.create(3);
        MachineMatching.rolls(List.of(1f, 1f, 1f), a);
        assertEquals(b.nextFloat(), a.nextFloat(), "a chance of 1 used the random");
    }

    @Test
    void aMachinesSlotsAreInputsThenFuelThenOutputs() {
        MachineLayout layout = new MachineLayout(2, true, 3);
        assertEquals(6, layout.size());
        assertArrayEquals(new int[] {0, 1}, layout.inputSlots());
        assertEquals(2, layout.fuelSlot());
        assertArrayEquals(new int[] {3, 4, 5}, layout.outputSlots());
        MachineLayout noFuel = new MachineLayout(4, false, 1);
        assertEquals(-1, noFuel.fuelSlot());
        assertArrayEquals(new int[] {4}, noFuel.outputSlots());
        assertTrue(noFuel.isInput(3) && !noFuel.isInput(4) && noFuel.isOutput(4));
        assertEquals(new MachineLayout(1, true, 1), MachineLayout.FURNACE);
        assertThrows(IllegalArgumentException.class, () -> new MachineLayout(0, false, 1));
        assertThrows(IllegalArgumentException.class, () -> new MachineLayout(1, false, 5));
    }
}
