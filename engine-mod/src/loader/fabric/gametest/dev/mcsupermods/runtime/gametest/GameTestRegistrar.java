package dev.mcsupermods.runtime.gametest;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.event.registry.DynamicRegistrySetupCallback;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.entrypoint.EntrypointContainer;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestInstance;
import net.minecraft.resources.Identifier;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): the Fabric registrar, the GameTest mod's {@code main} entrypoint.
 * It runs {@link GameTestMod#initialise}, then registers every test of the test classes listed under the GameTest
 * mod's {@code msm-gametest} entrypoint (one instance each, made by Fabric Loader, in the listed order) as Fabric API
 * registers its own annotation's: the test functions at mod initialisation, and the test instances in the test
 * instance registry each time a server loads its registries ({@link DynamicRegistrySetupCallback}, before the data
 * packs' entries, whose test environments the instances name and which bind them). Fabric API's test runner, its
 * report and its structures (an empty {@link GameTest#structure} is {@code fabric-gametest-api-v1:empty}) are used as
 * before; Fabric's client GameTests keep Fabric's own route ({@code fabric-client-gametest}).
 */
public final class GameTestRegistrar implements ModInitializer {
    /** The GameTest mod's entrypoint that lists the test classes. */
    static final String ENTRYPOINT = "msm-gametest";

    /** Fabric API's empty test structure, for a test that names none. */
    static final Identifier EMPTY_STRUCTURE = Identifier.fromNamespaceAndPath("fabric-gametest-api-v1", "empty");

    private static List<GameTests.Test> tests;

    @Override
    public void onInitialize() {
        GameTestMod.initialise();
        for (GameTests.Test test : tests()) {
            Registry.register(BuiltInRegistries.TEST_FUNCTION, test.id(), test.function());
        }
        DynamicRegistrySetupCallback.EVENT.register(view -> view.getOptional(Registries.TEST_INSTANCE).ifPresent(instances -> {
            Registry<?> environments = view.getOptional(Registries.TEST_ENVIRONMENT)
                    .orElseThrow(() -> new IllegalStateException("the test instances are loaded without the test environments"));
            register(instances, environments);
        }));
    }

    /** Every test of the listed test classes, found once. */
    private static synchronized List<GameTests.Test> tests() {
        if (tests == null) {
            List<GameTests.Test> found = new ArrayList<>();
            for (EntrypointContainer<Object> entrypoint : FabricLoader.getInstance().getEntrypointContainers(ENTRYPOINT, Object.class)) {
                found.addAll(GameTests.of(entrypoint.getProvider().getMetadata().getId(), entrypoint.getEntrypoint()));
            }
            tests = List.copyOf(found);
        }
        return tests;
    }

    private static void register(Registry<GameTestInstance> instances, Registry<?> environments) {
        for (GameTests.Test test : tests()) {
            GameTest annotation = test.annotation();
            Holder<?> environment = GameTestInstances.environment(environments, Identifier.parse(annotation.environment()));
            Identifier structure = annotation.structure().isEmpty() ? EMPTY_STRUCTURE : Identifier.parse(annotation.structure());
            Registry.register(instances, test.id(), GameTestInstances.create(test.id(), annotation, structure, environment));
        }
    }
}
