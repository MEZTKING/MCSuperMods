package dev.mcsupermods.runtime.gametest;

import com.mojang.brigadier.ParseResults;
import com.mojang.brigadier.context.CommandContextBuilder;
import com.mojang.brigadier.context.ParsedCommandNode;
import com.mojang.brigadier.suggestion.Suggestions;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.minecraft.client.Minecraft;
import net.minecraft.commands.SuggestionBox;
import net.minecraft.commands.suggestions.SuggestionContext;

/**
 * Version seam for the client GameTests (ADR 0038 D2; B1211): the command tree a joined client was sent, as chat reads
 * it. 26.4 (the release): the connection's suggestion tree ({@code commandSuggestions}).
 */
final class ClientCommandTree {
    private ClientCommandTree() {}

    /** What the client's tree read of {@code input}: the nodes in order and the text left unread. */
    record Parsed(List<String> nodes, String unread) {}

    static Parsed parse(Minecraft mc, String input) {
        SuggestionBox.Result result = mc.getConnection().commandSuggestions().parse(input, mc.getConnection().getSuggestionsProvider());
        ParseResults<SuggestionContext> parsed = result.parseResults();
        List<String> nodes = new ArrayList<>();
        for (CommandContextBuilder<SuggestionContext> c = parsed.getContext(); c != null; c = c.getChild()) {
            for (ParsedCommandNode<SuggestionContext> node : c.getNodes()) {
                nodes.add(node.getNode().getName());
            }
        }
        return new Parsed(nodes, parsed.getReader().getRemaining());
    }

    /** The completions chat offers for {@code input} (no leading slash). */
    static CompletableFuture<Suggestions> suggest(Minecraft mc, String input) {
        return mc.getConnection().commandSuggestions().parse(input, mc.getConnection().getSuggestionsProvider()).computeSuggestions();
    }
}
