package dev.mcsupermods.runtime.gametest;

import com.mojang.logging.LogUtils;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.Rotation;
import org.slf4j.Logger;

/**
 * The GameTests of one test class (ADR 0159 D4; B1405): every method with MSM's {@link GameTest}, found as Fabric API's
 * own locator found its annotation, so each test keeps its id and its order. A loader's registrar hands each test class
 * instance here and writes the tests it gets into the game's registries.
 *
 * <ul>
 *   <li>The class's declared methods first, then its superclass's, and so on up (an abstract annotated method of a
 *       version seam runs the subclass's override).</li>
 *   <li>The id is the mod's namespace and {@code <ClassName>_<method>} of the instance's class in snake case
 *       ({@code msm_runtime_gametest:msm_spike_game_test_<method>}).</li>
 *   <li>A test method is public, not static, returns {@code void} and takes one {@code GameTestHelper}; any other is
 *       refused at start.</li>
 * </ul>
 */
public final class GameTests {
    private static final Logger LOGGER = LogUtils.getLogger();

    private GameTests() {}

    /** One GameTest: its id, its method and annotation, and the instance it runs on. */
    public record Test(Identifier id, Method method, GameTest annotation, Object instance) {
        /** The test function: the method run on the instance; a runtime exception it throws reaches the game as is. */
        public Consumer<GameTestHelper> function() {
            return helper -> {
                try {
                    method.invoke(instance, helper);
                } catch (InvocationTargetException e) {
                    if (e.getTargetException() instanceof RuntimeException runtimeException) {
                        throw runtimeException;
                    }
                    throw new RuntimeException("Failed to invoke test method", e);
                } catch (ReflectiveOperationException e) {
                    throw new RuntimeException("Failed to invoke test method", e);
                }
            };
        }
    }

    /** The GameTests of {@code instance}, a test class's one instance, with ids in {@code namespace}. */
    public static List<Test> of(String namespace, Object instance) {
        List<Test> tests = new ArrayList<>();
        for (Class<?> type = instance.getClass(); type != null; type = type.getSuperclass()) {
            for (Method method : type.getDeclaredMethods()) {
                GameTest annotation = method.getAnnotation(GameTest.class);
                if (annotation == null) {
                    continue;
                }
                validate(method);
                String name = camelToSnake(instance.getClass().getSimpleName() + "_" + method.getName());
                tests.add(new Test(Identifier.fromNamespaceAndPath(namespace, name), method, annotation, instance));
            }
        }
        if (tests.isEmpty()) {
            LOGGER.warn("[msm_runtime_gametest] no methods with the GameTest annotation in {}", instance.getClass().getName());
        }
        return List.copyOf(tests);
    }

    private static void validate(Method method) {
        List<String> issues = new ArrayList<>();
        if (method.getParameterCount() != 1 || method.getParameterTypes()[0] != GameTestHelper.class) {
            issues.add("must have a single parameter of type GameTestHelper");
        }
        if (!Modifier.isPublic(method.getModifiers())) {
            issues.add("must be public");
        }
        if (Modifier.isStatic(method.getModifiers())) {
            issues.add("must not be static");
        }
        if (method.getReturnType() != void.class) {
            issues.add("must return void");
        }
        int rotation = method.getAnnotation(GameTest.class).rotation();
        if (rotation < 0 || rotation > 3) {
            issues.add("rotation must be 0 to 3 quarter turns, not " + rotation);
        }
        if (!issues.isEmpty()) {
            throw new UnsupportedOperationException("Test method (%s#%s) has the following issues: %s"
                    .formatted(method.getDeclaringClass().getName(), method.getName(), String.join(", ", issues)));
        }
    }

    /** The structure's turn of {@code test}: its quarter turns clockwise as the game's {@code Rotation}. */
    static Rotation rotation(GameTest test) {
        return switch (test.rotation()) {
            case 0 -> Rotation.NONE;
            case 1 -> Rotation.CLOCKWISE_90;
            case 2 -> Rotation.CLOCKWISE_180;
            case 3 -> Rotation.COUNTERCLOCKWISE_90;
            default -> throw new IllegalArgumentException("rotation must be 0 to 3 quarter turns, not " + test.rotation());
        };
    }

    static String camelToSnake(String input) {
        return input.replaceAll("([a-z])([A-Z])", "$1_$2").toLowerCase(Locale.ROOT);
    }
}
