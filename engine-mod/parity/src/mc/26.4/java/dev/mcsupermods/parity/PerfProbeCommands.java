package dev.mcsupermods.parity;

import com.mojang.brigadier.CommandDispatcher;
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
 * function tag's members as the server runs them. 26.4 (the release): the vanilla commands are registered into a
 * dispatcher by {@code Commands.registerVanillaCommands}, the validation context takes no registries, and a tag is
 * an {@code Optional}.
 */
final class PerfProbeCommands {
    private PerfProbeCommands() {}

    /** The root of the vanilla command tree registered for {@code selection} (ALL, DEDICATED or INTEGRATED). */
    static CommandNode<CommandSourceStack> root(MinecraftServer server, Commands.CommandSelection selection) {
        CommandDispatcher<CommandSourceStack> dispatcher = new CommandDispatcher<>();
        Commands.registerVanillaCommands(dispatcher, selection, Commands.createValidationContext());
        return dispatcher.getRoot();
    }

    /** The ids of the functions the tag holds, in the order the server runs them. */
    static List<Identifier> tag(MinecraftServer server, Identifier tag) {
        List<Identifier> ids = new ArrayList<>();
        for (CommandFunction<CommandSourceStack> function : server.getFunctions().getTag(tag).orElse(List.of())) {
            ids.add(function.id());
        }
        return ids;
    }
}
