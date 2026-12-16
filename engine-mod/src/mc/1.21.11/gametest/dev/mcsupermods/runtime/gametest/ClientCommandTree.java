package dev.mcsupermods.runtime.gametest;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.ParseResults;
import com.mojang.brigadier.context.CommandContextBuilder;
import com.mojang.brigadier.context.ParsedCommandNode;
import com.mojang.brigadier.suggestion.Suggestions;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientSuggestionProvider;

/**
 * Version seam for the client GameTests (ADR 0038 D2; B1211): the command tree a joined client was sent, as chat reads
 * it. 1.21.11, as 26.3 (checked with {@code javap}, 2026-12-16): the connection's dispatcher ({@code getCommands}).
 */
final class ClientCommandTree {
    private ClientCommandTree() {}

    /** What the client's tree read of {@code input}: the nodes in order and the text left unread. */
    record Parsed(List<String> nodes, String unread) {}

    static Parsed parse(Minecraft mc, String input) {
        CommandDispatcher<ClientSuggestionProvider> commands = mc.getConnection().getCommands();
        ParseResults<ClientSuggestionProvider> parsed = commands.parse(input, mc.getConnection().getSuggestionsProvider());
        List<String> nodes = new ArrayList<>();
        for (CommandContextBuilder<ClientSuggestionProvider> c = parsed.getContext(); c != null; c = c.getChild()) {
            for (ParsedCommandNode<ClientSuggestionProvider> node : c.getNodes()) {
                nodes.add(node.getNode().getName());
            }
        }
        return new Parsed(nodes, parsed.getReader().getRemaining());
    }

    /** The completions chat offers for {@code input} (no leading slash). */
    static CompletableFuture<Suggestions> suggest(Minecraft mc, String input) {
        CommandDispatcher<ClientSuggestionProvider> commands = mc.getConnection().getCommands();
        return commands.getCompletionSuggestions(commands.parse(input, mc.getConnection().getSuggestionsProvider()));
    }
}
