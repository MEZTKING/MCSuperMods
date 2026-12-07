package dev.mcsupermods.runtime.loader;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.runtime.components.BlockComponents;
import java.util.List;
import java.util.Optional;
import net.minecraft.resources.Identifier;
import org.junit.jupiter.api.Test;

/**
 * The client batch's format (ADR 0142, B1001): a screen's defaults, a machine's slot counts and the fields the runtime
 * decodes but does not apply yet ({@link NotYetApplied}), which {@code MsmRegistrar} logs as one debug line.
 */
class ClientBatchFormatTest {
    private static final String SLOT = "{\"role\": \"storage\", \"index\": 0, \"x\": 8, \"y\": 18}";

    private static ScreenDefinition screen(String json) {
        ParseResult<ScreenDefinition> result = ScreenDefinition.parse(JsonParser.parseString(json));
        assertEquals(List.of(), result.errors(), "errors");
        assertEquals(List.of(), result.warnings(), "warnings");
        return result.definition().orElseThrow();
    }

    private static List<String> screenErrors(String json) {
        return ScreenDefinition.parse(JsonParser.parseString(json)).errors();
    }

    @Test
    void aMinimalScreenTakesVanillasChestLayout() {
        ScreenDefinition def = screen("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"slots\": [" + SLOT + "]}");
        assertEquals(new ScreenDefinition.Size(176, 166), def.size());
        assertEquals(new ScreenDefinition.Title(8, 6, 0x404040), def.title());
        assertTrue(def.playerInventory().shown());
        assertEquals(new ScreenDefinition.Place(8, 84), def.playerInventory().at(def.size()));
        assertEquals(List.of(), def.bars());
        assertEquals(List.of(), def.labels());
        assertEquals(Identifier.fromNamespaceAndPath("mymod", "gui/crate"), def.background());
    }

    @Test
    void theInventoryFollowsTheHeightAndCanBeHidden() {
        ScreenDefinition tall = screen("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"size\": {\"width\": 176, \"height\": 222},"
                + " \"slots\": [" + SLOT + "]}");
        assertEquals(new ScreenDefinition.Place(8, 140), tall.playerInventory().at(tall.size()));
        ScreenDefinition hidden = screen("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"player_inventory\": false,"
                + " \"slots\": [" + SLOT + "]}");
        assertEquals(false, hidden.playerInventory().shown());
        assertTrue(String.join("\n", screenErrors("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"player_inventory\": true,"
                + " \"slots\": [" + SLOT + "]}")).contains("player_inventory"));
    }

    @Test
    void barsFillByTheirSourcesDirectionUnlessWritten() {
        ScreenDefinition def = screen("{\"format\": 1, \"background\": \"mymod:gui/grinder\", \"slots\": [" + SLOT + "], \"bars\": ["
                + "{\"source\": \"progress\", \"x\": 79, \"y\": 34, \"picture\": \"mymod:gui/arrow\"},"
                + "{\"source\": \"fuel\", \"x\": 56, \"y\": 36, \"picture\": \"mymod:gui/flame\"},"
                + "{\"source\": \"fuel\", \"x\": 56, \"y\": 36, \"picture\": \"mymod:gui/flame\", \"direction\": \"down\"}]}");
        assertEquals(List.of(ScreenDefinition.BarDirection.RIGHT, ScreenDefinition.BarDirection.UP, ScreenDefinition.BarDirection.DOWN),
                def.bars().stream().map(ScreenDefinition.Bar::direction).toList());
    }

    @Test
    void aScreenIsClosedAndNeedsASlot() {
        assertTrue(String.join("\n", screenErrors("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"slots\": []}")).contains("slots"));
        assertTrue(String.join("\n", screenErrors("{\"format\": 1, \"background\": \"mymod:gui/crate\", \"buttons\": [],"
                + " \"slots\": [" + SLOT + "]}")).contains("buttons"));
    }

    @Test
    void aMachineWithoutSlotsHasAFurnacesOneInputAndOneOutput() {
        ParseResult<BlockDefinition> result = DefinitionParser.parseBlock(JsonParser.parseString(
                "{\"format\": 1, \"type\": \"directional\", \"components\": {\"msm:machine\": {}}}"));
        assertEquals(List.of(), result.errors());
        BlockComponents.Machine machine = result.definition().orElseThrow().components().machine().orElseThrow();
        assertEquals(BlockComponents.MachineSlots.FURNACE, machine.slots());
        assertEquals(Optional.empty(), machine.screen());
    }

    @Test
    void newFieldsAreNamedForTheDebugLine() {
        JsonObject block = JsonParser.parseString("{\"type\": \"block\", \"components\": {\"msm:display\": {},"
                + " \"msm:machine\": {\"screen\": \"mymod:grinder\", \"slots\": {\"inputs\": 2, \"outputs\": 2}}}}").getAsJsonObject();
        assertEquals(List.of("components.msm:display"), NotYetApplied.fields("block", block)); // screens and slots: applied (B1003)
        JsonObject portal = JsonParser.parseString("{\"type\": \"portal\", \"travel\": {\"overlay\": {\"wobble\": false}}}").getAsJsonObject();
        assertEquals(List.of(), NotYetApplied.fields("block", portal)); // B1007 applies the overlay object
        JsonObject vanillaOverlay = JsonParser.parseString("{\"type\": \"portal\", \"travel\": {\"overlay\": true}}").getAsJsonObject();
        assertEquals(List.of(), NotYetApplied.fields("block", vanillaOverlay));
        JsonObject fluid = JsonParser.parseString("{\"format\": 1, \"fog\": {\"colour\": 1}}").getAsJsonObject();
        assertEquals(List.of(), NotYetApplied.fields("fluid", fluid)); // B1007 applies the fog
        JsonObject emitters = JsonParser.parseString("{\"components\": {\"msm:particles\": {}, \"msm:held_particles\": {},"
                + " \"msm:throwable\": {\"trail\": {}}}}").getAsJsonObject();
        assertEquals(List.of(), NotYetApplied.fields("entity", emitters)); // B1007 applies the emitters
        assertEquals(List.of(), NotYetApplied.fields("item", emitters));
        assertEquals(List.of(), NotYetApplied.fields("effect", fluid));
    }
}
