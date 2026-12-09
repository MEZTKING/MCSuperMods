package dev.mcsupermods.paper.bootstrap;

import dev.mcsupermods.paper.content.PaperIndex;
import java.util.Optional;

/**
 * What the bootstrapper found and registered, handed to the plugin class for the load report. One per plugin: each
 * exported jar has its own class loader, so its own copy of this class (B780 P6).
 */
public final class LoadState {
    private static volatile LoadState current;

    private final MsmLog log;
    private final PaperIndex index;
    private final String refusal;
    private volatile boolean packOn;
    private volatile int commands;
    private volatile int signals;
    private volatile int ruleScripts;

    private LoadState(MsmLog log, PaperIndex index, String refusal) {
        this.log = log;
        this.index = index;
        this.refusal = refusal;
    }

    /** The state of a plugin that runs. */
    public static LoadState running(MsmLog log, PaperIndex index) {
        LoadState state = new LoadState(log, index, null);
        current = state;
        return state;
    }

    /** The state of a plugin that does nothing, with the line that says why. */
    public static LoadState refused(MsmLog log, String refusal) {
        LoadState state = new LoadState(log, null, refusal);
        current = state;
        return state;
    }

    /** This plugin's state, if its bootstrapper ran (it does not under MockBukkit). */
    public static Optional<LoadState> current() {
        return Optional.ofNullable(current);
    }

    /** Forgets the state (tests). */
    public static void clear() {
        current = null;
    }

    public MsmLog log() {
        return log;
    }

    public Optional<PaperIndex> index() {
        return Optional.ofNullable(index);
    }

    public Optional<String> refusal() {
        return Optional.ofNullable(refusal);
    }

    public boolean packOn() {
        return packOn;
    }

    public void packOn(boolean on) {
        packOn = on;
    }

    public int commands() {
        return commands;
    }

    public int signals() {
        return signals;
    }

    /** The commands and signal commands registered the last time the commands were built. */
    public void registered(int commands, int signals) {
        this.commands = commands;
        this.signals = signals;
    }

    public int ruleScripts() {
        return ruleScripts;
    }

    /** The rule scripts the script host loaded and runs, set each time the plugin starts a host. */
    public void ruleScripts(int scripts) {
        this.ruleScripts = scripts;
    }

    /**
     * The load report: {@code [msm_paper] <mod id>: pack on, <n> commands, <n> signals, <n> rule scripts}; the last
     * part only for a plugin whose index names a rule script (ADR 0144).
     */
    public String report() {
        String scripts = index == null || index.scripts().isEmpty() ? ""
                : ", " + ruleScripts + " rule script" + (ruleScripts == 1 ? "" : "s");
        return log.line("pack " + (packOn ? "on" : "off") + ", " + commands + " command" + (commands == 1 ? "" : "s") + ", " + signals
                + " signal" + (signals == 1 ? "" : "s") + scripts);
    }
}
