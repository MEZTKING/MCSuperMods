package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.builder.ArgumentBuilder;
import com.mojang.brigadier.builder.LiteralArgumentBuilder;
import com.mojang.brigadier.builder.RequiredArgumentBuilder;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Entry;
import java.util.List;
import java.util.function.Predicate;

/**
 * Builds one literal's Brigadier tree for an index command (whatever it runs), as the Fabric runtime's {@code CommandBuilder}: the literal,
 * {@code requires} when the command has a permission check, then one argument node per argument in order; every node
 * from the last required argument on runs the command with the number of arguments given (optional arguments only come
 * at the end, checked by {@code IndexReader}). Generic over the source, so JUnit builds it over plain Brigadier.
 */
public final class CommandTree {
    /** Runs a command given the first {@code present} arguments. */
    @FunctionalInterface
    public interface Runner<S> {
        int run(CommandContext<S> context, int present) throws CommandSyntaxException;
    }

    /** The Brigadier type of each argument ({@link PaperArgumentTypes} on a server). */
    @FunctionalInterface
    public interface Types {
        ArgumentType<?> type(Argument argument, boolean last);
    }

    private CommandTree() {}

    /** The tree of {@code literal} (the command's label or one of its aliases); {@code requires} null for none. */
    public static <S> LiteralArgumentBuilder<S> build(String literal, Entry command, Types types, Predicate<S> requires,
            Runner<S> runner) {
        LiteralArgumentBuilder<S> root = LiteralArgumentBuilder.literal(literal);
        if (requires != null) {
            root.requires(requires);
        }
        List<Argument> args = command.arguments();
        int lastRequired = command.lastRequired();
        ArgumentBuilder<S, ?> chain = null;
        for (int i = args.size() - 1; i >= 0; i--) {
            Argument arg = args.get(i);
            RequiredArgumentBuilder<S, ?> node = RequiredArgumentBuilder.argument(arg.name(), types.type(arg, i == args.size() - 1));
            if (chain != null) {
                node.then(chain);
            }
            if (i >= lastRequired) {
                int present = i + 1;
                node.executes(context -> runner.run(context, present));
            }
            chain = node;
        }
        if (chain != null) {
            root.then(chain);
        }
        if (lastRequired < 0) {
            root.executes(context -> runner.run(context, 0));
        }
        return root;
    }
}
