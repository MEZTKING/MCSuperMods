package dev.mcsupermods.runtime.commands;

import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.DoubleArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.mojang.brigadier.exceptions.DynamicCommandExceptionType;
import dev.mcsupermods.runtime.loader.CommandParser.Argument;
import java.util.Collection;
import net.minecraft.commands.CommandBuildContext;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.AngleArgument;
import net.minecraft.commands.arguments.ColorArgument;
import net.minecraft.commands.arguments.ComponentArgument;
import net.minecraft.commands.arguments.CompoundTagArgument;
import net.minecraft.commands.arguments.DimensionArgument;
import net.minecraft.commands.arguments.EntityArgument;
import net.minecraft.commands.arguments.GameModeArgument;
import net.minecraft.commands.arguments.HexColorArgument;
import net.minecraft.commands.arguments.IdentifierArgument;
import net.minecraft.commands.arguments.MessageArgument;
import net.minecraft.commands.arguments.ObjectiveArgument;
import net.minecraft.commands.arguments.ParticleArgument;
import net.minecraft.commands.arguments.RangeArgument;
import net.minecraft.commands.arguments.ResourceArgument;
import net.minecraft.commands.arguments.ResourceKeyArgument;
import net.minecraft.commands.arguments.ResourceOrIdArgument;
import net.minecraft.commands.arguments.ResourceOrTagArgument;
import net.minecraft.commands.arguments.ResourceOrTagKeyArgument;
import net.minecraft.commands.arguments.ScoreHolderArgument;
import net.minecraft.commands.arguments.SlotArgument;
import net.minecraft.commands.arguments.TeamArgument;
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
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.Item;
import net.minecraft.world.scores.ScoreHolder;

/**
 * Version seam (ADR 0038 D2; ADR 0149 D3, B1211): the Brigadier argument type of each of MSM's 44 argument kinds, and
 * the values of the kinds whose getters differ between versions ({@link CommandArguments} holds the rest). 1.21.11
 * (ADR 0158): as 26.3, the types take the {@link CommandBuildContext} and the key types {@code structure},
 * {@code structure_or_tag}, {@code advancement} and {@code recipe} are {@code resource_key} and
 * {@code resource_or_tag_key} (B525); a team colour is vanilla's {@code color} argument, a {@code ChatFormatting} whose
 * names are 26.x's team colours (checked with {@code javap}, 2026-12-16).
 */
public final class ArgumentTypes {
    private ArgumentTypes() {}

    /** The Brigadier type of {@code arg}; {@code min} and {@code max} bound integers (truncated) and numbers. */
    public static ArgumentType<?> type(Argument arg, CommandBuildContext buildContext) {
        return switch (arg.type()) {
            case INTEGER -> arg.min().isEmpty() && arg.max().isEmpty() ? IntegerArgumentType.integer()
                    : IntegerArgumentType.integer(arg.min().map(d -> (int) (double) d).orElse(Integer.MIN_VALUE),
                            arg.max().map(d -> (int) (double) d).orElse(Integer.MAX_VALUE));
            case NUMBER -> arg.min().isEmpty() && arg.max().isEmpty() ? DoubleArgumentType.doubleArg()
                    : DoubleArgumentType.doubleArg(arg.min().orElse(-Double.MAX_VALUE), arg.max().orElse(Double.MAX_VALUE));
            case WORD -> StringArgumentType.word();
            case TEXT -> StringArgumentType.greedyString();
            case BOOLEAN -> BoolArgumentType.bool();
            case PLAYER -> EntityArgument.player();
            case PLAYERS -> EntityArgument.players();
            case ENTITY -> EntityArgument.entity();
            case POSITION -> Vec3Argument.vec3();
            case BLOCK_POSITION -> BlockPosArgument.blockPos();
            case ITEM -> ItemArgument.item(buildContext);
            case BLOCK -> BlockStateArgument.block(buildContext);
            // ADR 0111 D2 as amended after B525: the 32 types that work on both versions and reach the client's tree.
            case DIMENSION -> DimensionArgument.dimension();
            case TIME -> TimeArgument.time();
            case TEAM_COLOUR -> ColorArgument.color();
            case HEX_COLOUR -> HexColorArgument.hexColor();
            case ROTATION -> RotationArgument.rotation();
            case ANGLE -> AngleArgument.angle();
            case UUID -> UuidArgument.uuid();
            case OBJECTIVE -> ObjectiveArgument.objective();
            case SCORE_HOLDER -> ScoreHolderArgument.scoreHolder();
            case SCORE_HOLDERS -> ScoreHolderArgument.scoreHolders();
            case ITEM_PREDICATE -> ItemPredicateArgument.itemPredicate(buildContext);
            case BLOCK_PREDICATE -> BlockPredicateArgument.blockPredicate(buildContext);
            case EFFECT -> ResourceArgument.resource(buildContext, Registries.MOB_EFFECT);
            case ENCHANTMENT -> ResourceArgument.resource(buildContext, Registries.ENCHANTMENT);
            case BIOME -> ResourceArgument.resource(buildContext, Registries.BIOME);
            case BIOME_OR_TAG -> ResourceOrTagArgument.resourceOrTag(buildContext, Registries.BIOME);
            // Key types: a registry-checked argument over structures disconnects every client (B525).
            case STRUCTURE -> ResourceKeyArgument.key(Registries.STRUCTURE);
            case STRUCTURE_OR_TAG -> ResourceOrTagKeyArgument.resourceOrTagKey(Registries.STRUCTURE);
            case ENTITY_TYPE -> ResourceArgument.resource(buildContext, Registries.ENTITY_TYPE);
            case PARTICLE -> ParticleArgument.particle(buildContext);
            case GAME_MODE -> GameModeArgument.gameMode();
            case TEXT_COMPONENT -> ComponentArgument.textComponent(buildContext);
            case INT_RANGE -> RangeArgument.intRange();
            case IDENTIFIER -> IdentifierArgument.id();
            case TEAM -> TeamArgument.team();
            case SLOT -> SlotArgument.slot();
            case NBT -> CompoundTagArgument.compoundTag();
            case MESSAGE -> MessageArgument.message();
            case DIALOG -> ResourceOrIdArgument.dialog(buildContext);
            case LOOT_TABLE -> ResourceOrIdArgument.lootTable(buildContext);
            case ADVANCEMENT -> ResourceKeyArgument.key(Registries.ADVANCEMENT);
            case RECIPE -> ResourceKeyArgument.key(Registries.RECIPE);
        };
    }

    /** The colour name of a {@code team_colour} argument ({@code dark_blue}, {@code reset}). */
    static String teamColour(CommandContext<CommandSourceStack> context, String name) {
        return ColorArgument.getColor(context, name).getSerializedName();
    }

    /** The item of an {@code item} argument. */
    static Item item(CommandContext<CommandSourceStack> context, String name) {
        return ItemArgument.getItem(context, name).getItem();
    }

    /** The one score holder of a {@code score_holder} argument. */
    static ScoreHolder scoreHolder(CommandContext<CommandSourceStack> context, String name) throws CommandSyntaxException {
        return ScoreHolderArgument.getName(context, name);
    }

    /** The score holders of a {@code score_holders} argument. */
    static Collection<? extends ScoreHolder> scoreHolders(CommandContext<CommandSourceStack> context, String name)
            throws CommandSyntaxException {
        return ScoreHolderArgument.getNames(context, name);
    }

    /**
     * The value of a key argument ({@code structure}, {@code structure_or_tag}, {@code advancement}, {@code recipe}) or
     * of a {@code dialog} or {@code loot_table} argument: the id ({@code #tag} for a tag), or what was typed for a dialog
     * or loot table written in place; null for any other kind.
     */
    static String keyText(CommandContext<CommandSourceStack> context, Argument arg) throws CommandSyntaxException {
        String name = arg.name();
        return switch (arg.type()) {
            case STRUCTURE -> ResourceKeyArgument.getStructure(context, name).key().identifier().toString();
            case STRUCTURE_OR_TAG -> ResourceOrTagKeyArgument.getResourceOrTagKey(context, name, Registries.STRUCTURE, NO_STRUCTURE)
                    .asPrintable();
            case ADVANCEMENT -> ResourceKeyArgument.getAdvancement(context, name).id().toString();
            case RECIPE -> ResourceKeyArgument.getRecipe(context, name).id().identifier().toString();
            case DIALOG -> ResourceOrIdArgument.getDialog(context, name).unwrapKey()
                    .map(k -> k.identifier().toString()).orElseGet(() -> CommandArguments.typed(context, name));
            case LOOT_TABLE -> ResourceOrIdArgument.getLootTable(context, name).unwrapKey()
                    .map(k -> k.identifier().toString()).orElseGet(() -> CommandArguments.typed(context, name));
            default -> null;
        };
    }

    /** Refused {@code structure_or_tag} ids, as vanilla's {@code /locate} words it. */
    private static final DynamicCommandExceptionType NO_STRUCTURE = new DynamicCommandExceptionType(
            id -> Component.literal("There is no structure or structure tag \"" + id + "\""));
}
