package dev.mcsupermods.paper.content;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** MSM's 44 argument types and their families on Paper (ADR 0111 D2; ADR 0134 D4, B780 P8). */
class ArgumentKindTest {
    @Test
    void hasThe44TypesOfTheFabricRuntimeInItsOrder() {
        List<String> names = Arrays.stream(ArgumentKind.values()).map(ArgumentKind::serialName).toList();
        assertEquals(List.of("integer", "number", "word", "text", "boolean", "player", "players", "entity", "position", "block_position",
                "item", "block", "dimension", "time", "team_colour", "hex_colour", "rotation", "angle", "uuid", "objective", "score_holder",
                "score_holders", "item_predicate", "block_predicate", "effect", "enchantment", "biome", "biome_or_tag", "structure",
                "structure_or_tag", "entity_type", "particle", "game_mode", "text_component", "int_range", "identifier", "team", "slot",
                "nbt", "message", "dialog", "loot_table", "advancement", "recipe"), names);
    }

    @Test
    void elevenArePlainAsAdr0134D4Says() {
        Set<String> plain = Arrays.stream(ArgumentKind.values()).filter(k -> !k.nativeOnPaper()).map(ArgumentKind::serialName)
                .collect(Collectors.toSet());
        assertEquals(Set.of("objective", "score_holder", "score_holders", "team", "slot", "nbt", "biome_or_tag", "structure_or_tag",
                "loot_table", "advancement", "recipe"), plain);
        assertEquals(33, Arrays.stream(ArgumentKind.values()).filter(ArgumentKind::nativeOnPaper).count());
    }

    @Test
    void familiesRangesAndGreedyTypes() {
        assertEquals(ArgumentKind.Family.PRIMITIVE, ArgumentKind.TEXT.family());
        assertEquals(ArgumentKind.Family.SELECTOR, ArgumentKind.ENTITY.family());
        assertEquals(ArgumentKind.Family.PLACE, ArgumentKind.ROTATION.family());
        assertEquals(ArgumentKind.Family.REGISTRY, ArgumentKind.DIALOG.family());
        assertEquals(ArgumentKind.Family.GAME_VALUE, ArgumentKind.MESSAGE.family());
        assertEquals(Set.of(ArgumentKind.INTEGER, ArgumentKind.NUMBER),
                Arrays.stream(ArgumentKind.values()).filter(ArgumentKind::ranged).collect(Collectors.toSet()));
        assertEquals(Set.of(ArgumentKind.TEXT, ArgumentKind.MESSAGE),
                Arrays.stream(ArgumentKind.values()).filter(ArgumentKind::greedy).collect(Collectors.toSet()));
        assertTrue(ArgumentKind.bySerialName("block_position").isPresent());
        assertTrue(ArgumentKind.bySerialName("BLOCK_POSITION").isEmpty());
    }
}
