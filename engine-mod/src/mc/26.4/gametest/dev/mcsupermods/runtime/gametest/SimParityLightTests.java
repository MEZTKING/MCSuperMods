package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;

/**
 * Version seam for {@link MsmSimParityGameTest} (ADR 0038 D2, ADR 0158 D8; B1395): the annotations of its light
 * scenarios, which compare exact light values. 26.x: the test asks for {@link LightWait#PADDING} blocks of empty test
 * bounds around its structure (Fabric's {@code padding}), so no other test's light reaches its cells (FX5, FX6).
 */
public abstract class SimParityLightTests {
    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightTorchInAClosedRoom(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightTwoSourcesMeet(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightLampSwitchedOnAndOff(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightGoesWhenTheTorchIsBroken(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightThroughABottomSlabInAWall(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightSkyThroughAGlassRoof(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightTorchInTheOpen(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightFlowsOutOfABrokenWall(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightSkyUnderLeaves(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightSkyDownAWaterColumn(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightSkyUnderAStoneRoof(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightFromTheLightBlock(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightThroughStairsInATunnel(GameTestHelper helper);

    @GameTest(maxTicks = LightWait.MAX_TICKS, padding = LightWait.PADDING)
    public abstract void lightSkyThroughThinBlocks(GameTestHelper helper);
}
