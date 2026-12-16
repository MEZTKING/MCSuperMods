package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam for {@link MsmShapeGameTest} (ADR 0038 D2, ADR 0158 D8; B1395): the annotation of its light test, which
 * compares exact light values. 1.21.11: Fabric's GameTest API 3.1.28 has no {@code padding} (checked against its
 * sources, 2026-12-16), so the test runs in vanilla's grid like any other.
 */
public abstract class ShapeLightTest {
    @GameTest(structure = MsmShapeGameTest.ARENA, maxTicks = LightWait.MAX_TICKS)
    public abstract void skyLightPassesASeeThroughCube(GameTestHelper helper);
}
