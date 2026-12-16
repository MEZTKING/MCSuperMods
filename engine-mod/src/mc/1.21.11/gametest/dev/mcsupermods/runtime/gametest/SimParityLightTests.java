package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam for {@link MsmSimParityGameTest} (ADR 0038 D2, ADR 0158 D8; B1395): the annotations of its light
 * scenarios, which compare exact light values. 1.21.11: Fabric's GameTest API 3.1.28 has no {@code padding} (checked
 * against its sources, 2026-12-16), so the test runs in vanilla's grid like any other.
 */
public abstract class SimParityLightTests {
    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightTorchInAClosedRoom(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightTwoSourcesMeet(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightLampSwitchedOnAndOff(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightGoesWhenTheTorchIsBroken(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightThroughABottomSlabInAWall(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightSkyThroughAGlassRoof(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightTorchInTheOpen(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightFlowsOutOfABrokenWall(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightSkyUnderLeaves(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightSkyDownAWaterColumn(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightSkyUnderAStoneRoof(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightFromTheLightBlock(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightThroughStairsInATunnel(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS)
    public abstract void lightSkyThroughThinBlocks(GameTestHelper helper);
}
