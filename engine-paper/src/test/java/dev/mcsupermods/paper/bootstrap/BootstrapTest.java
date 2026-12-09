package dev.mcsupermods.paper.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.mcsupermods.paper.content.PaperIndex;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import net.kyori.adventure.text.logger.slf4j.ComponentLogger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** The refusal lines and the load report (brief B783, ADR 0134 F5). */
class BootstrapTest {
    @AfterEach
    void tearDown() {
        LoadState.clear();
    }

    @Test
    void refusesFoliaAnotherServerAndAnOlderBuildInOnePlainLine() {
        assertEquals(Optional.of("[msm_paper] msm_arena: this server runs Folia, which MCSuperMods' Paper plugins do not support, so "
                + "this plugin does nothing. Run it on Paper or a server built on Paper that is not Folia."),
                ServerCheck.refusal("msm_arena", "papermc:folia", "Folia", true, OptionalInt.of(300), 273));
        assertEquals(Optional.of("[msm_paper] msm_arena: this server (Other) is not Paper or built on Paper, so this plugin does nothing. "
                + "Run it on Paper."), ServerCheck.refusal("msm_arena", "other:server", "Other", false, OptionalInt.of(300), 273));
        assertEquals(Optional.of("[msm_paper] msm_arena: this server is Paper build 259, older than build 273 this plugin was made for, "
                + "so it does nothing. Update Paper to build 273 or newer."),
                ServerCheck.refusal("msm_arena", "papermc:paper", "Paper", true, OptionalInt.of(259), 273));
        for (String line : List.of(ServerCheck.refusal("m", "papermc:folia", "Folia", true, OptionalInt.empty(), 1).orElseThrow())) {
            assertTrue(!line.contains("\n"), "one line");
        }
    }

    @Test
    void runsOnPaperItsForksAndABuildThatDoesNotSayItsNumber() {
        assertEquals(Optional.empty(), ServerCheck.refusal("m", "papermc:paper", "Paper", true, OptionalInt.of(273), 273));
        assertEquals(Optional.empty(), ServerCheck.refusal("m", "purpurmc:purpur", "Purpur", true, OptionalInt.of(3000), 273));
        assertEquals(Optional.empty(), ServerCheck.refusal("m", "papermc:paper", "Paper", true, OptionalInt.empty(), 273));
    }

    @Test
    void theLoadReportCountsCommandsAndSignals() {
        MsmLog log = new MsmLog(ComponentLogger.logger("test"), "msm_arena");
        PaperIndex index = new PaperIndex(1, "msm_arena", "msm_pack", 273, List.of("msm_arena"), List.of(), List.of());
        LoadState state = LoadState.running(log, index);
        assertEquals("[msm_paper] msm_arena: pack off, 0 commands, 0 signals", state.report());
        state.packOn(true);
        state.registered(1, 1);
        assertEquals("[msm_paper] msm_arena: pack on, 1 command, 1 signal", state.report());
        state.registered(3, 2);
        assertEquals("[msm_paper] msm_arena: pack on, 3 commands, 2 signals", state.report());
        assertEquals(Optional.of(state), LoadState.current());
        LoadState refused = LoadState.refused(log, "why");
        assertEquals(Optional.of("why"), refused.refusal());
        assertTrue(refused.index().isEmpty());
    }

    @Test
    void theLoadReportCountsRuleScriptsOnlyForAPluginThatHasSome() {
        MsmLog log = new MsmLog(ComponentLogger.logger("test"), "msm_arena");
        PaperIndex index = new PaperIndex(2, "msm_arena", "msm_pack", 273, List.of("msm_arena"), List.of(), List.of(), List.of(),
                List.of("msm/msm_arena/script/rules/a.js", "msm/msm_arena/script/rules/b.js"));
        LoadState state = LoadState.running(log, index);
        state.packOn(true);
        state.registered(2, 1);
        // Before the script host has started, and when no script loaded: the count says so.
        assertEquals("[msm_paper] msm_arena: pack on, 2 commands, 1 signal, 0 rule scripts", state.report());
        state.ruleScripts(1);
        assertEquals("[msm_paper] msm_arena: pack on, 2 commands, 1 signal, 1 rule script", state.report());
        state.ruleScripts(2);
        assertEquals("[msm_paper] msm_arena: pack on, 2 commands, 1 signal, 2 rule scripts", state.report());
        assertEquals(2, state.ruleScripts());
    }

    @Test
    void wordsOfAnException() {
        assertEquals("boom", MsmLog.words(new IllegalStateException("boom")));
        assertEquals("IllegalStateException", MsmLog.words(new IllegalStateException()));
    }
}
