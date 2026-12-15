package dev.mcsupermods.runtime.gametest;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.minecraft.core.BlockPos;
import net.minecraft.core.SectionPos;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.util.Mth;
import net.minecraft.world.phys.AABB;

/**
 * Waiting for the server's light engine in a GameTest. The light engine only queues the light work when a block is set;
 * the work runs later on the shared background workers (the same workers generate the chunks of the other tests), and
 * {@code getBrightness} reads the old value until it has run. The GameTest server does not pace its ticks (about 0.46 ms
 * a tick at the fastest), so a budget of ticks is only a few milliseconds of wall time: a light test asks for
 * {@link #queued} right after setting its blocks, polls with {@code succeedWhen} until the future is done and only then
 * checks the values, with a {@code maxTicks} sized in wall time (6000, about 3 s at the fastest tick; see
 * {@code SampleVillagersParityTest.moltenAmberGivesLight} in the parity mod for the measurements). A wrong value still
 * fails as a wrong value: once the future is done, the check reads the real light.
 *
 * <p>The future is per chunk column: the light engine hands its queued work to its own thread one chunk column at a
 * time, ordered by the column's priority, so the future of one column can complete before the work queued for another
 * column has reached the engine. A test whose blocks span two columns waits for every column it set blocks in
 * ({@link #queuedInStructure}).
 *
 * <p>The tests of a batch run side by side, five blocks apart in x and six in z (vanilla's {@code StructureGridSpawner}),
 * and the earlier batches' tests stay in place, so a light source of another test (a torch in the open, a light block)
 * lights a test's cells from up to 14 blocks away, depending on which tests the batch puts beside it (the order
 * {@code getDeclaredMethods} gives, which differs between JVMs; FX5). A test that compares exact light values asks for
 * {@link #PADDING} blocks of empty test bounds around its structure.
 */
final class LightWait {
    /** The {@code maxTicks} of a test that waits for the light engine: about 3 s of light delay at the fastest tick. */
    static final int MAX_TICKS = 6000;
    /**
     * The {@code padding} of a test that compares exact light values: with the five or more blocks between test bounds,
     * every block of another test is at least {@code PADDING + 6} = 15 blocks from the structure, beyond the reach of
     * light of level 15.
     */
    static final int PADDING = 9;

    private LightWait() {
    }

    /**
     * A future that completes once the light engine has run the light work queued so far for the chunks of the given
     * positions (relative to the test). Ask for it after setting the blocks.
     */
    static CompletableFuture<?> queued(GameTestHelper helper, BlockPos... relative) {
        CompletableFuture<?>[] futures = new CompletableFuture<?>[relative.length];
        for (int i = 0; i < relative.length; i++) {
            BlockPos at = helper.absolutePos(relative[i]);
            futures[i] = helper.getLevel().getChunkSource().getLightEngine()
                    .waitForPendingTasks(SectionPos.blockToSectionCoord(at.getX()), SectionPos.blockToSectionCoord(at.getZ()));
        }
        return CompletableFuture.allOf(futures);
    }

    /**
     * A future that completes once the light engine has run the light work queued so far for every chunk column of the
     * test's structure: the cells a check reads, and every block the test set that lights or shades them. Ask for it
     * after setting the blocks.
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

    /** Fails the current {@code succeedWhen} poll until {@code run} is done. */
    static void assertRun(GameTestHelper helper, CompletableFuture<?> run) {
        helper.assertTrue(run.isDone(), "the light engine has not run the queued light work yet");
    }
}
