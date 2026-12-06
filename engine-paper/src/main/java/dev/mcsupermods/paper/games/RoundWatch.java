package dev.mcsupermods.paper.games;

import java.util.function.IntSupplier;

/**
 * Watches a game's round state, the score of {@code round.state} on {@code round.objective} (0 waiting, 1 counting down,
 * 2 playing, 3 ending, as the file's {@code states} say). The round engine stays the data pack's: the runtime only reads
 * the state, once a tick, and tells the extras when it changes. An objective or holder that is not there yet reads as
 * waiting.
 */
public final class RoundWatch {
    private final GameFile.Round round;
    private final IntSupplier read;
    private int state;
    private int previous;
    private boolean known;

    public RoundWatch(GameFile.Round round, IntSupplier read) {
        this.round = round;
        this.read = read;
        this.state = round.waiting();
        this.previous = round.waiting();
    }

    /** Reads the state again; true when it changed since the last read (the first read only sets it). */
    public boolean update() {
        int now = read.getAsInt();
        if (!known) {
            known = true;
            state = now;
            previous = now;
            return false;
        }
        if (now == state) {
            return false;
        }
        previous = state;
        state = now;
        return true;
    }

    public int state() {
        return state;
    }

    /** The state before the last change. */
    public int previous() {
        return previous;
    }

    public boolean playing() {
        return state == round.playing();
    }

    /** Whether {@code state} is one in which a round is under way (playing or ending). */
    public boolean underWay(int state) {
        return state == round.playing() || state == round.ending();
    }

    public GameFile.Round round() {
        return round;
    }
}
