package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.mcsupermods.paper.games.FreshWorld.Step;
import java.io.IOException;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

/** Following the round's state, and when fresh_world copies and puts back (B784). */
class RoundTest {
    @Test
    void theWatchSeesEachChangeOnce() throws IOException {
        GameFile.Round round = GameFileTest.arena().round();
        AtomicInteger state = new AtomicInteger(2);
        RoundWatch watch = new RoundWatch(round, state::get);
        assertFalse(watch.update(), "the first read only sets the state");
        assertTrue(watch.playing());
        assertFalse(watch.update());
        state.set(3);
        assertTrue(watch.update());
        assertEquals(2, watch.previous());
        assertEquals(3, watch.state());
        assertTrue(watch.underWay(watch.state()));
        assertFalse(watch.update());
        state.set(0);
        assertTrue(watch.update());
        assertFalse(watch.underWay(watch.state()));
    }

    @Test
    void freshWorldCopiesBeforeARoundAndPutsBackAfterIt() throws IOException {
        GameFile.Round r = GameFileTest.arena().round();
        assertEquals(Step.COPY, FreshWorld.step(r, false, false, 0, 1), "a countdown starts");
        assertEquals(Step.COPY, FreshWorld.step(r, false, false, 0, 2), "a round starts with no countdown");
        assertEquals(Step.NONE, FreshWorld.step(r, true, false, 1, 2), "the copy waits through the round");
        assertEquals(Step.NONE, FreshWorld.step(r, true, true, 2, 3));
        assertEquals(Step.PUT_BACK, FreshWorld.step(r, true, true, 3, 0), "the round is over");
        assertEquals(Step.PUT_BACK, FreshWorld.step(r, true, true, 2, 0), "stopped while playing");
        assertEquals(Step.PUT_BACK, FreshWorld.step(r, true, true, 3, 1), "straight into the next countdown");
        assertEquals(Step.DROP, FreshWorld.step(r, true, false, 1, 0), "a countdown that stops puts nothing back");
        assertEquals(Step.NONE, FreshWorld.step(r, false, false, 3, 0), "nothing was copied");
    }
}
