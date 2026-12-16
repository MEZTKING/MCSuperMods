package dev.mcsupermods.parity;

import com.mojang.brigadier.tree.CommandNode;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam for the parity GameTests (ADR 0038 D2; B1211): the root of the server's command tree, for the tests
 * that look up a project's literal. 1.21.11: the dispatcher {@code Commands} keeps.
 */
final class ParityCommands {
    private ParityCommands() {}

    static CommandNode<?> root(MinecraftServer server) {
        return server.getCommands().getDispatcher().getRoot();
    }
}
