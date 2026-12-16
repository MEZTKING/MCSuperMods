package dev.mcsupermods.parity;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam of {@link SampleVillagersParityTest} (ADR 0038 D2, ADR 0158 D8; B1383): the annotation of its light test, which compares
 * exact light values. 26.x: the test asks for {@link LightWait#PADDING} blocks of
 * empty test bounds around its structure (Fabric's {@code padding}), so no other test's light reaches its cells (FX6).
 */
public abstract class SampleVillagersLightTest {
    private static final String ARENA = "msm_parity_tests:arena";

    @GameTest(structure = ARENA, maxTicks = 6000, padding = LightWait.PADDING)
    public abstract void moltenAmberGivesLight(GameTestHelper helper);
}
