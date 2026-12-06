package dev.mcsupermods.paper.games;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.google.gson.JsonParser;
import dev.mcsupermods.paper.games.GameFile.Offer;
import dev.mcsupermods.paper.games.GameFile.Stack;
import java.io.IOException;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** The chest menus' layout, the words of a cost and a ban, and items as command arguments (B784). */
class MenusAndWordsTest {
    @Test
    void aMenuFitsOneChestUpTo54AndPagesBeyond() {
        assertEquals(new ChestMenus.Layout(9, 0, 1, false, false), ChestMenus.layout(1, 0));
        assertEquals(new ChestMenus.Layout(9, 0, 0, false, false), ChestMenus.layout(0, 0));
        assertEquals(new ChestMenus.Layout(18, 0, 10, false, false), ChestMenus.layout(10, 0));
        assertEquals(new ChestMenus.Layout(54, 0, 54, false, false), ChestMenus.layout(54, 0));
        assertEquals(new ChestMenus.Layout(54, 0, 45, false, true), ChestMenus.layout(100, 0));
        assertEquals(new ChestMenus.Layout(54, 45, 90, true, true), ChestMenus.layout(100, 1));
        assertEquals(new ChestMenus.Layout(54, 90, 100, true, false), ChestMenus.layout(100, 2));
        assertEquals(new ChestMenus.Layout(54, 90, 100, true, false), ChestMenus.layout(100, 9), "past the end: the last page");
    }

    @Test
    void costsInWords() throws IOException {
        Offer offer = GameFileTest.arena().shops().getFirst().offers().getFirst();
        assertEquals("2 Gold Ingot and 1 Iron Ingot", ChestMenus.costWords(offer));
        Stack iron = new Stack("minecraft:iron_ingot", 4, Optional.empty());
        assertEquals("4 Iron Ingot", ChestMenus.costWords(new Offer(1, iron, Optional.empty(), iron)));
    }

    @Test
    void itemsAsCommandArguments() {
        assertEquals("minecraft:stone", Snbt.itemArgument(new Stack("minecraft:stone", 1, Optional.empty())));
        assertEquals("minecraft:stone", Snbt.itemArgument(new Stack("minecraft:stone", 1, Optional.of(JsonParser.parseString("{}")))));
        assertEquals("minecraft:diamond_sword[minecraft:enchantments={\"minecraft:sharpness\":2},minecraft:custom_name={text:\"Big \\\"one\\\"\",bold:true}]",
                Snbt.itemArgument(new Stack("minecraft:diamond_sword", 1, Optional.of(JsonParser.parseString(
                        "{\"minecraft:enchantments\":{\"minecraft:sharpness\":2},\"minecraft:custom_name\":{\"text\":\"Big \\\"one\\\"\",\"bold\":true}}")))));
        assertEquals("[1,2.5,\"a\"]", Snbt.of(JsonParser.parseString("[1,2.5,\"a\"]")));
        assertEquals("Iron Ingot", Snbt.words("minecraft:iron_ingot"));
        assertEquals("Thing", Snbt.words("demo:folder/thing"));
    }

    @Test
    void banTimesInTheGamesWords() {
        assertEquals("a second", RealTimeBan.words(1));
        assertEquals("5 seconds", RealTimeBan.words(5));
        assertEquals("a minute", RealTimeBan.words(60));
        assertEquals("2 minutes", RealTimeBan.words(61));
        assertEquals("60 minutes", RealTimeBan.words(3600));
        assertEquals("You are out of Lifesteal for 5 seconds. Come back after that.", RealTimeBan.reason("Lifesteal", 5));
    }
}
