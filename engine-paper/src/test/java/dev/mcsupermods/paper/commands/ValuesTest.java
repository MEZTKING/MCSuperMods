package dev.mcsupermods.paper.commands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.mojang.brigadier.StringReader;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Macro values, the function line, plain tokens and the plain types' checks: the parts that need no server. */
class ValuesTest {
    @Test
    void macroValuesKeepTheTagTypesOfTheFabricRuntime() {
        Map<String, MacroValue> macros = new LinkedHashMap<>();
        macros.put("count", MacroValue.of(5));
        macros.put("speed", MacroValue.of(1.5));
        macros.put("angle", MacroValue.of(90.0f));
        macros.put("loud", MacroValue.of(true));
        macros.put("quiet", MacroValue.of(false));
        macros.put("note", MacroValue.of("say \"hi\" \\ there"));
        assertEquals("{count:5,speed:1.5d,angle:90.0f,loud:1b,quiet:0b,note:\"say \\\"hi\\\" \\\\ there\"}", MacroValue.compound(macros));
        assertEquals("{}", MacroValue.compound(Map.of()));
    }

    @Test
    void theFunctionLineRebuildsTheSource() {
        UUID ann = UUID.fromString("00000000-0000-0000-0000-00000000000a");
        FunctionLine.Source asAnn = new FunctionLine.Source("minecraft:overworld", 1.5, 64.0, -3.25, 90.0f, -12.5f, ann);
        assertEquals("execute in minecraft:overworld positioned 1.5 64 -3.25 rotated 90 -12.5 as 00000000-0000-0000-0000-00000000000a "
                + "run function ns:greet {count:5}", FunctionLine.of(asAnn, "ns:greet", Map.of("count", MacroValue.of(5))));
        FunctionLine.Source console = new FunctionLine.Source("minecraft:the_nether", 0.0, -0.0, 1.0E20, 0f, 0f, null);
        assertEquals("execute in minecraft:the_nether positioned 0 0 100000000000000000000 rotated 0 0 run function ns:f",
                FunctionLine.of(console, "ns:f", Map.of()));
    }

    private static String token(String input) throws CommandSyntaxException {
        StringReader reader = new StringReader(input);
        String out = PlainToken.readToken(reader);
        assertTrue(!reader.canRead() || reader.peek() == ' ', "stops at a space or the end: " + reader.getRemaining());
        return out;
    }

    @Test
    void aPlainTokenStopsAtASpaceOutsideBracketsBracesAndQuotes() throws CommandSyntaxException {
        assertEquals("@e[tag=a,name=\"b c\"]", token("@e[tag=a,name=\"b c\"] rest"));
        assertEquals("{a:{b:[1,2]},c:'x y'}", token("{a:{b:[1,2]},c:'x y'} rest"));
        assertEquals("#minecraft:is_forest", token("#minecraft:is_forest"));
        assertEquals("{a:\"q\\\"uote\"}", token("{a:\"q\\\"uote\"}"));
        assertThrows(CommandSyntaxException.class, () -> token("{a:1"));
        assertThrows(CommandSyntaxException.class, () -> token("\"open"));
        PlainToken word = new PlainToken(PlainToken.Shape.UNQUOTED, false, null);
        assertEquals("ns.arena.points", word.parse(new StringReader("ns.arena.points next")));
        assertThrows(CommandSyntaxException.class, () -> word.parse(new StringReader(" next")));
    }

    @Test
    void thePlainTypesChecksInWords() throws CommandSyntaxException {
        assertEquals("hotbar.3", PlainValues.slot("hotbar.3"));
        assertEquals("weapon", PlainValues.slot("weapon"));
        assertEquals("Unknown slot 'hotbar.*'", assertThrows(CommandSyntaxException.class, () -> PlainValues.slot("hotbar.*")).getMessage());
        assertEquals("{a:1}", PlainValues.compound("{a:1}"));
        assertTrue(assertThrows(CommandSyntaxException.class, () -> PlainValues.compound("[1]")).getMessage().startsWith("Expected a compound"));
        assertEquals("#minecraft:is_forest", PlainValues.idOrTag("#is_forest", "biome").printable());
        assertEquals("minecraft:plains", PlainValues.idOrTag("plains", "biome").printable());
        assertEquals("'Bad Id' is not a biome id or #tag",
                assertThrows(CommandSyntaxException.class, () -> PlainValues.idOrTag("Bad Id", "biome")).getMessage());
        assertEquals("ns:arena", PlainValues.id("ns:arena", "loot table").asString());
        assertEquals("Unknown team 'blue'",
                assertThrows(CommandSyntaxException.class, () -> PlainValues.known("blue", n -> n.equals("red"), "team")).getMessage());
    }

    @Test
    void scoreHoldersByNameSelectorOrStar() throws CommandSyntaxException {
        PlainValues.SelectorResolver two = selector -> List.of("Ann", "00000000-0000-0000-0000-00000000000b");
        PlainValues.SelectorResolver none = selector -> List.of();
        assertEquals(List.of("Ann"), PlainValues.scoreHolders("Ann", true, List::of, two));
        assertEquals(List.of("Ann", "00000000-0000-0000-0000-00000000000b"), PlainValues.scoreHolders("@e", false, List::of, two));
        assertEquals(List.of("x", "y"), PlainValues.scoreHolders("*", false, () -> List.of("x", "y"), two));
        assertTrue(assertThrows(CommandSyntaxException.class, () -> PlainValues.scoreHolders("@e", true, List::of, two)).getMessage()
                .startsWith("Only one score holder is allowed"));
        assertEquals("No entity was found",
                assertThrows(CommandSyntaxException.class, () -> PlainValues.scoreHolders("@p", true, List::of, none)).getMessage());
    }
}
