package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** The kill criteria a death turned into a respawn still completes (no_death_screen, B784). */
class KillCreditTest {
    @Test
    void readsTheHeartsKillPair() {
        // The hearts mechanic's pair (K3): the victim's side and the killer's, each with only the entity's type.
        String victim = """
                {"criteria":{"killed":{"trigger":"minecraft:entity_killed_player",
                  "conditions":{"entity":[{"condition":"minecraft:entity_properties","entity":"this",
                    "predicate":{"type":"minecraft:player"}}]}}},
                 "rewards":{"function":"demo:msm_games/game/x/hearts/lost"}}""";
        String killer = """
                {"criteria":{"kill":{"trigger":"minecraft:player_killed_entity",
                  "conditions":{"entity":[{"condition":"minecraft:entity_properties","predicate":{"type":"player"}}],
                    "killing_blow":{"tags":[{"id":"minecraft:is_projectile","expected":false}]}}},
                  "other":{"trigger":"minecraft:tick"}}}""";
        List<String> skipped = new ArrayList<>();
        List<KillCredit.Criterion> lost = KillCredit.criteriaOf("demo:x/lost", victim, skipped);
        List<KillCredit.Criterion> won = KillCredit.criteriaOf("demo:x/won", killer, skipped);
        assertEquals(List.of(), skipped);
        assertEquals(List.of(new KillCredit.Criterion("demo:x/lost", "killed", false, Optional.of("minecraft:player"), Map.of())), lost);
        assertEquals(1, won.size(), "the tick criterion is not a kill");
        KillCredit.Criterion kill = won.getFirst();
        assertTrue(kill.killerSide());
        assertTrue(kill.matches("minecraft:player", tag -> false));
        assertFalse(kill.matches("minecraft:player", tag -> tag.equals("minecraft:is_projectile")), "a projectile");
        assertFalse(kill.matches("minecraft:zombie", tag -> false), "another type");
    }

    @Test
    void namesWhatItCannotCheck() {
        String text = """
                {"criteria":{"far":{"trigger":"minecraft:player_killed_entity",
                  "conditions":{"entity":[{"condition":"minecraft:entity_properties","predicate":{"location":{}}}]}},
                  "near":{"trigger":"minecraft:player_killed_entity"}}}""";
        List<String> skipped = new ArrayList<>();
        List<KillCredit.Criterion> found = KillCredit.criteriaOf("demo:far", text, skipped);
        assertEquals(1, found.size());
        assertEquals("near", found.getFirst().name());
        assertTrue(found.getFirst().matches("minecraft:cow", tag -> true), "no conditions: any kill");
        assertEquals(1, skipped.size());
        assertTrue(skipped.getFirst().contains("demo:far (far)"), skipped.toString());
        assertEquals(List.of(), KillCredit.criteriaOf("demo:bad", "not json", skipped));
    }
}
