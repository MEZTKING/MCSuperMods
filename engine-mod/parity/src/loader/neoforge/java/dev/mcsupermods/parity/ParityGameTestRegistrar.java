package dev.mcsupermods.parity;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.WritableRegistry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.event.RegisterGameTestsEvent;
import net.neoforged.neoforge.registries.RegisterEvent;

/**
 * Loader seam of the parity GameTests (ADR 0159 D4; B1413): the NeoForge registrar, the parity mod's {@code @Mod} class,
 * as the runtime's GameTest mod has (B1410). NeoForge has no {@code @GameTest} scanner, so it registers MSM's own
 * annotation as Fabric's registrar does: the test functions in the test function registry's {@link RegisterEvent}, the
 * test instances through {@link RegisterGameTestsEvent} each time a server loads its registries.
 *
 * <p>The test classes are the ones Fabric's parity mod lists under its {@code msm-gametest} entrypoint, in that order,
 * less the classes a left-out list leaves out and the Fabric-only probes in {@code src/loader/fabric}:
 * {@code engine-mod/parity/neoforge/build.gradle.kts} writes them into {@value #CLASS_LIST}, one class a line, so both
 * loaders run the same tests in the same order. The arena is an {@code .nbt} file the NeoForge build converts (NeoForge
 * does not read Fabric API's {@code gametest/structure/}), and a test that names no structure runs in
 * {@link #EMPTY_STRUCTURE}, which the build writes the size of Fabric API's empty structure.
 */
@Mod(ParityGameTestRegistrar.MOD_ID)
public final class ParityGameTestRegistrar {
    /** The parity mod's id, and the namespace of its tests' ids (as on Fabric). */
    static final String MOD_ID = "msm_parity_tests";

    /** The resource that lists the test classes. */
    static final String CLASS_LIST = "msm-gametest-classes.txt";

    /** The empty test structure for a test that names none: eight blocks of air each way, as Fabric API's. */
    static final Identifier EMPTY_STRUCTURE = Identifier.fromNamespaceAndPath(MOD_ID, "empty");

    private static List<GameTests.Test> tests;

    public ParityGameTestRegistrar(IEventBus modBus) {
        modBus.addListener(RegisterEvent.class, event -> event.register(Registries.TEST_FUNCTION, helper -> {
            for (GameTests.Test test : tests()) {
                helper.register(test.id(), test.function());
            }
        }));
        modBus.addListener(RegisterGameTestsEvent.class, ParityGameTestRegistrar::registerInstances);
    }

    /** Every test of the listed test classes, found once (each class made once, as Fabric Loader makes an entrypoint). */
    private static synchronized List<GameTests.Test> tests() {
        if (tests == null) {
            List<GameTests.Test> found = new ArrayList<>();
            for (String name : classNames()) {
                try {
                    Object instance = Class.forName(name).getDeclaredConstructor().newInstance();
                    found.addAll(GameTests.of(MOD_ID, instance));
                } catch (ReflectiveOperationException e) {
                    throw new IllegalStateException("cannot make the parity test class " + name, e);
                }
            }
            tests = List.copyOf(found);
        }
        return tests;
    }

    private static List<String> classNames() {
        try (InputStream in = ParityGameTestRegistrar.class.getClassLoader().getResourceAsStream(CLASS_LIST)) {
            if (in == null) {
                throw new IllegalStateException("the parity mod has no " + CLASS_LIST + " (made by engine-mod/parity/neoforge/build.gradle.kts)");
            }
            List<String> names = new ArrayList<>();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                for (String line = reader.readLine(); line != null; line = reader.readLine()) {
                    if (!line.isBlank()) {
                        names.add(line.trim());
                    }
                }
            }
            return names;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void registerInstances(RegisterGameTestsEvent event) {
        Registry<?> environments = environments(event);
        for (GameTests.Test test : tests()) {
            GameTest annotation = test.annotation();
            Holder<?> environment = GameTestInstances.environment(environments, Identifier.parse(annotation.environment()));
            Identifier structure = annotation.structure().isEmpty() ? EMPTY_STRUCTURE : Identifier.parse(annotation.structure());
            event.registerTest(test.id(), GameTestInstances.create(test.id(), annotation, structure, environment));
        }
    }

    /**
     * The test environment registry the event registers into, read from the event's own field as the runtime's
     * NeoForge registrar reads it (B1410): the event offers new environments only, while the tests name the game's and
     * the parity mod's data pack ones.
     */
    private static Registry<?> environments(RegisterGameTestsEvent event) {
        for (Field field : RegisterGameTestsEvent.class.getDeclaredFields()) {
            if (!WritableRegistry.class.isAssignableFrom(field.getType())) {
                continue;
            }
            try {
                field.setAccessible(true);
                if (field.get(event) instanceof WritableRegistry<?> registry && registry.key().equals(Registries.TEST_ENVIRONMENT)) {
                    return registry;
                }
            } catch (ReflectiveOperationException | RuntimeException e) {
                throw new IllegalStateException("cannot read the test environments of NeoForge's RegisterGameTestsEvent", e);
            }
        }
        throw new IllegalStateException("NeoForge's RegisterGameTestsEvent holds no test environment registry");
    }
}
