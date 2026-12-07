package dev.mcsupermods.runtime.registry.machine;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.BiPredicate;
import java.util.function.Predicate;
import net.minecraft.util.RandomSource;

/**
 * The matching rules of a machine recipe with several inputs and results (ADR 0142 D3), apart from items and recipes so
 * JUnit runs them: an assignment of a recipe's inputs to input slots, shapeless, and the chance rolls of its results.
 */
public final class MachineMatching {
    private MachineMatching() {}

    /**
     * Assigns each of {@code needs} to a different slot of {@code slots} that {@code fits} it, shapeless (any order), and
     * every slot that is not {@code empty} must be used: vanilla's shapeless rule, so an item no input asks for blocks the
     * recipe. Returns the slot of each need in the order of {@code needs}, or empty when there is no such assignment.
     */
    public static <N, S> Optional<int[]> assign(List<N> needs, List<S> slots, BiPredicate<N, S> fits, Predicate<S> empty) {
        int filled = 0;
        for (S slot : slots) {
            if (!empty.test(slot)) {
                filled++;
            }
        }
        if (needs.isEmpty() || filled != needs.size()) {
            return Optional.empty();
        }
        int[] chosen = new int[needs.size()];
        boolean[] used = new boolean[slots.size()];
        return place(0, needs, slots, fits, empty, chosen, used) ? Optional.of(chosen) : Optional.empty();
    }

    private static <N, S> boolean place(int need, List<N> needs, List<S> slots, BiPredicate<N, S> fits, Predicate<S> empty,
            int[] chosen, boolean[] used) {
        if (need == needs.size()) {
            return true;
        }
        for (int slot = 0; slot < slots.size(); slot++) {
            if (!used[slot] && !empty.test(slots.get(slot)) && fits.test(needs.get(need), slots.get(slot))) {
                used[slot] = true;
                chosen[need] = slot;
                if (place(need + 1, needs, slots, fits, empty, chosen, used)) {
                    return true;
                }
                used[slot] = false;
            }
        }
        return false;
    }

    /**
     * Which results are made this time: one roll of {@code random} per result whose chance is below 1, in order (a chance
     * of 1 is always made and takes no roll; 0 is never made).
     */
    public static List<Boolean> rolls(List<Float> chances, RandomSource random) {
        List<Boolean> out = new ArrayList<>(chances.size());
        for (float chance : chances) {
            out.add(chance >= 1.0f || random.nextFloat() < chance);
        }
        return List.copyOf(out);
    }
}
