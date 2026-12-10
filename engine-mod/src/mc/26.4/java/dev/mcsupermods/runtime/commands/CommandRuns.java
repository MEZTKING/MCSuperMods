package dev.mcsupermods.runtime.commands;

import com.mojang.brigadier.exceptions.CommandSyntaxException;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.ParseBox;
import net.minecraft.commands.ParseContext;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam (ADR 0038 D2; B1211): whether a command line is a whole, runnable command for a source, without running
 * it ({@code DevSetup} counts the lines that are not). 26.4 (the release): the server keeps no command dispatcher of
 * its own, only the tree it parses with ({@code Commands.parseBox}); a line is runnable when its parse unpacks into a
 * chain of contexts to run, and not when unpacking refuses it (an unknown, incomplete or unreadable command).
 */
public final class CommandRuns {
    private CommandRuns() {}

    /** True when {@code command} (no leading slash) parses whole for {@code source} and ends on a node that runs. */
    public static boolean isRunnable(MinecraftServer server, CommandSourceStack source, String command) {
        ParseBox.Result parsed = server.getCommands().parseBox().parse(command, ParseContext.of(source));
        try {
            return !parsed.isEmpty() && parsed.unpack() != null;
        } catch (CommandSyntaxException e) {
            return false;
        }
    }
}
