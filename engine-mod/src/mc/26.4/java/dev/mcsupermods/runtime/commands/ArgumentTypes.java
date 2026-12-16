package dev.mcsupermods.runtime.commands;

import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.runtime.loader.CommandParser.Argument;
import java.util.Collection;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.AngleArgument;
import net.minecraft.commands.arguments.BooleanArgument;
import net.minecraft.commands.arguments.ComponentArgument;
import net.minecraft.commands.arguments.CompoundTagArgument;
import net.minecraft.commands.arguments.DialogArgument;
import net.minecraft.commands.arguments.DimensionArgument;
import net.minecraft.commands.arguments.DoubleArgument;
import net.minecraft.commands.arguments.EntityArgument;
import net.minecraft.commands.arguments.GameModeArgument;
import net.minecraft.commands.arguments.HexColorArgument;
import net.minecraft.commands.arguments.IdentifierArgument;
import net.minecraft.commands.arguments.IntegerArgument;
import net.minecraft.commands.arguments.LootTableArgument;
import net.minecraft.commands.arguments.MessageArgument;
import net.minecraft.commands.arguments.ObjectiveArgument;
import net.minecraft.commands.arguments.ParticleArgument;
import net.minecraft.commands.arguments.RangeArgument;
import net.minecraft.commands.arguments.ResourceArgument;
import net.minecraft.commands.arguments.ResourceOrTagArgument;
import net.minecraft.commands.arguments.ScoreHolderArgument;
import net.minecraft.commands.arguments.SlotArgument;
import net.minecraft.commands.arguments.StringArgument;
import net.minecraft.commands.arguments.TeamArgument;
import net.minecraft.commands.arguments.TeamColorArgument;
import net.minecraft.commands.arguments.TimeArgument;
import net.minecraft.commands.arguments.UuidArgument;
import net.minecraft.commands.arguments.blocks.BlockPredicateArgument;
import net.minecraft.commands.arguments.blocks.BlockStateArgument;
import net.minecraft.commands.arguments.coordinates.BlockPosArgument;
import net.minecraft.commands.arguments.coordinates.RotationArgument;
import net.minecraft.commands.arguments.coordinates.Vec3Argument;
import net.minecraft.commands.arguments.item.ItemArgument;
import net.minecraft.commands.arguments.item.ItemPredicateArgument;
import net.minecraft.core.registries.Registries;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSets;
import net.minecraft.world.scores.ScoreHolder;

/**
 * Version seam (ADR 0038 D2; ADR 0149 D3, B1211): the argument type of each of MSM's 44 argument kinds, and the values
 * of the kinds whose getters differ between versions ({@link CommandArguments} holds the rest). 26.4 (the release of
 * 2026-12-08): the game parses commands with a parse context of its own, so no type takes the
 * {@link CommandBuildContext}; the command tree holds only the game's own argument classes, so Brigadier's number,
 * boolean and string types are the game's wrappers ({@code IntegerArgument}, {@code DoubleArgument},
 * {@code BooleanArgument}, {@code StringArgument}, registered as {@code integer}, {@code double}, {@code bool},
 * {@code word} and {@code greedy_string}); {@code resource_key} and {@code resource_or_tag_key} are merged into
 * {@code resource} and {@code resource_or_tag}, which vanilla's own {@code /place structure} uses, so the key types
 * {@code structure}, {@code structure_or_tag}, {@code advancement} and {@code recipe} use the merged types (the client
 * GameTest {@code MsmCommandClientGameTest} checks that a joined client keeps its connection, B525's failure, and is
 * offered the project's command). A loot table is checked with every loot context parameter allowed, as 26.3's
 * argument did not check one.
 */
public final class ArgumentTypes {
    private ArgumentTypes() {}

    /** The argument type of {@code arg}; {@code min} and {@code max} bound integers (truncated) and numbers. */
    public static ArgumentType<?> type(Argument arg, CommandBuildContext buildContext) {
        return switch (arg.type()) {
            case INTEGER -> arg.min().isEmpty() && arg.max().isEmpty() ? IntegerArgument.integer()
                    : IntegerArgument.integer(arg.min().map(d -> (int) (double) d).orElse(Integer.MIN_VALUE),
                            arg.max().map(d -> (int) (double) d).orElse(Integer.MAX_VALUE));
            case NUMBER -> arg.min().isEmpty() && arg.max().isEmpty() ? DoubleArgument.doubleArg()
                    : DoubleArgument.doubleArg(arg.min().orElse(-Double.MAX_VALUE), arg.max().orElse(Double.MAX_VALUE));
            case WORD -> StringArgument.word();
            case TEXT -> StringArgument.greedyString();
            case BOOLEAN -> BooleanArgument.bool();
            case PLAYER -> EntityArgument.player();
            case PLAYERS -> EntityArgument.players();
            case ENTITY -> EntityArgument.entity();
            case POSITION -> Vec3Argument.vec3();
            case BLOCK_POSITION -> BlockPosArgument.blockPos();
            case ITEM -> ItemArgument.item();
            case BLOCK -> BlockStateArgument.block();
            case DIMENSION -> DimensionArgument.dimension();
            // 26.3's TimeArgument.time() took no bound and allowed 0 and up; time(0) keeps that.
            case TIME -> TimeArgument.time(0);
            case TEAM_COLOUR -> TeamColorArgument.teamColor();
            case HEX_COLOUR -> HexColorArgument.hexColor();
            case ROTATION -> RotationArgument.rotation();
            case ANGLE -> AngleArgument.angle();
            case UUID -> UuidArgument.uuid();
            case OBJECTIVE -> ObjectiveArgument.objective();
            case SCORE_HOLDER -> ScoreHolderArgument.scoreHolder();
            case SCORE_HOLDERS -> ScoreHolderArgument.scoreHolders();
            case ITEM_PREDICATE -> ItemPredicateArgument.itemPredicate();
            case BLOCK_PREDICATE -> BlockPredicateArgument.blockPredicate();
            case EFFECT -> ResourceArgument.resource(Registries.MOB_EFFECT);
            case ENCHANTMENT -> ResourceArgument.resource(Registries.ENCHANTMENT);
            case BIOME -> ResourceArgument.resource(Registries.BIOME);
            case BIOME_OR_TAG -> ResourceOrTagArgument.resourceOrTag(Registries.BIOME);
            case STRUCTURE -> ResourceArgument.resource(Registries.STRUCTURE);
            case STRUCTURE_OR_TAG -> ResourceOrTagArgument.resourceOrTag(Registries.STRUCTURE);
            case ENTITY_TYPE -> ResourceArgument.resource(Registries.ENTITY_TYPE);
            case PARTICLE -> ParticleArgument.particle();
            case GAME_MODE -> GameModeArgument.gameMode();
            case TEXT_COMPONENT -> ComponentArgument.textComponent();
            case INT_RANGE -> RangeArgument.intRange();
            case IDENTIFIER -> IdentifierArgument.id();
            case TEAM -> TeamArgument.team();
            case SLOT -> SlotArgument.slot();
            case NBT -> CompoundTagArgument.compoundTag();
            case MESSAGE -> MessageArgument.message();
            case DIALOG -> DialogArgument.dialog();
            case LOOT_TABLE -> LootTableArgument.lootTable(LootContextParamSets.ALL_PARAMS);
            case ADVANCEMENT -> ResourceArgument.resource(Registries.ADVANCEMENT);
            case RECIPE -> ResourceArgument.resource(Registries.RECIPE);
        };
    }

    /** The colour name of a {@code team_colour} argument ({@code dark_blue}, {@code reset}). */
    static String teamColour(CommandContext<CommandSourceStack> context, String name) {
        return TeamColorArgument.getTeamColor(context, name).getSerializedName();
    }

    /** The item of an {@code item} argument. */
    static Item item(CommandContext<CommandSourceStack> context, String name) {
        return ItemArgument.getItem(context, name).item().value();
    }

    /** The one score holder of a {@code score_holder} argument ({@code *} is every tracked player, as on 26.3). */
    static ScoreHolder scoreHolder(CommandContext<CommandSourceStack> context, String name) throws CommandSyntaxException {
        return ScoreHolderArgument.getName(context, name, ScoreHolderArgument.TRACKED_PLAYERS_WILDCARD);
    }

    /** The score holders of a {@code score_holders} argument ({@code *} is every tracked player, as on 26.3). */
    static Collection<? extends ScoreHolder> scoreHolders(CommandContext<CommandSourceStack> context, String name)
            throws CommandSyntaxException {
        return ScoreHolderArgument.getNames(context, name, ScoreHolderArgument.TRACKED_PLAYERS_WILDCARD);
    }

    /**
     * The value of a key argument ({@code structure}, {@code structure_or_tag}, {@code advancement}, {@code recipe}) or
     * of a {@code dialog} or {@code loot_table} argument: the id ({@code #tag} for a tag), or what was typed for a dialog
     * or loot table written in place; null for any other kind.
     */
    static String keyText(CommandContext<CommandSourceStack> context, Argument arg) throws CommandSyntaxException {
        String name = arg.name();
        return switch (arg.type()) {
            case STRUCTURE -> ResourceArgument.getStructure(context, name).key().identifier().toString();
            case STRUCTURE_OR_TAG -> ResourceOrTagArgument.getResourceOrTag(context, name, Registries.STRUCTURE).asPrintable();
            case ADVANCEMENT -> ResourceArgument.getAdvancement(context, name).key().identifier().toString();
            case RECIPE -> ResourceArgument.getLearnableRecipe(context, name).id().identifier().toString();
            case DIALOG -> DialogArgument.getDialog(context, name).unwrapKey()
                    .map(k -> k.identifier().toString()).orElseGet(() -> CommandArguments.typed(context, name));
            case LOOT_TABLE -> LootTableArgument.getLootTable(context, name).getRegisteredNameIfPresent()
                    .orElseGet(() -> CommandArguments.typed(context, name));
            default -> null;
        };
    }
}
