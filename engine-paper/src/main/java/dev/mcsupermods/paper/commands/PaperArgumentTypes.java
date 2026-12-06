package dev.mcsupermods.paper.commands;

import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.DoubleArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import dev.mcsupermods.paper.commands.PlainToken.Shape;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import io.papermc.paper.command.brigadier.argument.ArgumentTypes;
import io.papermc.paper.registry.RegistryKey;
import java.util.Collection;
import java.util.List;
import java.util.function.Supplier;
import org.bukkit.Bukkit;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Team;

/**
 * The Paper argument of each of MSM's 44 argument types (B780 P8; ADR 0134 D4). The 33 native ones follow the spike's
 * table; {@code entity} is a single entity, as on Fabric. The 11 plain ones are a {@link PlainToken}, except
 * {@code loot_table}, {@code advancement} and {@code recipe}, which are Paper's {@code key()} (an id the client can read)
 * checked against the server's loot tables, advancements and recipes when the command runs.
 */
public final class PaperArgumentTypes implements CommandTree.Types {
    public static final PaperArgumentTypes INSTANCE = new PaperArgumentTypes();

    private PaperArgumentTypes() {}

    @Override
    public ArgumentType<?> type(Argument arg, boolean last) {
        return switch (arg.type()) {
            case INTEGER -> arg.min().isEmpty() && arg.max().isEmpty() ? IntegerArgumentType.integer()
                    : IntegerArgumentType.integer(arg.min().map(d -> (int) (double) d).orElse(Integer.MIN_VALUE),
                            arg.max().map(d -> (int) (double) d).orElse(Integer.MAX_VALUE));
            case NUMBER -> arg.min().isEmpty() && arg.max().isEmpty() ? DoubleArgumentType.doubleArg()
                    : DoubleArgumentType.doubleArg(arg.min().orElse(-Double.MAX_VALUE), arg.max().orElse(Double.MAX_VALUE));
            case WORD -> StringArgumentType.word();
            case TEXT -> StringArgumentType.greedyString();
            case BOOLEAN -> BoolArgumentType.bool();
            case PLAYER -> ArgumentTypes.player();
            case PLAYERS -> ArgumentTypes.players();
            case ENTITY -> ArgumentTypes.entity();
            case POSITION -> ArgumentTypes.finePosition(true);
            case BLOCK_POSITION -> ArgumentTypes.blockPosition();
            case ITEM -> ArgumentTypes.itemStack();
            case BLOCK -> ArgumentTypes.blockState();
            case DIMENSION -> ArgumentTypes.world();
            case TIME -> ArgumentTypes.time();
            case TEAM_COLOUR -> ArgumentTypes.namedColor();
            case HEX_COLOUR -> ArgumentTypes.hexColor();
            case ROTATION -> ArgumentTypes.rotation();
            case ANGLE -> ArgumentTypes.angle();
            case UUID -> ArgumentTypes.uuid();
            case ITEM_PREDICATE -> ArgumentTypes.itemPredicate();
            case BLOCK_PREDICATE -> ArgumentTypes.blockInWorldPredicate();
            case EFFECT -> ArgumentTypes.resource(RegistryKey.MOB_EFFECT);
            case ENCHANTMENT -> ArgumentTypes.resource(RegistryKey.ENCHANTMENT);
            case BIOME -> ArgumentTypes.resourceKey(RegistryKey.BIOME);
            case STRUCTURE -> ArgumentTypes.resourceKey(RegistryKey.STRUCTURE);
            case ENTITY_TYPE -> ArgumentTypes.resource(RegistryKey.ENTITY_TYPE);
            case PARTICLE -> ArgumentTypes.resource(RegistryKey.PARTICLE_TYPE);
            case GAME_MODE -> ArgumentTypes.gameMode();
            case TEXT_COMPONENT -> ArgumentTypes.component();
            case INT_RANGE -> ArgumentTypes.integerRange();
            case IDENTIFIER -> ArgumentTypes.key();
            case MESSAGE -> ArgumentTypes.signedMessage();
            case DIALOG -> ArgumentTypes.resource(RegistryKey.DIALOG);
            // The 11 without a native Paper argument (ADR 0134 D4).
            case OBJECTIVE -> new PlainToken(Shape.UNQUOTED, last, objectiveNames());
            case TEAM -> new PlainToken(Shape.UNQUOTED, last, teamNames());
            case SLOT -> new PlainToken(Shape.UNQUOTED, last, null);
            case SCORE_HOLDER, SCORE_HOLDERS, NBT, BIOME_OR_TAG, STRUCTURE_OR_TAG -> new PlainToken(Shape.TOKEN, last, null);
            case LOOT_TABLE, ADVANCEMENT, RECIPE -> ArgumentTypes.key();
        };
    }

    private static Supplier<Collection<String>> objectiveNames() {
        return () -> Bukkit.getScoreboardManager().getMainScoreboard().getObjectives().stream().map(Objective::getName).toList();
    }

    private static Supplier<Collection<String>> teamNames() {
        return () -> {
            List<String> names = Bukkit.getScoreboardManager().getMainScoreboard().getTeams().stream().map(Team::getName).toList();
            return names;
        };
    }
}
