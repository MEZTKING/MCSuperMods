package dev.mcsupermods.runtime.gametest;

/**
 * The GameTest mod's own start (ADR 0159 D4; B1405), loader-free: what used to be its {@code main} entrypoints, run by
 * the loader's GameTest registrar at mod initialisation, before the server starts, in this order.
 */
final class GameTestMod {
    private GameTestMod() {}

    /** Records every script log line ({@link ScriptLogs}), then the version's command tree hook ({@link CommandTrees}). */
    static void initialise() {
        ScriptLogs.install();
        CommandTrees.install();
    }
}
