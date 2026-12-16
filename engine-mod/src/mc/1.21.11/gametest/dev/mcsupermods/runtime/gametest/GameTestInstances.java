package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.WritableRegistry;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.FunctionGameTestInstance;
import net.minecraft.gametest.framework.GameTestInstance;
import net.minecraft.gametest.framework.TestData;
import net.minecraft.gametest.framework.TestEnvironmentDefinition;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;

/**
 * Version seam for the GameTest registrars (ADR 0038 D2, ADR 0159 D4; B1405): a GameTest's test instance from MSM's
 * {@link GameTest}. 1.21.11 (checked with {@code javap}, 2026-12-16): {@code TestData} has no dimension and no padding,
 * and a test environment definition is not generic, so a test that asks for another dimension or padding is refused.
 */
final class GameTestInstances {
    private GameTestInstances() {}

    /**
     * The test environment {@code id} of {@code environments} (the test environment registry while the game is still
     * loading it): a holder bound when the environment's data is registered.
     */
    @SuppressWarnings("unchecked")
    static Holder<?> environment(Registry<?> environments, Identifier id) {
        return ((WritableRegistry<TestEnvironmentDefinition>) environments).createRegistrationLookup()
                .getOrThrow(ResourceKey.create(Registries.TEST_ENVIRONMENT, id));
    }

    /** The function test instance of {@code test}, run by the test function {@code id}, in {@code structure}. */
    @SuppressWarnings("unchecked")
    static GameTestInstance create(Identifier id, GameTest test, Identifier structure, Holder<?> environment) {
        if (!test.dimension().equals(defaultOf("dimension")) || !Integer.valueOf(test.padding()).equals(defaultOf("padding"))) {
            throw new UnsupportedOperationException("GameTest " + id + ": Minecraft 1.21.11's tests have no dimension or padding");
        }
        TestData<Holder<TestEnvironmentDefinition>> data = new TestData<>(
                (Holder<TestEnvironmentDefinition>) environment,
                structure,
                test.maxTicks(),
                test.setupTicks(),
                test.required(),
                GameTests.rotation(test),
                test.manualOnly(),
                test.maxAttempts(),
                test.requiredSuccesses(),
                test.skyAccess());
        return new FunctionGameTestInstance(ResourceKey.create(Registries.TEST_FUNCTION, id), data);
    }

    /** The default of the annotation's member {@code name}. */
    private static Object defaultOf(String name) {
        try {
            return GameTest.class.getDeclaredMethod(name).getDefaultValue();
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(e);
        }
    }
}
