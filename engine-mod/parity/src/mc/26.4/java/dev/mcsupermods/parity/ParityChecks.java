package dev.mcsupermods.parity;

import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam (ADR 0038 D2, ADR 0163 D4; ADR 0158 F7): the parity tests' one value check. Every test names the value it
 * expects first and the value it read second, and this class hands both to the game's {@code assertValueEqual} in the
 * order the version takes them, so a failure reads expected and actual the right way round on every version. Pass and
 * fail are the game's own ({@code Object.equals}). 26.4 (checked with {@code javap}, 2026-12-17) takes
 * {@code assertValueEqual(actual, expected, what)} and fails with "Expected (what) to be (expected): was (actual)";
 * 1.21.11 takes the two values the other way round.
 */
public final class ParityChecks {
    private ParityChecks() {}

    /** Fails the test with the game's message unless {@code actual} equals {@code expected}. */
    public static <N> void equal(GameTestHelper helper, N expected, N actual, String what) {
        helper.assertValueEqual(actual, expected, what);
    }
}
