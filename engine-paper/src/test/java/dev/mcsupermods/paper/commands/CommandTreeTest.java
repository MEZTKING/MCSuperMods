package dev.mcsupermods.paper.commands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.ArgumentType;
import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.DoubleArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.paper.content.ArgumentKind;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/**
 * The command builder over plain Brigadier, one case per argument type family. The primitive and plain families use
 * {@link PaperArgumentTypes} itself (they need no server); the selector, place, game value and registry families are
 * Paper's own argument types, which need a running server (MockBukkit does not provide them, B780 P7), so here a word
 * stands in for them and the real types are checked by the server run (B783's report).
 */
class CommandTreeTest {
    record Ran(String literal, int present, List<String> typed) {}

    private final List<Ran> ran = new ArrayList<>();

    private static Argument arg(String name, ArgumentKind type, boolean optional) {
        return new Argument(name, type, Optional.empty(), Optional.empty(), optional);
    }

    private static Command command(String label, List<String> aliases, List<Argument> args) {
        return new Command(label, aliases, "ns", 0, args, new Runs.Function("ns:f"));
    }

    /** Paper's types where they need no server; a word for the families that do. */
    private static ArgumentType<?> types(Argument arg, boolean last) {
        return switch (arg.type().family()) {
            case PRIMITIVE, PLAIN -> arg.type() == ArgumentKind.LOOT_TABLE || arg.type() == ArgumentKind.ADVANCEMENT
                    || arg.type() == ArgumentKind.RECIPE ? StringArgumentType.word() : PaperArgumentTypes.INSTANCE.type(arg, last);
            case SELECTOR, PLACE, GAME_VALUE, REGISTRY -> StringArgumentType.word();
        };
    }

    private CommandDispatcher<Object> dispatcher(Command command, java.util.function.Predicate<Object> requires) {
        CommandDispatcher<Object> dispatcher = new CommandDispatcher<>();
        for (String literal : command.literals()) {
            dispatcher.register(CommandTree.build(literal, command, CommandTreeTest::types, requires, (CommandContext<Object> c, int present) -> {
                List<String> typed = new ArrayList<>();
                for (int i = 0; i < present; i++) {
                    typed.add(Typed.of(c, command.arguments().get(i).name()));
                }
                ran.add(new Ran(c.getNodes().getFirst().getNode().getName(), present, typed));
                return 1;
            }));
        }
        return dispatcher;
    }

    @Test
    void primitivesWithOptionalArgumentsAtTheEnd() throws CommandSyntaxException {
        Command cmd = new Command("greet", List.of("hi"), "ns", 0, List.of(
                new Argument("count", ArgumentKind.INTEGER, Optional.of(1.0), Optional.of(64.0), false),
                arg("loud", ArgumentKind.BOOLEAN, true), arg("note", ArgumentKind.TEXT, true)), new Runs.Function("ns:greet"));
        CommandDispatcher<Object> d = dispatcher(cmd, null);
        d.execute("greet 5", new Object());
        d.execute("hi 6 true", new Object());
        d.execute("greet 7 false a b c", new Object());
        assertEquals(List.of(new Ran("greet", 1, List.of("5")), new Ran("hi", 2, List.of("6", "true")),
                new Ran("greet", 3, List.of("7", "false", "a b c"))), ran);
        assertThrows(CommandSyntaxException.class, () -> d.execute("greet", new Object()), "count is required");
        assertThrows(CommandSyntaxException.class, () -> d.execute("greet 65", new Object()), "max 64");
        ArgumentType<?> number = PaperArgumentTypes.INSTANCE.type(new Argument("n", ArgumentKind.NUMBER, Optional.of(0.5), Optional.empty(),
                false), true);
        assertEquals(0.5, ((DoubleArgumentType) number).getMinimum());
        assertInstanceOf(BoolArgumentType.class, PaperArgumentTypes.INSTANCE.type(arg("b", ArgumentKind.BOOLEAN, false), true));
        assertInstanceOf(IntegerArgumentType.class, PaperArgumentTypes.INSTANCE.type(arg("i", ArgumentKind.INTEGER, false), true));
    }

    @Test
    void aCommandWithNoArgumentsRunsOnItsLiteral() throws CommandSyntaxException {
        dispatcher(command("ping", List.of(), List.of()), null).execute("ping", new Object());
        assertEquals(List.of(new Ran("ping", 0, List.of())), ran);
    }

    @Test
    void plainTypesTakeTheirTokenAndTheClientGetsAPlainString() throws CommandSyntaxException {
        Command cmd = command("plain", List.of(), List.of(arg("objective", ArgumentKind.OBJECTIVE, false),
                arg("holder", ArgumentKind.SCORE_HOLDER, false), arg("biome", ArgumentKind.BIOME_OR_TAG, false),
                arg("slot", ArgumentKind.SLOT, false), arg("tag", ArgumentKind.NBT, false)));
        dispatcher(cmd, null).execute("plain ns.arena.points @e[tag=a,limit=1] #minecraft:is_forest hotbar.3 {a:1,b:\"x y\"}",
                new Object());
        assertEquals(List.of(new Ran("plain", 5,
                List.of("ns.arena.points", "@e[tag=a,limit=1]", "#minecraft:is_forest", "hotbar.3", "{a:1,b:\"x y\"}"))), ran);
        PlainToken middle = (PlainToken) PaperArgumentTypes.INSTANCE.type(arg("o", ArgumentKind.OBJECTIVE, false), false);
        PlainToken last = (PlainToken) PaperArgumentTypes.INSTANCE.type(arg("o", ArgumentKind.STRUCTURE_OR_TAG, false), true);
        assertEquals(PlainToken.Shape.UNQUOTED, middle.shape());
        assertEquals(PlainToken.Shape.TOKEN, last.shape());
        assertEquals(StringArgumentType.StringType.SINGLE_WORD, ((StringArgumentType) middle.getNativeType()).getType());
        assertEquals(StringArgumentType.StringType.GREEDY_PHRASE, ((StringArgumentType) last.getNativeType()).getType());
    }

    @Test
    void selectorPlaceGameValueAndRegistryFamiliesBuildTheirNodesInOrder() throws CommandSyntaxException {
        Command cmd = command("mixed", List.of(), List.of(arg("who", ArgumentKind.PLAYER, false), arg("at", ArgumentKind.BLOCK_POSITION, false),
                arg("item", ArgumentKind.ITEM, false), arg("effect", ArgumentKind.EFFECT, true)));
        CommandDispatcher<Object> d = dispatcher(cmd, null);
        d.execute("mixed Ann here apple", new Object());
        d.execute("mixed Ann here apple speed", new Object());
        assertEquals(List.of(new Ran("mixed", 3, List.of("Ann", "here", "apple")), new Ran("mixed", 4, List.of("Ann", "here", "apple", "speed"))),
                ran);
        assertThrows(CommandSyntaxException.class, () -> d.execute("mixed Ann here", new Object()));
    }

    @Test
    void requiresHidesTheCommandFromASourceThatFailsIt() {
        Object allowed = new Object();
        CommandDispatcher<Object> d = dispatcher(command("op_only", List.of(), List.of()), source -> source == allowed);
        assertThrows(CommandSyntaxException.class, () -> d.execute("op_only", new Object()));
        assertTrue(ran.isEmpty());
    }
}
