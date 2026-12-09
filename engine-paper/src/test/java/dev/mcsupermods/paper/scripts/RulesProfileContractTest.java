package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The Paper script host against the Rules profile (ADR 0144 D3): {@link ScriptApi#describe()}, the member tree the host
 * installs, has every event, global and member of {@code packages/plugins/rules/api/rules-script-profile.json} (the
 * part of the Script API the Rules compiler may write, pinned there by the rules package's own tests), and nothing
 * beyond it but the four members of {@link #EXTRAS}. Each installed member is also checked against
 * {@code packages/plugins/scripting/api/script-api-v1.json}: its type and what that extends, its kind, a method's
 * required and total parameter counts, and an event's type and whether it can be cancelled, so the host cannot say
 * something else than the API a script was checked against. Both files are read by their paths; neither is this
 * package's.
 */
class RulesProfileContractTest {
    private static final Path PROFILE = Path.of(System.getProperty("msm.rules.profile",
            "../packages/plugins/rules/api/rules-script-profile.json"));
    private static final Path API = Path.of(System.getProperty("msm.script.api",
            "../packages/plugins/scripting/api/script-api-v1.json"));

    /**
     * Members of the Script API the Rules compiler's scripts read that the profile file does not list (found by B1100,
     * reported for the profile's owner): a command's and an action's arguments ({@code commandArgs(e)} reads
     * {@code e.args} behind a cast, for the signal word and a command's values), and {@code cancel()} on the two click
     * events ({@code stop_normal_action} on {@code any_block_used} and {@code any_item_used}). The host has them so
     * those rules run; when the profile gains one, {@link #theExtrasAreInTheApiAndNotInTheProfile} says to drop it here.
     */
    static final Set<String> EXTRAS = Set.of("ActionEvent.args", "CommandEvent.args", "BlockInteractEvent.cancel",
            "ItemUseEvent.cancel");

    private static JsonObject profile;
    private static JsonObject api;
    private static ScriptApi.Description host;

    @BeforeAll
    static void read() throws IOException {
        try (Reader r = Files.newBufferedReader(PROFILE, StandardCharsets.UTF_8)) {
            profile = JsonParser.parseReader(r).getAsJsonObject();
        }
        try (Reader r = Files.newBufferedReader(API, StandardCharsets.UTF_8)) {
            api = JsonParser.parseReader(r).getAsJsonObject();
        }
        host = ScriptApi.describe();
    }

    private static Set<String> strings(JsonArray array) {
        Set<String> out = new TreeSet<>();
        array.forEach(e -> out.add(e.getAsString()));
        return out;
    }

    /** The profile's members as {@code Type.member}; the global's nested ones as {@code msm.events.on}. */
    private static Set<String> profileMembers() {
        Set<String> out = new TreeSet<>();
        JsonObject members = profile.getAsJsonObject("members");
        for (String type : members.keySet()) {
            strings(members.getAsJsonArray(type)).forEach(m -> out.add(type + "." + m));
        }
        return out;
    }

    /** The host's members in the same form: each type's own members, namespaces and what is in them. */
    private static Set<String> hostMembers() {
        Set<String> out = new TreeSet<>();
        host.types().forEach((name, type) -> flatten(name, type, out));
        host.globals().forEach((name, type) -> flatten(name, type, out));
        return out;
    }

    private static void flatten(String prefix, ScriptApi.TypeDescription type, Set<String> out) {
        type.members().forEach((name, m) -> {
            out.add(prefix + "." + name);
            if (m.namespace() != null) {
                flatten(prefix + "." + name, m.namespace(), out);
            }
        });
    }

    @Test
    void theProfileIsFormatOneOfApiVersionOne() {
        assertEquals(1, profile.get("format").getAsInt(), "rules-script-profile.json format");
        assertEquals(1, api.get("version").getAsInt(), "script API version");
        assertEquals(Set.of("events", "format", "globals", "members"), profile.keySet(), "the profile's keys");
    }

    @Test
    void everyProfileMemberIsInstalled() {
        Set<String> missing = new TreeSet<>(profileMembers());
        missing.removeAll(hostMembers());
        assertEquals(Set.of(), missing, "profile members the Paper host lacks");
    }

    @Test
    void nothingIsInstalledBeyondTheProfileAndTheExtras() {
        Set<String> expected = new TreeSet<>(profileMembers());
        expected.addAll(EXTRAS);
        assertEquals(expected, hostMembers(), "the host's members are the profile's and the four extras");
    }

    @Test
    void theExtrasAreInTheApiAndNotInTheProfile() {
        Set<String> listed = profileMembers();
        for (String extra : EXTRAS) {
            assertFalse(listed.contains(extra), extra + " is in the profile now: take it out of EXTRAS");
            String[] parts = extra.split("\\.");
            assertTrue(api.getAsJsonObject("types").getAsJsonObject(parts[0]).getAsJsonObject("members").has(parts[1]),
                    extra + " is a member of the Script API");
        }
    }

    @Test
    void theEventsAreTheProfilesTwentyThree() {
        Set<String> events = strings(profile.getAsJsonArray("events"));
        assertEquals(23, events.size());
        assertEquals(events, new TreeSet<>(host.events().keySet()), "event names");
        assertEquals(events, new TreeSet<>(ScriptEvents.EVENTS.keySet()));
    }

    @Test
    void theGlobalsAreTheProfiles() {
        assertEquals(strings(profile.getAsJsonArray("globals")), new TreeSet<>(host.globals().keySet()), "global names");
        assertEquals(Set.of("require"), host.functions().keySet(), "the one free function");
        JsonObject require = api.getAsJsonObject("functions").getAsJsonObject("require");
        assertEquals(apiForm(require), hostForm(host.functions().get("require")), "require");
    }

    @Test
    void everyInstalledTypeAndMemberIsAsTheApiSaysIt() {
        JsonObject types = api.getAsJsonObject("types");
        host.types().forEach((name, type) -> {
            JsonObject apiType = types.getAsJsonObject(name);
            assertNotNull(apiType, name + " is a type of the Script API");
            assertEquals(apiType.has("extends") ? apiType.get("extends").getAsString() : null, type.extendsType(), name + " extends");
            assertMembers(name, apiType.getAsJsonObject("members"), type);
        });
        host.globals().forEach((name, type) ->
                assertMembers(name, api.getAsJsonObject("globals").getAsJsonObject(name).getAsJsonObject("members"), type));
    }

    /** Each installed member of {@code type} is a member of the API's type, of the same kind and, for a method, counts. */
    private static void assertMembers(String name, JsonObject apiMembers, ScriptApi.TypeDescription type) {
        type.members().forEach((member, described) -> {
            JsonObject apiMember = apiMembers.getAsJsonObject(member);
            assertNotNull(apiMember, name + "." + member + " is a member of the Script API");
            if (described.namespace() != null) {
                assertEquals("namespace", apiMember.get("kind").getAsString(), name + "." + member);
                assertMembers(name + "." + member, apiMember.getAsJsonObject("members"), described.namespace());
            } else {
                assertEquals(apiForm(apiMember), hostForm(described), name + "." + member);
            }
        });
    }

    @Test
    void everyEventHasTheApisTypeAndCancelWhenItCanBeCancelled() {
        JsonObject events = api.getAsJsonObject("events");
        host.events().forEach((name, described) -> {
            JsonObject event = events.getAsJsonObject(name);
            assertNotNull(event, name + " is an event of the Script API");
            assertEquals(event.get("type").getAsString(), described.type(), name + " type");
            assertEquals(event.get("cancellable").getAsBoolean(), described.cancellable(), name + " cancellable");
            assertFalse(described.source().isBlank(), name + " names the Paper event behind it");
            assertNotNull(host.types().get(described.type()), name + ": type " + described.type() + " is described");
            Set<String> members = allMembers(described.type());
            assertTrue(members.contains("world"), name + ": " + described.type() + " extends GameEvent");
            assertEquals(described.cancellable(), members.contains("cancel"), name + ": cancel() exists exactly when the event can be cancelled");
        });
    }

    @Test
    void aPlayerHasEveryEntityMember() {
        assertTrue(allMembers("Player").containsAll(allMembers("Entity")));
        assertTrue(allMembers("Player").contains("give") && allMembers("Player").contains("asPlayer"));
    }

    private static Set<String> allMembers(String name) {
        Set<String> out = new TreeSet<>();
        ScriptApi.TypeDescription type = host.types().get(name);
        assertNotNull(type, "the host extends an unknown type " + name);
        if (type.extendsType() != null) {
            out.addAll(allMembers(type.extendsType()));
        }
        out.addAll(type.members().keySet());
        return out;
    }

    // ---- canonical forms: "property", or "method(required..total)" over all overloads ----------------------

    private static String apiForm(JsonObject member) {
        String kind = member.get("kind").getAsString();
        if (!kind.equals("method")) {
            return kind;
        }
        int min = Integer.MAX_VALUE;
        int max = 0;
        if (member.has("overloads")) {
            for (JsonElement o : member.getAsJsonArray("overloads")) {
                JsonArray params = o.getAsJsonObject().getAsJsonArray("params");
                min = Math.min(min, required(params));
                max = Math.max(max, params.size());
            }
        } else {
            JsonArray params = member.getAsJsonArray("params");
            min = required(params);
            max = params.size();
        }
        return "method(" + min + ".." + max + ")";
    }

    private static int required(JsonArray params) {
        int n = 0;
        for (JsonElement p : params) {
            JsonObject param = p.getAsJsonObject();
            if (!(param.has("optional") && param.get("optional").getAsBoolean())) {
                n++;
            }
        }
        return n;
    }

    private static String hostForm(ScriptApi.MemberDescription member) {
        return member.kind().equals("method") ? "method(" + member.minParams() + ".." + member.maxParams() + ")" : member.kind();
    }
}
