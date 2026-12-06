package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.LiteralMessage;
import com.mojang.brigadier.StringReader;
import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.mojang.brigadier.exceptions.SimpleCommandExceptionType;
import com.mojang.brigadier.suggestion.Suggestions;
import com.mojang.brigadier.suggestion.SuggestionsBuilder;
import io.papermc.paper.command.brigadier.argument.CustomArgumentType;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.function.Supplier;

/**
 * A plain argument for the types Paper has no native argument for (ADR 0134 D4): the server reads the text with its own
 * rule and the player's client is sent a plain string argument (a {@code word}, or a greedy string when it is the
 * command's last argument), so the client shows no checks or colours for it. What was read is checked by the server when
 * the command runs ({@link PlainValues}).
 */
public final class PlainToken implements CustomArgumentType<String, String> {
    /** How much text the argument takes. */
    public enum Shape {
        /** Brigadier's unquoted string: letters, digits and {@code _ - . +} (objective and team names, slots). */
        UNQUOTED,
        /**
         * Up to the next space outside brackets, braces and quotes: a selector with its options ({@code @e[tag=a]}), an
         * id or tag ({@code #minecraft:is_forest}), a compound ({@code {a:1,b:"x y"}}).
         */
        TOKEN
    }

    private static final SimpleCommandExceptionType EXPECTED = new SimpleCommandExceptionType(new LiteralMessage("Expected a value"));
    private static final SimpleCommandExceptionType UNCLOSED = new SimpleCommandExceptionType(
            new LiteralMessage("A bracket, brace or quote is not closed"));

    private final Shape shape;
    private final boolean last;
    private final Supplier<Collection<String>> suggestions;

    /**
     * @param shape       how much text to take
     * @param last        whether it is the command's last argument (the client then gets a greedy string)
     * @param suggestions names to suggest (objectives, teams), or null
     */
    public PlainToken(Shape shape, boolean last, Supplier<Collection<String>> suggestions) {
        this.shape = shape;
        this.last = last;
        this.suggestions = suggestions;
    }

    public Shape shape() {
        return shape;
    }

    @Override
    public String parse(StringReader reader) throws CommandSyntaxException {
        int start = reader.getCursor();
        String out = shape == Shape.UNQUOTED ? reader.readUnquotedString() : readToken(reader);
        if (out.isEmpty()) {
            reader.setCursor(start);
            throw EXPECTED.createWithContext(reader);
        }
        return out;
    }

    /** Reads up to the next space that is outside brackets, braces and quotes. */
    static String readToken(StringReader reader) throws CommandSyntaxException {
        int start = reader.getCursor();
        int depth = 0;
        char quote = 0;
        while (reader.canRead()) {
            char c = reader.peek();
            if (quote != 0) {
                if (c == '\\' && reader.canRead(2)) {
                    reader.skip();
                } else if (c == quote) {
                    quote = 0;
                }
            } else if (c == '"' || c == '\'') {
                quote = c;
            } else if (c == '[' || c == '{' || c == '(') {
                depth++;
            } else if (c == ']' || c == '}' || c == ')') {
                if (depth == 0) {
                    break;
                }
                depth--;
            } else if (c == ' ' && depth == 0) {
                break;
            }
            reader.skip();
        }
        if (quote != 0 || depth != 0) {
            reader.setCursor(start);
            throw UNCLOSED.createWithContext(reader);
        }
        return reader.getString().substring(start, reader.getCursor());
    }

    @Override
    public ArgumentType<String> getNativeType() {
        return last ? StringArgumentType.greedyString() : StringArgumentType.word();
    }

    @Override
    public Collection<String> getExamples() {
        return shape == Shape.UNQUOTED ? List.of("name") : List.of("minecraft:id", "@p");
    }

    @Override
    public <S> CompletableFuture<Suggestions> listSuggestions(CommandContext<S> context, SuggestionsBuilder builder) {
        if (suggestions != null) {
            String typed = builder.getRemaining().toLowerCase(Locale.ROOT);
            try {
                for (String name : suggestions.get()) {
                    if (name.toLowerCase(Locale.ROOT).startsWith(typed)) {
                        builder.suggest(name);
                    }
                }
            } catch (RuntimeException e) {
                // Suggestions are a convenience; a server that cannot list names right now suggests nothing.
            }
        }
        return builder.buildFuture();
    }
}
