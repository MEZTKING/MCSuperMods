package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam for {@link MsmShapeGameTest} (ADR 0038 D2, ADR 0158 D8; B1395): the annotation of its light test, which
 * compares exact light values. 26.x: the test asks for {@link LightWait#PADDING} blocks of empty test bounds around its
 * structure (Fabric's {@code padding}), so no other test's light reaches its cells (FX5, FX6).
 */
public abstract class ShapeLightTest {
    @GameTest(structure = MsmShapeGameTest.ARENA, maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void skyLightPassesASeeThroughCube(GameTestHelper helper);
}
