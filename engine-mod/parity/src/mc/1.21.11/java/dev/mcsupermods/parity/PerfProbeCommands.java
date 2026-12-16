package dev.mcsupermods.parity;

import com.mojang.brigadier.tree.CommandNode;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;

/**
 * Version seam for {@link PerfProbeTest} (ADR 0038 D2; B1288): the command tree one command selection registers, and a
 * function tag's members as the server runs them. 1.21.11: {@code new Commands(selection, context)} keeps its dispatcher,
 * the validation context takes the server's registries, and a missing tag is an empty list.
 */
final class PerfProbeCommands {
    private PerfProbeCommands() {}

    /** The root of the vanilla command tree registered for {@code selection} (ALL, DEDICATED or INTEGRATED). */
    static CommandNode<CommandSourceStack> root(MinecraftServer server, Commands.CommandSelection selection) {
        return new Commands(selection, Commands.createValidationContext(server.registryAccess())).getDispatcher().getRoot();
    }

    /** The ids of the functions the tag holds, in the order the server runs them. */
    static List<Identifier> tag(MinecraftServer server, Identifier tag) {
        List<Identifier> ids = new ArrayList<>();
        for (CommandFunction<CommandSourceStack> function : server.getFunctions().getTag(tag)) {
            ids.add(function.id());
        }
        return ids;
    }
}
