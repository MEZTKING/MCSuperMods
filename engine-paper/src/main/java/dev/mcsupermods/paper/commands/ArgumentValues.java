package dev.mcsupermods.paper.commands;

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
import java.util.stream.Collectors;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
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
            case PLAYER -> {
                // The name, not the UUID: vanilla commands such as give refuse a UUID for a player (B464a).
                List<Player> players = context.getArgument(name, PlayerSelectorArgumentResolver.class).resolve(source);
                yield MacroValue.of(players.getFirst().getName());
            }
            case PLAYERS -> MacroValue.of(context.getArgument(name, PlayerSelectorArgumentResolver.class).resolve(source).stream()
                    .map(Player::getName).collect(Collectors.joining(" ")));
            case ENTITY -> {
                List<Entity> entities = context.getArgument(name, EntitySelectorArgumentResolver.class).resolve(source);
                yield MacroValue.of(entities.getFirst().getUniqueId().toString());
            }
            case POSITION -> {
                FinePosition pos = context.getArgument(name, FinePositionResolver.class).resolve(source);
                yield MacroValue.of(pos.x() + " " + pos.y() + " " + pos.z());
            }
            case BLOCK_POSITION -> {
                BlockPosition pos = context.getArgument(name, BlockPositionResolver.class).resolve(source);
                yield MacroValue.of(pos.blockX() + " " + pos.blockY() + " " + pos.blockZ());
            }
            case ITEM -> MacroValue.of(context.getArgument(name, ItemStack.class).getType().getKey().asString());
            case BLOCK -> MacroValue.of(context.getArgument(name, BlockState.class).getType().getKey().asString());
            case DIMENSION -> MacroValue.of(context.getArgument(name, World.class).getKey().asString());
            case TIME -> MacroValue.of((int) context.getArgument(name, Integer.class));
            case TEAM_COLOUR -> MacroValue.of(NamedTextColor.NAMES.keyOrThrow(context.getArgument(name, NamedTextColor.class)));
            case HEX_COLOUR -> MacroValue.of(String.format(Locale.ROOT, "#%06X", context.getArgument(name, TextColor.class).value() & 0xFFFFFF));
            case ROTATION -> {
                Rotation rotation = context.getArgument(name, RotationResolver.class).resolve(source);
                yield MacroValue.of(rotation.yaw() + " " + rotation.pitch());
            }
            case ANGLE -> MacroValue.of(context.getArgument(name, AngleResolver.class).resolve(source));
            case UUID -> MacroValue.of(context.getArgument(name, UUID.class).toString());
            case ITEM_PREDICATE, BLOCK_PREDICATE, TEXT_COMPONENT, INT_RANGE -> MacroValue.of(Typed.of(context, name));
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
            case SCORE_HOLDER, SCORE_HOLDERS -> MacroValue.of(String.join(" ", PlainValues.scoreHolders(
                    StringArgumentType.getString(context, name), arg.type() == dev.mcsupermods.paper.content.ArgumentKind.SCORE_HOLDER,
                    () -> new ArrayList<>(scoreboard().getEntries()), selector -> select(source, selector))));
            case BIOME_OR_TAG -> MacroValue.of(idOrTag(RegistryKey.BIOME, StringArgumentType.getString(context, name), "biome"));
            case STRUCTURE_OR_TAG -> MacroValue.of(idOrTag(RegistryKey.STRUCTURE, StringArgumentType.getString(context, name), "structure"));
            case LOOT_TABLE -> MacroValue.of(exists(context.getArgument(name, Key.class), "loot table",
                    key -> Bukkit.getLootTable(key) != null));
            case ADVANCEMENT -> MacroValue.of(exists(context.getArgument(name, Key.class), "advancement",
                    key -> Bukkit.getAdvancement(key) != null));
            case RECIPE -> MacroValue.of(exists(context.getArgument(name, Key.class), "recipe", key -> Bukkit.getRecipe(key) != null));
        };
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
