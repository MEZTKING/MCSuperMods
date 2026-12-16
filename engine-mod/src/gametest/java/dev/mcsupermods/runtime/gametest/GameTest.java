package dev.mcsupermods.runtime.gametest;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * MSM's GameTest annotation (ADR 0159 D4; B1405): one loader-free registration seam for the runtime's GameTests. A
 * public, non-static {@code void} method of a test class that takes one {@code GameTestHelper} and carries this
 * annotation is a GameTest; {@link GameTests} finds them and each loader's registrar (in
 * {@code src/loader/<loader>/gametest/}) writes them into the game's test function and test instance registries. The
 * members are what the game's {@code TestData} takes, with Fabric API's defaults, so a test reads as it did on Fabric's
 * own annotation. Annotations are not inherited: an override of an annotated method is the same test, found on the
 * class that declares the annotation. No member names a Minecraft type: a default naming one (an enum constant) is not
 * remapped by Loom on an obfuscated version (1.21.11), so the remapped jar's annotation would be invalid at start; the
 * structure's turn is quarter turns, made a {@code Rotation} at registration ({@link GameTests#rotation}).
 */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@Documented
public @interface GameTest {
    /** The test environment's id ({@code minecraft:default}: the game's own). */
    String environment() default "minecraft:default";

    /** The dimension the test runs in (26.x; on 1.21.11 only the Overworld). */
    String dimension() default "minecraft:overworld";

    /** The structure the test is placed in; empty for the loader's empty structure. */
    String structure() default "";

    /** Ticks before the test fails for not finishing. */
    int maxTicks() default 20;

    /** Ticks after the structure is placed before the test starts. */
    int setupTicks() default 0;

    /** Whether the run fails when this test fails. */
    boolean required() default true;

    /** How the structure is turned: quarter turns clockwise, 0 to 3 (the game's {@code Rotation} in its order). */
    int rotation() default 0;

    /** Whether the test runs only when asked for by name (a left-out test says {@code manualOnly = LeftOut.<KEY>}). */
    boolean manualOnly() default false;

    /** How many times the test may run. */
    int maxAttempts() default 1;

    /** How many of those runs must pass. */
    int requiredSuccesses() default 1;

    /** Whether the structure has no barrier roof. */
    boolean skyAccess() default false;

    /** Blocks of empty test bounds around the structure (26.x; 1.21.11 has none and refuses any but the default). */
    int padding() default 1;
}
