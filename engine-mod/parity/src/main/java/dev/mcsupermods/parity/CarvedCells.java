package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkAccess;

/**
 * The cells the carvers changed in a chunk (B1041; the twin method of B1030 S24): a chunk of a level at the
 * {@code terrain} status (the noise, the surface and the carvers in one step) against the same chunk of its twin
 * ({@link WorldgenLevels#twin}: the same noise settings and seed over one biome without carvers). A carved cell is one
 * whose class differs and is not solid in the level; a change to solid is a surface rule of the two biomes (ice on
 * water, a badlands pillar), never a carver, since carvers replace only solid cells (S26). Classes: 0 solid, 1 water,
 * 2 lava, 3 air. Used by {@link WorldDesignerParityTest} and {@link WorldgenParityTest}.
 */
final class CarvedCells {
    private CarvedCells() {}

    /** The chunks' columns read: all 256. */
    static final int COLUMNS = 256;

    /** The class of a block state; null (26.4's base column marks solid cells with it) is solid. */
    static int classOf(BlockState s) {
        if (s == null) return 0;
        if (s.isAir()) return 3;
        if (s.is(Blocks.WATER)) return 1;
        if (s.is(Blocks.LAVA)) return 2;
        return 0;
    }

    /**
     * The number of carved cells of {@code chunk} against {@code twin}, the same chunk of the twin level; with
     * {@code runs}, every carved cell appended as runs up a column: column ({@code local x * 16 + local z}), the run's
     * lowest y, its length and the class the cells took.
     */
    static int count(ChunkAccess chunk, ChunkAccess twin, int minY, int height, JsonArray runs) {
        int carved = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        int x0 = chunk.getPos().getMinBlockX();
        int z0 = chunk.getPos().getMinBlockZ();
        for (int column = 0; column < COLUMNS; column++) {
            int x = x0 + column / 16;
            int z = z0 + column % 16;
            int runFrom = 0;
            int runLength = 0;
            int runTo = -1;
            for (int y = minY; y <= minY + height; y++) {
                int to = -1;
                if (y < minY + height) {
                    int before = classOf(twin.getBlockState(pos.set(x, y, z)));
                    int after = classOf(chunk.getBlockState(pos.set(x, y, z)));
                    if (before != after && after != 0) to = after;
                }
                if (to >= 0) carved++;
                if (runs == null) continue;
                if (to == runTo && to >= 0) {
                    runLength++;
                    continue;
                }
                if (runTo >= 0) {
                    runs.add(column);
                    runs.add(runFrom);
                    runs.add(runLength);
                    runs.add(runTo);
                }
                runTo = to;
                runFrom = y;
                runLength = 1;
            }
        }
        return carved;
    }
}
