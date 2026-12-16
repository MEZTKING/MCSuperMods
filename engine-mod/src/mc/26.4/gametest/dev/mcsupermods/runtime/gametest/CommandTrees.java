package dev.mcsupermods.runtime.gametest;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.mojang.brigadier.tree.CommandNode;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.ParseBox;
import net.minecraft.commands.ParseContext;
import net.minecraft.commands.arguments.SerializableArgument;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): the server's command tree, a fresh one, running a line
 * and whether an argument type reaches a client's tree. 26.4 (the release): the server's {@code Commands} keeps no
 * dispatcher, only the trees it parses and suggests with, so this class (installed by {@link GameTestMod#initialise})
 * keeps the dispatcher the loader's command registration ({@code platform.Commands}) is handed each time the game
 * builds its commands (at start and at every {@code /reload}); a line is parsed with a parse context ({@code ParseBox})
 * and its chain run; a type reaches clients when it is one of the game's own argument classes
 * ({@code SerializableArgument.castOrThrow}).
 */
public final class CommandTrees {
    private static volatile CommandDispatcher<CommandSourceStack> server;
    private static volatile CommandDispatcher<CommandSourceStack> fresh;
    private static volatile boolean buildingFresh;

    private CommandTrees() {}

    /** Keeps each dispatcher the game builds; once, at mod initialisation. */
    static void install() {
        dev.mcsupermods.runtime.platform.Commands.register((dispatcher, buildContext) -> {
            if (buildingFresh) {
                fresh = dispatcher;
            } else {
                server = dispatcher;
            }
        });
    }

    /** The root of the server's command tree (as last built). */
    static CommandNode<CommandSourceStack> root(MinecraftServer unused) {
        CommandDispatcher<CommandSourceStack> d = server;
        if (d == null) {
            throw new IllegalStateException("the server's commands were not built through the loader's command registration");
        }
        return d.getRoot();
    }

    /** The root of a new dedicated server's command tree, built now (the loader's command registration runs again). */
    static CommandNode<CommandSourceStack> freshRoot(MinecraftServer unused) {
        buildingFresh = true;
        try {
            fresh = null;
            Commands.createVanilla(Commands.CommandSelection.DEDICATED, Commands.createValidationContext());
            CommandDispatcher<CommandSourceStack> d = fresh;
            if (d == null) {
                throw new IllegalStateException("the loader's command registration did not run for the new commands");
            }
            return d.getRoot();
        } finally {
            buildingFresh = false;
        }
    }

    /** A build context for the server's features (26.4's build context has no registries of its own). */
    static CommandBuildContext buildContext(MinecraftServer server) {
        return CommandBuildContext.simple(server.getWorldData().enabledFeatures());
    }

    /** Runs {@code input} on {@code dispatcher} for {@code source}; a parse or command error is thrown. */
    static int execute(CommandDispatcher<CommandSourceStack> dispatcher, String input, CommandSourceStack source) throws CommandSyntaxException {
        ParseBox.Result parsed = ParseBox.fromFullTree(dispatcher).parse(input, ParseContext.of(source));
        return parsed.unpack().executeAll(source, (context, success, result) -> {});
    }

    /** Runs {@code input} on the server's tree for {@code source}; a parse or command error is thrown. */
    static int execute(MinecraftServer server, String input, CommandSourceStack source) throws CommandSyntaxException {
        ParseBox.Result parsed = server.getCommands().parseBox().parse(input, ParseContext.of(source));
        return parsed.unpack().executeAll(source, (context, success, result) -> {});
    }

    /** Null when {@code type} can be sent to a client's command tree, else why not. */
    static String notSentToClients(ArgumentType<?> type) {
        try {
            SerializableArgument.castOrThrow(type);
            return null;
        } catch (RuntimeException e) {
            return type.getClass().getName() + " is not sent to clients: " + e.getMessage();
        }
    }
}
