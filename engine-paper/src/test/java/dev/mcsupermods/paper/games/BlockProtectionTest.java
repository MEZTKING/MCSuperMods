package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.mcsupermods.paper.games.BlockProtection.Actor;
import dev.mcsupermods.paper.games.GameFile.Pos;
import dev.mcsupermods.paper.games.GameFile.Protect;
import java.io.IOException;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;

/** The protection's decisions (B784): who may break and place what, and what an explosion may take. */
class BlockProtectionTest {
    private static final Actor PLAYING = new Actor(true, OptionalInt.empty(), Optional.empty());
    private static final Actor WAITING = new Actor(false, OptionalInt.empty(), Optional.empty());

    private static Protect protect() throws IOException {
        return GameFileTest.arena().protect().orElseThrow();
    }

    @Test
    void theFloorAndTheMineBreakOnlyInTheRound() throws IOException {
        Protect protect = protect();
        assertTrue(BlockProtection.mayBreak(protect, PLAYING, 0, 60, 0, Optional.empty(), false));
        assertTrue(BlockProtection.mayBreak(protect, PLAYING, 25, 45, 25, Optional.empty(), false));
        assertFalse(BlockProtection.mayBreak(protect, WAITING, 0, 60, 0, Optional.empty(), false), "not in the round");
        assertFalse(BlockProtection.mayBreak(protect, PLAYING, 0, 59, 0, Optional.empty(), false), "under the floor");
        assertFalse(BlockProtection.mayBreak(protect, PLAYING, 0, 70, 0, Optional.empty(), false), "the map itself");
    }

    @Test
    void placedBlocksBreakWhereTheyMayBePlaced() throws IOException {
        Protect protect = protect();
        assertTrue(BlockProtection.mayPlace(protect, PLAYING, 0, 70, 0));
        assertFalse(BlockProtection.mayPlace(protect, PLAYING, 0, 95, 0), "above the play area");
        assertFalse(BlockProtection.mayPlace(protect, WAITING, 0, 70, 0));
        assertTrue(BlockProtection.mayBreak(protect, PLAYING, 0, 70, 0, Optional.empty(), true), "placed this round");
        assertFalse(BlockProtection.mayBreak(protect, PLAYING, 0, 70, 0, Optional.empty(), false), "part of the map");
    }

    @Test
    void aBedIsEveryTeamsButItsOwn() throws IOException {
        Protect protect = protect();
        Optional<Pos> foot = Optional.of(new Pos(40, 64, 0));
        Actor red = new Actor(true, OptionalInt.empty(), Optional.of("demo.red"));
        Actor blue = new Actor(true, OptionalInt.empty(), Optional.of("demo.blue"));
        assertTrue(BlockProtection.mayBreak(protect, blue, 41, 64, 0, foot, false), "the head of red's bed, by blue");
        assertFalse(BlockProtection.mayBreak(protect, red, 41, 64, 0, foot, false), "red's own bed");
        assertFalse(BlockProtection.mayBreak(protect, blue, 41, 64, 0, Optional.empty(), false), "not a bed");
        assertFalse(BlockProtection.mayBreak(protect, blue, 41, 64, 0, Optional.of(new Pos(50, 64, 0)), false), "another bed");
    }

    @Test
    void aPlotIsItsBuildersOnly() throws IOException {
        Protect protect = protect();
        Actor one = new Actor(true, OptionalInt.of(1), Optional.empty());
        Actor two = new Actor(true, OptionalInt.of(2), Optional.empty());
        Actor none = new Actor(true, OptionalInt.empty(), Optional.empty());
        assertTrue(BlockProtection.mayPlace(protect, one, 101, 70, 101));
        assertFalse(BlockProtection.mayPlace(protect, two, 101, 70, 101));
        assertFalse(BlockProtection.mayPlace(protect, none, 101, 70, 101));
        assertTrue(BlockProtection.mayBreak(protect, two, 113, 70, 101, Optional.empty(), false));
        assertFalse(BlockProtection.mayBreak(protect, one, 113, 70, 101, Optional.empty(), false));
    }

    @Test
    void explosionsTakeOnlyTheFloorTheMineAndPlacedBlocks() throws IOException {
        Protect protect = protect();
        assertTrue(BlockProtection.mayExplode(protect, 0, 60, 0, false));
        assertTrue(BlockProtection.mayExplode(protect, 25, 45, 25, false));
        assertTrue(BlockProtection.mayExplode(protect, 0, 70, 0, true));
        assertFalse(BlockProtection.mayExplode(protect, 0, 70, 0, false));
        assertFalse(BlockProtection.mayExplode(protect, 40, 64, 0, false), "a bed is broken by players only");
    }

    @Test
    void keysAreDistinctAcrossTheWorld() {
        assertEquals(BlockProtection.key(1, 2, 3), BlockProtection.key(1, 2, 3));
        assertFalse(BlockProtection.key(1, 2, 3) == BlockProtection.key(3, 2, 1));
        assertFalse(BlockProtection.key(-1, -64, -1) == BlockProtection.key(-1, 319, -1));
        assertFalse(BlockProtection.key(-30_000_000, 0, 0) == BlockProtection.key(30_000_000, 0, 0));
    }
}
