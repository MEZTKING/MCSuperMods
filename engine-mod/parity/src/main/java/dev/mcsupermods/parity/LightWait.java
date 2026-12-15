package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.minecraft.core.SectionPos;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.util.Mth;
import net.minecraft.world.phys.AABB;

/**
 * Waiting for the server's light engine in a parity GameTest that compares exact light values, as the runtime's own
 * {@code LightWait} (FX5, FX6). The light engine hands its queued work to its thread one chunk column at a time, so a
 * test waits for every column of its structure ({@link #queuedInStructure}). The tests of a batch run side by side, five
 * blocks apart in x and six in z, and the earlier batches' tests stay in place, so another test's light source lights a
 * test's cells from up to 14 blocks away, depending on which tests the batch puts beside it (the order differs between
 * JVMs); a test that compares exact light values asks for {@link #PADDING} blocks of empty bounds around its structure.
 */
final class LightWait {
    /**
     * The {@code padding} of a test that compares exact light values: with the five or more blocks between test bounds,
     * every block of another test is at least {@code PADDING + 6} = 15 blocks from the structure, beyond the reach of
     * light of level 15.
     */
    static final int PADDING = 9;

    private LightWait() {
    }

    /**
     * A future that completes once the light engine has run the light work queued so far for every chunk column of the
     * test's structure. Ask for it after setting the blocks.
     */
    static CompletableFuture<?> queuedInStructure(GameTestHelper helper) {
        AABB bounds = helper.getBounds();
        int minX = SectionPos.blockToSectionCoord(Mth.floor(bounds.minX));
        int maxX = SectionPos.blockToSectionCoord(Mth.ceil(bounds.maxX) - 1);
        int minZ = SectionPos.blockToSectionCoord(Mth.floor(bounds.minZ));
        int maxZ = SectionPos.blockToSectionCoord(Mth.ceil(bounds.maxZ) - 1);
        List<CompletableFuture<?>> futures = new ArrayList<>();
        for (int x = minX; x <= maxX; x++) {
            for (int z = minZ; z <= maxZ; z++) {
                futures.add(helper.getLevel().getChunkSource().getLightEngine().waitForPendingTasks(x, z));
            }
        }
        return CompletableFuture.allOf(futures.toArray(CompletableFuture<?>[]::new));
    }
}
