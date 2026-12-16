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
 * {@link GameTest}. 26.x: {@code TestData} takes the dimension and the padding, and a test environment definition is
 * generic.
 */
final class GameTestInstances {
    private GameTestInstances() {}

    /**
     * The test environment {@code id} of {@code environments} (the test environment registry while the game is still
     * loading it): a holder bound when the environment's data is registered.
     */
    @SuppressWarnings("unchecked")
    static Holder<?> environment(Registry<?> environments, Identifier id) {
        return ((WritableRegistry<TestEnvironmentDefinition<?>>) environments).createRegistrationLookup()
                .getOrThrow(ResourceKey.create(Registries.TEST_ENVIRONMENT, id));
    }

    /** The function test instance of {@code test}, run by the test function {@code id}, in {@code structure}. */
    @SuppressWarnings("unchecked")
    static GameTestInstance create(Identifier id, GameTest test, Identifier structure, Holder<?> environment) {
        TestData<Holder<TestEnvironmentDefinition<?>>> data = new TestData<>(
                (Holder<TestEnvironmentDefinition<?>>) environment,
                ResourceKey.create(Registries.DIMENSION, Identifier.parse(test.dimension())),
                structure,
                test.maxTicks(),
                test.setupTicks(),
                test.required(),
                GameTests.rotation(test),
                test.manualOnly(),
                test.maxAttempts(),
                test.requiredSuccesses(),
                test.skyAccess(),
                test.padding());
        return new FunctionGameTestInstance(ResourceKey.create(Registries.TEST_FUNCTION, id), data);
    }
}
