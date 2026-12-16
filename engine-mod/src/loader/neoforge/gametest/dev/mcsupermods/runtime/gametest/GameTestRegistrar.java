package dev.mcsupermods.runtime.gametest;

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
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.event.RegisterGameTestsEvent;
import net.neoforged.neoforge.registries.RegisterEvent;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1400 S5; B1410): the NeoForge registrar, the GameTest mod's {@code @Mod}
 * class. NeoForge has no {@code @GameTest} scanner, so it registers MSM's own annotation as Fabric's registrar does: its
 * constructor runs {@link GameTestMod#initialise}; the test functions go into the test function registry in that
 * registry's {@link RegisterEvent} (the registry is frozen in the constructor, B1400 S3; by then the runtime's one
 * registration pass has run, as the GameTest mod depends on the runtime), and the test instances into the test instance
 * registry through {@link RegisterGameTestsEvent} each time a server loads its registries.
 *
 * <p>The test classes are the ones Fabric's GameTest mod lists under its {@code msm-gametest} entrypoint, in that order,
 * less the classes a left-out list leaves out: {@code engine-mod/neoforge/build.gradle.kts} writes them into
 * {@value #CLASS_LIST}, one class a line, so both loaders run the same tests in the same order. The runtime's SNBT
 * structures are {@code .nbt} files the NeoForge build converts (NeoForge does not read Fabric API's
 * {@code gametest/structure/}), and a test that names no structure runs in {@link #EMPTY_STRUCTURE}, which the build
 * writes the size of Fabric API's empty structure (the game's own {@code minecraft:empty} is a single block).
 */
@Mod(GameTestRegistrar.MOD_ID)
public final class GameTestRegistrar {
    /** The GameTest mod's id, and the namespace of its tests' ids (as on Fabric). */
    static final String MOD_ID = "msm_runtime_gametest";

    /** The resource that lists the test classes. */
    static final String CLASS_LIST = "msm-gametest-classes.txt";

    /** The empty test structure for a test that names none: eight blocks of air each way, as Fabric API's. */
    static final Identifier EMPTY_STRUCTURE = Identifier.fromNamespaceAndPath(MOD_ID, "empty");

    private static List<GameTests.Test> tests;

    public GameTestRegistrar(IEventBus modBus, Dist dist) {
        GameTestMod.initialise();
        modBus.addListener(RegisterEvent.class, event -> event.register(Registries.TEST_FUNCTION, helper -> {
            for (GameTests.Test test : tests()) {
                helper.register(test.id(), test.function());
            }
        }));
        modBus.addListener(RegisterGameTestsEvent.class, GameTestRegistrar::registerInstances);
        TestConnections.listen();
        if (dist.isClient()) {
            ClientStartCheck.listen();
        }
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
                    throw new IllegalStateException("cannot make the GameTest class " + name, e);
                }
            }
            tests = List.copyOf(found);
        }
        return tests;
    }

    private static List<String> classNames() {
        try (InputStream in = GameTestRegistrar.class.getClassLoader().getResourceAsStream(CLASS_LIST)) {
            if (in == null) {
                throw new IllegalStateException("the GameTest mod has no " + CLASS_LIST + " (made by engine-mod/neoforge/build.gradle.kts)");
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
     * The test environment registry the event registers into. The event offers new environments only, while the tests
     * name the game's ({@code minecraft:default}) and the GameTest mod's data pack ones, so the registry is read from the
     * event's own field (the one writable registry of test environments it holds), as Fabric's registrar reads it from
     * the registries being loaded.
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
