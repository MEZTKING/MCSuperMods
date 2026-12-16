package dev.mcsupermods.runtime.commands;

import com.mojang.brigadier.ParseResults;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam (ADR 0038 D2; B1211): whether a command line is a whole, runnable command for a source, without running
 * it ({@code DevSetup} counts the lines that are not). 26.3: the server's dispatcher parses it; it is runnable when the
 * whole line was read and its last node runs a command.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public final class CommandRuns {
    private CommandRuns() {}

    /** True when {@code command} (no leading slash) parses whole for {@code source} and ends on a node that runs. */
    public static boolean isRunnable(MinecraftServer server, CommandSourceStack source, String command) {
        ParseResults<CommandSourceStack> parse = server.getCommands().getDispatcher().parse(command, source);
        return !parse.getReader().canRead() && parse.getContext().getLastChild().getCommand() != null;
    }
}
