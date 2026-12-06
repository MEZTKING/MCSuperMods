package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.tree.LiteralCommandNode;
import dev.mcsupermods.paper.bootstrap.MsmLog;
import dev.mcsupermods.paper.content.PaperIndex;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import io.papermc.paper.command.brigadier.Commands;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * Registers the index's commands in the bootstrapper's {@code LifecycleEvents.COMMANDS} handler, the only place where a
 * command exists before the data pack's functions are parsed (B780 P9), so a function can name it; the handler runs
 * again at every {@code /minecraft:reload}. One tree per literal (the label and each alias), as the Fabric runtime.
 *
 * <ul>
 *   <li>A literal that an earlier command of the index already has is an error and is dropped (the first keeps it).</li>
 *   <li>A literal the server already has a command for when the handler runs (a vanilla command, or another plugin's
 *       registered earlier) is an error and is not registered, so the game's command stays.</li>
 *   <li>A plain literal another plugin registers later goes to that plugin; {@code <mod id>:<literal>} always reaches
 *       this one (B780 P6).</li>
 * </ul>
 */
public final class CommandRegistrar {
    private CommandRegistrar() {}

    /** What was registered: commands and signal commands with at least one literal. */
    public record Counts(int commands, int signals) {}

    public static Counts register(Commands registrar, PaperIndex index, CommandRunner runner, MsmLog log) {
        Map<String, String> claimed = new HashMap<>();
        int commands = 0;
        int signals = 0;
        for (Command command : index.commands()) {
            int literals = 0;
            for (String literal : command.literals()) {
                String owner = claimed.putIfAbsent(literal, command.label());
                if (owner != null) {
                    log.error(named(literal, command) + " is already a literal of /" + owner + ", so it is dropped");
                    continue;
                }
                if (registrar.getDispatcher().getRoot().getChild(literal) != null) {
                    log.error(named(literal, command) + " is already a command of the game or another plugin, so this mod's /"
                            + literal + " is not registered");
                    continue;
                }
                try {
                    LiteralCommandNode<CommandSourceStack> node = CommandTree.<CommandSourceStack>build(literal, command,
                            PaperArgumentTypes.INSTANCE, Permissions.requirement(command.permission(), Permissions.node(index.mod(), command.label())),
                            (context, present) -> runner.run(command, context, present)).build();
                    Set<String> got = registrar.register(node, description(index, command));
                    if (!got.contains(literal)) {
                        log.warn("Paper registered /" + literal + " only as " + got);
                    }
                    literals++;
                } catch (RuntimeException e) {
                    log.error("/" + literal + " could not be registered: " + MsmLog.words(e));
                }
            }
            if (literals > 0) {
                if (command.runs() instanceof Runs.Signal) {
                    signals++;
                } else {
                    commands++;
                }
            }
        }
        return new Counts(commands, signals);
    }

    /** {@code /label}, or {@code /alias (an alias of /label)}. */
    static String named(String literal, Command command) {
        return literal.equals(command.label()) ? "/" + literal : "/" + literal + " (an alias of /" + command.label() + ")";
    }

    private static String description(PaperIndex index, Command command) {
        return command.runs() instanceof Runs.Signal
                ? "Rules signals of " + index.mod() + " (MCSuperMods)"
                : "A command of " + index.mod() + " (MCSuperMods)";
    }
}
