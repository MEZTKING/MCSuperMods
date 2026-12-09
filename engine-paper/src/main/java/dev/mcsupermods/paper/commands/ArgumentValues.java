package dev.mcsupermods.paper.commands;

import com.google.common.collect.Range;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.DoubleArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.commands.PlainValues.IdOrTag;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import io.papermc.paper.command.brigadier.argument.SignedMessageResolver;
import io.papermc.paper.command.brigadier.argument.range.IntegerRangeProvider;
import io.papermc.paper.command.brigadier.argument.resolvers.AngleResolver;
import io.papermc.paper.command.brigadier.argument.resolvers.BlockPositionResolver;
import io.papermc.paper.command.brigadier.argument.resolvers.FinePositionResolver;
import io.papermc.paper.command.brigadier.argument.resolvers.RotationResolver;
import io.papermc.paper.command.brigadier.argument.resolvers.selector.EntitySelectorArgumentResolver;
import io.papermc.paper.command.brigadier.argument.resolvers.selector.PlayerSelectorArgumentResolver;
import io.papermc.paper.math.BlockPosition;
import io.papermc.paper.math.FinePosition;
import io.papermc.paper.math.Rotation;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import io.papermc.paper.registry.TypedKey;
import io.papermc.paper.registry.tag.TagKey;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.Keyed;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.World;
import org.bukkit.block.BlockState;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.scoreboard.Scoreboard;

/**
 * The macro value a running command hands its function for each argument, exactly as the Fabric runtime's
 * {@code CommandArguments.put} documents them: integer an int, number a double, word and text the text, boolean a
 * byte, player the player's name, entity the entity's UUID, players the names separated by spaces, position
 * {@code "x y z"} as doubles, block position {@code "x y z"} as integers, item and block the registry id; dimension,
 * effect, enchantment, biome, entity type, structure, advancement, recipe, loot table, dialog and identifier the id;
 * biome or tag and structure or tag the id or {@code #tag}; time the ticks; team colour its name; hex colour
 * {@code #RRGGBB}; rotation {@code "yaw pitch"}; angle a float; UUID, objective, team and score holder the name or text;
 * score holders the names separated by spaces; particle the type's id; game mode its name; item and block predicates,
 * slot, text component and int range what was typed; NBT the compound as typed (Fabric writes it normalised); message
 * the text (selectors in it are passed as typed on Paper).
 */
public final class ArgumentValues {
    private ArgumentValues() {}

    /** The macro value of {@code arg} in {@code context}. */
    public static MacroValue read(CommandContext<CommandSourceStack> context, Argument arg) throws CommandSyntaxException {
        String name = arg.name();
        CommandSourceStack source = context.getSource();
        return switch (arg.type()) {
            case INTEGER -> MacroValue.of(IntegerArgumentType.getInteger(context, name));
            case NUMBER -> MacroValue.of(DoubleArgumentType.getDouble(context, name));
            case WORD, TEXT -> MacroValue.of(StringArgumentType.getString(context, name));
            case BOOLEAN -> MacroValue.of(BoolArgumentType.getBool(context, name));
            // The eight whose script value is not the macro's: read once for both (a selector such as @r picks once).
            case PLAYER, PLAYERS, POSITION, BLOCK_POSITION -> value(context, arg).macro();
            case ENTITY -> {
                List<Entity> entities = context.getArgument(name, EntitySelectorArgumentResolver.class).resolve(source);
                yield MacroValue.of(entities.getFirst().getUniqueId().toString());
            }
            case ITEM -> MacroValue.of(context.getArgument(name, ItemStack.class).getType().getKey().asString());
            case BLOCK -> MacroValue.of(context.getArgument(name, BlockState.class).getType().getKey().asString());
            case DIMENSION -> MacroValue.of(context.getArgument(name, World.class).getKey().asString());
            case TIME -> MacroValue.of((int) context.getArgument(name, Integer.class));
            case TEAM_COLOUR -> MacroValue.of(NamedTextColor.NAMES.keyOrThrow(context.getArgument(name, NamedTextColor.class)));
            case HEX_COLOUR -> MacroValue.of(String.format(Locale.ROOT, "#%06X", context.getArgument(name, TextColor.class).value() & 0xFFFFFF));
            case ROTATION, TEXT_COMPONENT, INT_RANGE, SCORE_HOLDERS -> value(context, arg).macro();
            case ANGLE -> MacroValue.of(context.getArgument(name, AngleResolver.class).resolve(source));
            case UUID -> MacroValue.of(context.getArgument(name, UUID.class).toString());
            case ITEM_PREDICATE, BLOCK_PREDICATE -> MacroValue.of(Typed.of(context, name));
            case EFFECT -> MacroValue.of(registryId(RegistryKey.MOB_EFFECT, context.getArgument(name, Object.class), context, name));
            case ENCHANTMENT -> MacroValue.of(registryId(RegistryKey.ENCHANTMENT, context.getArgument(name, Object.class), context, name));
            case ENTITY_TYPE -> MacroValue.of(registryId(RegistryKey.ENTITY_TYPE, context.getArgument(name, Object.class), context, name));
            case PARTICLE -> MacroValue.of(registryId(RegistryKey.PARTICLE_TYPE, context.getArgument(name, Object.class), context, name));
            case DIALOG -> MacroValue.of(registryId(RegistryKey.DIALOG, context.getArgument(name, Object.class), context, name));
            case BIOME, STRUCTURE -> MacroValue.of(context.getArgument(name, TypedKey.class).key().asString());
            case GAME_MODE -> MacroValue.of(context.getArgument(name, GameMode.class).name().toLowerCase(Locale.ROOT));
            case IDENTIFIER -> MacroValue.of(context.getArgument(name, Key.class).asString());
            case MESSAGE -> MacroValue.of(context.getArgument(name, SignedMessageResolver.class).content());
            // The 11 plain types (ADR 0134 D4): checked here, by the server.
            case OBJECTIVE -> MacroValue.of(PlainValues.known(StringArgumentType.getString(context, name),
                    n -> scoreboard().getObjective(n) != null, "scoreboard objective"));
            case TEAM -> MacroValue.of(PlainValues.known(StringArgumentType.getString(context, name),
                    n -> scoreboard().getTeam(n) != null, "team"));
            case SLOT -> MacroValue.of(PlainValues.slot(StringArgumentType.getString(context, name)));
            case NBT -> MacroValue.of(PlainValues.compound(StringArgumentType.getString(context, name)));
            case SCORE_HOLDER -> MacroValue.of(String.join(" ", PlainValues.scoreHolders(StringArgumentType.getString(context, name),
                    true, () -> new ArrayList<>(scoreboard().getEntries()), selector -> select(source, selector))));
            case BIOME_OR_TAG -> MacroValue.of(idOrTag(RegistryKey.BIOME, StringArgumentType.getString(context, name), "biome"));
            case STRUCTURE_OR_TAG -> MacroValue.of(idOrTag(RegistryKey.STRUCTURE, StringArgumentType.getString(context, name), "structure"));
            case LOOT_TABLE -> MacroValue.of(exists(context.getArgument(name, Key.class), "loot table",
                    key -> Bukkit.getLootTable(key) != null));
            case ADVANCEMENT -> MacroValue.of(exists(context.getArgument(name, Key.class), "advancement",
                    key -> Bukkit.getAdvancement(key) != null));
            case RECIPE -> MacroValue.of(exists(context.getArgument(name, Key.class), "recipe", key -> Bukkit.getRecipe(key) != null));
        };
    }

    /** An argument both ways: the macro value for the command's function and the value a script reads. */
    public record Value(MacroValue macro, JsonElement script) {}

    /**
     * {@link #read} with the value the script event {@code command} and a {@code run_script} action read for the same
     * argument ({@code CommandEvent.args}, {@code ActionEvent.args}), as the Fabric runtime's {@code CommandArguments.put}:
     * a number, text or true or false as the macro, but a player its UUID, players an array of names, a position and a
     * block position an array of three numbers, a rotation {@code [yaw, pitch]}, score holders an array of names, a text
     * component its plain text and an int range {@code { min?, max? }}. The argument is read once.
     */
    public static Value value(CommandContext<CommandSourceStack> context, Argument arg) throws CommandSyntaxException {
        String name = arg.name();
        CommandSourceStack source = context.getSource();
        return switch (arg.type()) {
            case PLAYER -> {
                // The macro gets the name, not the UUID: vanilla commands such as give refuse a UUID for a player
                // (B464a). The script event keeps the UUID (Script API 1.6 documents it).
                Player player = context.getArgument(name, PlayerSelectorArgumentResolver.class).resolve(source).getFirst();
                yield new Value(MacroValue.of(player.getName()), new JsonPrimitive(player.getUniqueId().toString()));
            }
            case PLAYERS -> {
                List<String> names = context.getArgument(name, PlayerSelectorArgumentResolver.class).resolve(source).stream()
                        .map(Player::getName).toList();
                yield new Value(MacroValue.of(String.join(" ", names)), array(names));
            }
            case POSITION -> {
                FinePosition pos = context.getArgument(name, FinePositionResolver.class).resolve(source);
                yield new Value(MacroValue.of(pos.x() + " " + pos.y() + " " + pos.z()), numbers(pos.x(), pos.y(), pos.z()));
            }
            case BLOCK_POSITION -> {
                BlockPosition pos = context.getArgument(name, BlockPositionResolver.class).resolve(source);
                yield new Value(MacroValue.of(pos.blockX() + " " + pos.blockY() + " " + pos.blockZ()),
                        numbers(pos.blockX(), pos.blockY(), pos.blockZ()));
            }
            case ROTATION -> {
                Rotation rotation = context.getArgument(name, RotationResolver.class).resolve(source);
                yield new Value(MacroValue.of(rotation.yaw() + " " + rotation.pitch()), numbers(rotation.yaw(), rotation.pitch()));
            }
            case SCORE_HOLDERS -> {
                List<String> names = PlainValues.scoreHolders(StringArgumentType.getString(context, name), false,
                        () -> new ArrayList<>(scoreboard().getEntries()), selector -> select(source, selector));
                yield new Value(MacroValue.of(String.join(" ", names)), array(names));
            }
            // The macro is what was typed; the script reads the plain text (selectors in it are not resolved on Paper).
            case TEXT_COMPONENT -> new Value(MacroValue.of(Typed.of(context, name)),
                    new JsonPrimitive(PlainTextComponentSerializer.plainText().serialize(context.getArgument(name, Component.class))));
            case INT_RANGE -> {
                Range<Integer> bounds = context.getArgument(name, IntegerRangeProvider.class).range();
                JsonObject range = new JsonObject();
                if (bounds.hasLowerBound()) {
                    range.addProperty("min", bounds.lowerEndpoint());
                }
                if (bounds.hasUpperBound()) {
                    range.addProperty("max", bounds.upperEndpoint());
                }
                yield new Value(MacroValue.of(Typed.of(context, name)), range);
            }
            default -> {
                MacroValue macro = read(context, arg);
                yield new Value(macro, script(macro));
            }
        };
    }

    /** The script value of an argument whose macro says it all: a number, true or false, or text. */
    static JsonElement script(MacroValue macro) {
        return switch (macro) {
            case MacroValue.IntValue v -> new JsonPrimitive(v.value());
            case MacroValue.DoubleValue v -> new JsonPrimitive(v.value());
            case MacroValue.FloatValue v -> new JsonPrimitive(v.value());
            case MacroValue.BooleanValue v -> new JsonPrimitive(v.value());
            case MacroValue.TextValue v -> new JsonPrimitive(v.value());
        };
    }

    private static JsonArray array(List<String> names) {
        JsonArray out = new JsonArray();
        names.forEach(out::add);
        return out;
    }

    private static JsonArray numbers(Number... values) {
        JsonArray out = new JsonArray();
        for (Number value : values) {
            out.add(value);
        }
        return out;
    }

    private static Scoreboard scoreboard() {
        return Bukkit.getScoreboardManager().getMainScoreboard();
    }

    /** A selector's score holder names: players by name, other entities by UUID (as vanilla's score holders). */
    private static List<String> select(CommandSourceStack source, String selector) throws CommandSyntaxException {
        try {
            return Bukkit.selectEntities(source.getSender(), selector).stream()
                    .map(e -> e instanceof Player p ? p.getName() : e.getUniqueId().toString()).toList();
        } catch (IllegalArgumentException e) {
            throw PlainValues.error("'" + selector + "' is not a selector the server can read");
        }
    }

    /** The registry id of {@code value}, or what was typed when the registry does not name it. */
    @SuppressWarnings("unchecked")
    private static <T extends Keyed> String registryId(RegistryKey<T> key, Object value, CommandContext<CommandSourceStack> context,
            String name) {
        try {
            NamespacedKey id = RegistryAccess.registryAccess().getRegistry(key).getKey((T) value);
            if (id != null) {
                return id.asString();
            }
        } catch (RuntimeException e) {
            // Fall through to what was typed.
        }
        return Key.key(Typed.of(context, name)).asString();
    }

    private static <T extends Keyed> String idOrTag(RegistryKey<T> key, String typed, String what) throws CommandSyntaxException {
        IdOrTag value = PlainValues.idOrTag(typed, what);
        Registry<T> registry = RegistryAccess.registryAccess().getRegistry(key);
        boolean found = value.tag() ? registry.hasTag(TagKey.create(key, value.key())) : registry.get(value.key()) != null;
        if (!found) {
            throw PlainValues.error("There is no " + what + (value.tag() ? " tag" : "") + " \"" + value.printable() + "\"");
        }
        return value.printable();
    }

    /** {@code key} as an id the server knows, or an error. */
    private static String exists(Key key, String what, java.util.function.Predicate<NamespacedKey> known) throws CommandSyntaxException {
        NamespacedKey id = new NamespacedKey(key.namespace(), key.value());
        if (!known.test(id)) {
            throw PlainValues.error("There is no " + what + " \"" + id.asString() + "\"");
        }
        return id.asString();
    }
}
