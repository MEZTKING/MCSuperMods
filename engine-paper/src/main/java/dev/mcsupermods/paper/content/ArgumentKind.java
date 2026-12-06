package dev.mcsupermods.paper.content;

import java.util.Locale;
import java.util.Optional;

/**
 * MSM's 44 command argument types (ADR 0096 D1, ADR 0111 D2; the same list as the Fabric runtime's
 * {@code CommandParser.ArgumentType}), each with the family it is built and read in on Paper. 33 have a native Paper
 * argument (B780 P8); the 11 of {@link Family#PLAIN} have none and are parsed as a plain argument and checked by the
 * server when the command runs (ADR 0134 D4), so the player's client shows them without its own checks.
 */
public enum ArgumentKind {
    INTEGER(Family.PRIMITIVE),
    NUMBER(Family.PRIMITIVE),
    WORD(Family.PRIMITIVE),
    TEXT(Family.PRIMITIVE),
    BOOLEAN(Family.PRIMITIVE),
    PLAYER(Family.SELECTOR),
    PLAYERS(Family.SELECTOR),
    ENTITY(Family.SELECTOR),
    POSITION(Family.PLACE),
    BLOCK_POSITION(Family.PLACE),
    ITEM(Family.GAME_VALUE),
    BLOCK(Family.GAME_VALUE),
    DIMENSION(Family.GAME_VALUE),
    TIME(Family.GAME_VALUE),
    TEAM_COLOUR(Family.GAME_VALUE),
    HEX_COLOUR(Family.GAME_VALUE),
    ROTATION(Family.PLACE),
    ANGLE(Family.PLACE),
    UUID(Family.GAME_VALUE),
    OBJECTIVE(Family.PLAIN),
    SCORE_HOLDER(Family.PLAIN),
    SCORE_HOLDERS(Family.PLAIN),
    ITEM_PREDICATE(Family.GAME_VALUE),
    BLOCK_PREDICATE(Family.GAME_VALUE),
    EFFECT(Family.REGISTRY),
    ENCHANTMENT(Family.REGISTRY),
    BIOME(Family.REGISTRY),
    BIOME_OR_TAG(Family.PLAIN),
    STRUCTURE(Family.REGISTRY),
    STRUCTURE_OR_TAG(Family.PLAIN),
    ENTITY_TYPE(Family.REGISTRY),
    PARTICLE(Family.REGISTRY),
    GAME_MODE(Family.GAME_VALUE),
    TEXT_COMPONENT(Family.GAME_VALUE),
    INT_RANGE(Family.GAME_VALUE),
    IDENTIFIER(Family.GAME_VALUE),
    TEAM(Family.PLAIN),
    SLOT(Family.PLAIN),
    NBT(Family.PLAIN),
    MESSAGE(Family.GAME_VALUE),
    DIALOG(Family.REGISTRY),
    LOOT_TABLE(Family.PLAIN),
    ADVANCEMENT(Family.PLAIN),
    RECIPE(Family.PLAIN);

    /** How a type is built and read on Paper. */
    public enum Family {
        /** Brigadier's own: integer, number, word, text, boolean. */
        PRIMITIVE,
        /** Paper's entity selectors: player, players, entity. */
        SELECTOR,
        /** Positions and turns, resolved against the source: position, block position, rotation, angle. */
        PLACE,
        /** Paper's other native arguments over game values (items, blocks, colours, components, ranges...). */
        GAME_VALUE,
        /** Paper's registry arguments: effect, enchantment, biome, structure, entity type, particle, dialog. */
        REGISTRY,
        /** No native Paper argument (ADR 0134 D4): parsed plain, checked by the server when the command runs. */
        PLAIN
    }

    private final Family family;

    ArgumentKind(Family family) {
        this.family = family;
    }

    public Family family() {
        return family;
    }

    /** Whether Paper offers a native argument for this type (33 of 44, B780 P8). */
    public boolean nativeOnPaper() {
        return family != Family.PLAIN;
    }

    /** The name in the index and in {@code msm:command} files: {@code block_position}. */
    public String serialName() {
        return name().toLowerCase(Locale.ROOT);
    }

    /** Whether {@code min} and {@code max} mean anything for this type. */
    public boolean ranged() {
        return this == INTEGER || this == NUMBER;
    }

    /** Whether the type takes the rest of the line, so it must be the last argument ({@code text}, {@code message}). */
    public boolean greedy() {
        return this == TEXT || this == MESSAGE;
    }

    /** The type named {@code name} in the index, if there is one. */
    public static Optional<ArgumentKind> bySerialName(String name) {
        for (ArgumentKind kind : values()) {
            if (kind.serialName().equals(name)) {
                return Optional.of(kind);
            }
        }
        return Optional.empty();
    }
}
