package dev.mcsupermods.parity;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam of {@link SampleVillagersParityTest} (ADR 0038 D2, ADR 0158 D8; B1383): the annotation of its light test, which compares
 * exact light values. 1.21.11: Fabric's GameTest API there has no {@code padding}
 * (engine-mod's {@code ShapeLightTest}, B1395), so the test runs in vanilla's grid like any other.
 */
public abstract class SampleVillagersLightTest {
    private static final String ARENA = "msm_parity_tests:arena";

    @GameTest(structure = ARENA, maxTicks = 6000)
    public abstract void moltenAmberGivesLight(GameTestHelper helper);
}
