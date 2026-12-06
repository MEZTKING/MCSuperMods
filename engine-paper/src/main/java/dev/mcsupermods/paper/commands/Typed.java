package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.context.ParsedCommandNode;
import com.mojang.brigadier.tree.ArgumentCommandNode;

/** What was typed for an argument, exactly (Brigadier's parsed node range over the input), as the Fabric runtime reads it. */
public final class Typed {
    private Typed() {}

    public static <S> String of(CommandContext<S> context, String name) {
        for (CommandContext<S> c = context; c != null; c = c.getChild()) {
            for (ParsedCommandNode<S> node : c.getNodes()) {
                if (node.getNode() instanceof ArgumentCommandNode<?, ?> arg && arg.getName().equals(name)) {
                    return node.getRange().get(c.getInput());
                }
            }
        }
        return "";
    }
}
