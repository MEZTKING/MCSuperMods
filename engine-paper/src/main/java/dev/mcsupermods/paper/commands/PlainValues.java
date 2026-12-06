package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.LiteralMessage;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.mojang.brigadier.exceptions.SimpleCommandExceptionType;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import net.kyori.adventure.key.InvalidKeyException;
import net.kyori.adventure.key.Key;

/**
 * The pure checks of the plain argument types (ADR 0134 D4): the shape of what was typed, before the server is asked
 * whether the objective, team, tag or id exists ({@link ArgumentValues}). Each failure is a command error in words.
 */
public final class PlainValues {
    /** A slot name such as {@code hotbar.3}, {@code armor.head}, {@code weapon}, {@code player.crafting.0}. */
    static final Pattern SLOT = Pattern.compile("[a-z_]+(\\.[a-z0-9_]+)*");

    private PlainValues() {}

    static CommandSyntaxException error(String message) {
        return new SimpleCommandExceptionType(new LiteralMessage(message)).create();
    }

    /** {@code typed} as a slot name, or an error. */
    public static String slot(String typed) throws CommandSyntaxException {
        if (!SLOT.matcher(typed).matches()) {
            throw error("Unknown slot '" + typed + "'");
        }
        return typed;
    }

    /** {@code typed} as a compound ({@code {...}}), passed on as typed, or an error. */
    public static String compound(String typed) throws CommandSyntaxException {
        if (!typed.startsWith("{") || !typed.endsWith("}")) {
            throw error("Expected a compound such as {key:value}, got '" + typed + "'");
        }
        return typed;
    }

    /** An id or {@code #tag}: the full form ({@code minecraft:} added), whether it is a tag, or an error. */
    public record IdOrTag(Key key, boolean tag) {
        public String printable() {
            return (tag ? "#" : "") + key.asString();
        }
    }

    public static IdOrTag idOrTag(String typed, String what) throws CommandSyntaxException {
        boolean tag = typed.startsWith("#");
        String id = tag ? typed.substring(1) : typed;
        try {
            return new IdOrTag(Key.key(id), tag);
        } catch (InvalidKeyException | IllegalArgumentException e) {
            throw error("'" + typed + "' is not a " + what + " id or #tag");
        }
    }

    /** An id ({@code minecraft:} added), or an error. */
    public static Key id(String typed, String what) throws CommandSyntaxException {
        try {
            return Key.key(typed);
        } catch (InvalidKeyException | IllegalArgumentException e) {
            throw error("'" + typed + "' is not a " + what + " id");
        }
    }

    /**
     * The score holder names of {@code typed}: {@code *} is every name the scoreboard tracks, a selector ({@code @...}) is
     * resolved by {@code select} (players by name, other entities by UUID, as vanilla's score holders), anything else is
     * the name itself. {@code single} refuses more than one.
     */
    public static List<String> scoreHolders(String typed, boolean single, Supplier<List<String>> tracked,
            SelectorResolver select) throws CommandSyntaxException {
        List<String> out = new ArrayList<>();
        if (typed.equals("*")) {
            out.addAll(tracked.get());
        } else if (typed.startsWith("@")) {
            out.addAll(select.names(typed));
            if (out.isEmpty()) {
                throw error("No entity was found");
            }
        } else {
            out.add(typed);
        }
        if (single && out.size() > 1) {
            throw error("Only one score holder is allowed, but the provided selector allows more than one");
        }
        return out;
    }

    /** Resolves a selector to score holder names. */
    @FunctionalInterface
    public interface SelectorResolver {
        List<String> names(String selector) throws CommandSyntaxException;
    }

    /** Whether {@code name} is among {@code names} (the server's objectives or teams), or an error naming {@code what}. */
    public static String known(String name, Predicate<String> exists, String what) throws CommandSyntaxException {
        if (!exists.test(name)) {
            throw error("Unknown " + what + " '" + name + "'");
        }
        return name;
    }
}
