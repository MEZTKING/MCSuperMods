package dev.mcsupermods.runtime.gametest;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.mojang.brigadier.tree.CommandNode;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.synchronization.ArgumentTypeInfos;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2; B1211): the server's command tree, a fresh one, running a line
 * and whether an argument type reaches a client's tree. 1.21.11, as 26.3 (checked with {@code javap}, 2026-12-16):
 * the server's {@code Commands} keeps its dispatcher ({@code getDispatcher}), and {@code ArgumentTypeInfos} knows the
 * types sent to clients. Also installed at the GameTest mod's initialisation ({@link GameTestMod#initialise}), which
 * here registers {@link FlatEverywherePack}, a loader seam (26.4 keeps the tree it is handed).
 */
public final class CommandTrees {
    private CommandTrees() {}

    /** Registers the flat-everywhere pack; at mod initialisation. */
    static void install() {
        FlatEverywherePack.register();
    }

    /** The root of the server's command tree. */
    static CommandNode<CommandSourceStack> root(MinecraftServer server) {
        return server.getCommands().getDispatcher().getRoot();
    }

    /** The root of a new dedicated server's command tree, built now (the loader's command registration runs again). */
    static CommandNode<CommandSourceStack> freshRoot(MinecraftServer server) {
        return new Commands(Commands.CommandSelection.DEDICATED, Commands.createValidationContext(server.registryAccess())).getDispatcher()
                .getRoot();
    }

    /** A build context over the server's registries, as the game's own. */
    static CommandBuildContext buildContext(MinecraftServer server) {
        return CommandBuildContext.simple(server.reloadableRegistries().lookup(), server.getWorldData().enabledFeatures());
    }

    /** Runs {@code input} on {@code dispatcher} for {@code source}; a parse or command error is thrown. */
    static int execute(CommandDispatcher<CommandSourceStack> dispatcher, String input, CommandSourceStack source) throws CommandSyntaxException {
        return dispatcher.execute(input, source);
    }

    /** Runs {@code input} on the server's tree for {@code source}; a parse or command error is thrown. */
    static int execute(MinecraftServer server, String input, CommandSourceStack source) throws CommandSyntaxException {
        return execute(server.getCommands().getDispatcher(), input, source);
    }

    /** Null when {@code type} can be sent to a client's command tree, else why not. */
    static String notSentToClients(ArgumentType<?> type) {
        if (!ArgumentTypeInfos.isClassRecognized(type.getClass())) {
            return type.getClass().getName() + " is not sent to clients";
        }
        ArgumentTypeInfos.unpack(type);
        return null;
    }
}
