package dev.mcsupermods.paper.actions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.actions.EventAction.Direction;
import dev.mcsupermods.paper.actions.EventAction.Target;
import dev.mcsupermods.paper.content.IndexReader;
import dev.mcsupermods.paper.content.IndexReaderTest;
import dev.mcsupermods.paper.content.PaperIndex;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.bukkit.NamespacedKey;
import org.bukkit.util.Vector;
import org.junit.jupiter.api.Test;

/** The twelve actions of a command's event as the index writes them: fields, defaults and limits as the Fabric runtime's. */
class ActionReaderTest {
    private static ActionReader.Result read(String json) {
        List<JsonObject> list = new ArrayList<>();
        JsonParser.parseString(json).getAsJsonArray().forEach(e -> list.add(e.getAsJsonObject()));
        return ActionReader.read(list);
    }

    private static EventAction one(String json) {
        ActionReader.Result result = read("[" + json + "]");
        assertEquals(Optional.empty(), result.error());
        return result.actions().getFirst();
    }

    private static String refused(String json) {
        ActionReader.Result result = read("[" + json + "]");
        assertTrue(result.actions().isEmpty(), "an event with an unreadable action runs none of them");
        return result.error().orElseThrow();
    }

    private static NamespacedKey key(String id) {
        return NamespacedKey.fromString(id);
    }

    @Test
    void readsEachOfTheTwelveWithItsDefaults() {
        assertEquals(new EventAction.GiveItem(key("minecraft:diamond"), 1), one("{\"type\":\"give_item\",\"item\":\"minecraft:diamond\"}"));
        assertEquals(new EventAction.GiveItem(key("minecraft:diamond"), 70), one("{\"type\":\"give_item\",\"item\":\"diamond\",\"count\":70}"));
        assertEquals(new EventAction.Heal(4, Target.SELF), one("{\"type\":\"heal\",\"amount\":4}"));
        assertEquals(new EventAction.Damage(2.5f, Target.OTHER), one("{\"type\":\"damage\",\"amount\":2.5,\"target\":\"other\"}"));
        assertEquals(new EventAction.Launch(1.5f, Direction.LOOK, 0, false, Target.SELF), one("{\"type\":\"launch\",\"strength\":1.5}"));
        assertEquals(new EventAction.Launch(2, Direction.HORIZONTAL, 0.5f, true, Target.OTHER),
                one("{\"type\":\"launch\",\"strength\":2,\"direction\":\"horizontal\",\"up\":0.5,\"add\":true,\"target\":\"other\"}"));
        EventAction.ApplyEffect effect = (EventAction.ApplyEffect) one("{\"type\":\"apply_effect\",\"effect\":\"minecraft:speed\",\"seconds\":2.5}");
        assertEquals(new EventAction.ApplyEffect(key("minecraft:speed"), 2.5f, 0, Target.SELF), effect);
        assertEquals(50, effect.ticks());
        assertEquals(new EventAction.RunFunction(key("demo:arena/reset")), one("{\"type\":\"run_function\",\"function\":\"demo:arena/reset\"}"));
        assertEquals(new EventAction.RunScript(key("demo:rules/rules/hello/command_used")),
                one("{\"type\":\"run_script\",\"handler\":\"demo:rules/rules/hello/command_used\"}"));
        assertEquals(new EventAction.OpenDialog(key("demo:welcome"), Target.SELF), one("{\"type\":\"open_dialog\",\"dialog\":\"demo:welcome\"}"));
        assertEquals(new EventAction.PlaySound(key("minecraft:block.note_block.pling"), 1, 1),
                one("{\"type\":\"play_sound\",\"sound\":\"minecraft:block.note_block.pling\"}"));
        assertEquals(new EventAction.PlaySound(key("demo:horn"), 0.5f, 2), one("{\"type\":\"play_sound\",\"sound\":\"demo:horn\",\"volume\":0.5,\"pitch\":2}"));
        assertEquals(new EventAction.Explode(3, false, false, false), one("{\"type\":\"explode\",\"power\":3}"));
        assertEquals(new EventAction.Explode(10, true, true, true),
                one("{\"type\":\"explode\",\"power\":10,\"fire\":true,\"breaks_blocks\":true,\"at\":\"other\"}"));
        assertEquals(new EventAction.SetBlockState("minecraft:stone", 0, 0, 0), one("{\"type\":\"set_block_state\",\"state\":\"minecraft:stone\"}"));
        assertEquals(new EventAction.SetBlockState("minecraft:oak_stairs[facing=east]", 1, -1, 2),
                one("{\"type\":\"set_block_state\",\"state\":\"minecraft:oak_stairs[facing=east]\",\"offset\":[1,-1,2]}"));
    }

    @Test
    void aParticleIsAnIdOrTheGamesOptions() {
        EventAction.SpawnParticle plain = (EventAction.SpawnParticle) one("{\"type\":\"spawn_particle\",\"particle\":\"minecraft:flame\"}");
        assertEquals(key("minecraft:flame"), plain.particle());
        assertNull(plain.options());
        assertEquals(1, plain.count());
        assertEquals(0f, plain.spread());
        assertEquals(0f, plain.speed());
        assertNull(plain.motion());
        assertEquals(false, plain.force());
        EventAction.SpawnParticle dust = (EventAction.SpawnParticle) one("{\"type\":\"spawn_particle\",\"particle\":{\"type\":\"minecraft:dust\","
                + "\"color\":[1,0.5,0],\"scale\":1.5},\"count\":8,\"spread\":0.5,\"speed\":0.1,\"motion\":[0,0.2,0],\"force\":true}");
        assertEquals(key("minecraft:dust"), dust.particle());
        assertEquals(1.5, dust.options().get("scale").getAsDouble());
        assertEquals(8, dust.count());
        assertEquals(new Vector(0, 0.2, 0), dust.motion());
        assertTrue(dust.force());
    }

    @Test
    void everyActionSaysItsType() {
        List<String> types = ActionBench.actions("[{\"type\":\"apply_effect\",\"effect\":\"speed\",\"seconds\":1},{\"type\":\"damage\",\"amount\":1},"
                + "{\"type\":\"explode\",\"power\":1},{\"type\":\"give_item\",\"item\":\"stone\"},{\"type\":\"heal\",\"amount\":1},"
                + "{\"type\":\"launch\",\"strength\":1},{\"type\":\"open_dialog\",\"dialog\":\"demo:d\"},{\"type\":\"play_sound\",\"sound\":\"demo:s\"},"
                + "{\"type\":\"run_function\",\"function\":\"demo:f\"},{\"type\":\"run_script\",\"handler\":\"demo:h\"},"
                + "{\"type\":\"set_block_state\",\"state\":\"stone\"},{\"type\":\"spawn_particle\",\"particle\":\"flame\"}]")
                .stream().map(EventAction::type).toList();
        assertEquals(ActionReader.TYPES, types, "the twelve of ADR 0144 D5, sorted");
    }

    @Test
    void anActionOutsideItsLimitsRefusesTheWholeEvent() {
        assertEquals("action 1: amount is missing", refused("{\"type\":\"heal\"}"));
        assertEquals("action 1: amount is -1; it must be 0 or more", refused("{\"type\":\"damage\",\"amount\":-1}"));
        assertEquals("action 1: strength is 11; it must be 0 to 10", refused("{\"type\":\"launch\",\"strength\":11}"));
        assertEquals("action 1: up is -10.5; it must be -10 to 10", refused("{\"type\":\"launch\",\"strength\":1,\"up\":-10.5}"));
        assertEquals("action 1: direction: 'down' is not look, horizontal or up", refused("{\"type\":\"launch\",\"strength\":1,\"direction\":\"down\"}"));
        assertEquals("action 1: target: 'them' is not self or other", refused("{\"type\":\"heal\",\"amount\":1,\"target\":\"them\"}"));
        assertEquals("action 1: amplifier is 256; it must be 0 to 255",
                refused("{\"type\":\"apply_effect\",\"effect\":\"speed\",\"seconds\":1,\"amplifier\":256}"));
        assertEquals("action 1: count is 0; it must be 1 or more", refused("{\"type\":\"give_item\",\"item\":\"stone\",\"count\":0}"));
        assertEquals("action 1: count must be a whole number", refused("{\"type\":\"give_item\",\"item\":\"stone\",\"count\":1.5}"));
        assertEquals("action 1: item: 'Not An Id' is not an id", refused("{\"type\":\"give_item\",\"item\":\"Not An Id\"}"));
        assertEquals("action 1: power is 10.5; it must be 0 to 10", refused("{\"type\":\"explode\",\"power\":10.5}"));
        assertEquals("action 1: unknown field 'radius'", refused("{\"type\":\"explode\",\"power\":1,\"radius\":3}"));
        assertEquals("action 1: at: 'block' is not self or other", refused("{\"type\":\"explode\",\"power\":1,\"at\":\"block\"}"));
        assertEquals("action 1: unknown field 'title'", refused("{\"type\":\"open_dialog\",\"dialog\":\"demo:d\",\"title\":\"x\"}"));
        assertEquals("action 1: count is 1001; it must be 1 to 1000", refused("{\"type\":\"spawn_particle\",\"particle\":\"flame\",\"count\":1001}"));
        assertEquals("action 1: motion must be three numbers", refused("{\"type\":\"spawn_particle\",\"particle\":\"flame\",\"motion\":[0,1]}"));
        assertEquals("action 1: particle: an options object names its particle type in 'type'",
                refused("{\"type\":\"spawn_particle\",\"particle\":{\"color\":[1,1,1]}}"));
        assertEquals("action 1: offset must be three whole numbers", refused("{\"type\":\"set_block_state\",\"state\":\"stone\",\"offset\":[0,0.5,0]}"));
        assertEquals("action 1: fire must be true or false", refused("{\"type\":\"explode\",\"power\":1,\"fire\":\"yes\"}"));
        assertEquals("action 1: it has no type", refused("{\"amount\":1}"));
    }

    @Test
    void anActionOnlyTheFabricModRunsIsNamed() {
        assertEquals("action 2: \"run event\" is not an action a Paper server runs (it needs MSM's Fabric mod)",
                read("[{\"type\":\"heal\",\"amount\":1},{\"type\":\"run_event\",\"event\":\"demo:other\"}]").error().orElseThrow());
    }

    @Test
    void theSharedIndexSamplesEventReads() throws IOException {
        PaperIndex index = IndexReader.read(IndexReaderTest.fixture()).index().orElseThrow();
        ActionReader.Result result = ActionReader.read(index.eventCommands().getFirst().actions());
        assertEquals(Optional.empty(), result.error());
        assertEquals(List.of(new EventAction.RunScript(key("msm_sample_paper:rules/rules/hello/command_used"))), result.actions());
    }
}
