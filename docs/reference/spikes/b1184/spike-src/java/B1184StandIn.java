package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.SectionPos;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.SculkSensorBlockEntity;
import net.minecraft.world.level.gameevent.BlockPositionSource;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gameevent.GameEventListener;
import net.minecraft.world.level.gameevent.GameEventListenerRegistry;
import net.minecraft.world.level.gameevent.PositionSource;
import net.minecraft.world.phys.Vec3;

/**
 * R56: the stand-in's arrival. Plays {@code comparator_reads} and {@code piston_movers} of {@code fixtures/redstone-parity}
 * through {@code RedstoneParityTest}'s own driver (unchanged but for package access to its fields in this scratch copy),
 * four times each (four places along x, as the driver lays its cases out), and records, by the case's tick: every game
 * event in the case's box (name, position from the case's origin, source), where the stand-in Pat is, and every sculk
 * sensor's state and last frequency.
 */
public class B1184StandIn {
    static final String[] CASES = {"comparator_reads", "piston_movers"};
    static final int COPIES = 4;

    static final class Rec {
        String name;
        BlockPos origin;
        long t0 = Long.MIN_VALUE;
        final JsonArray events = new JsonArray();
        final JsonArray pat = new JsonArray();
        final Map<String, JsonArray> sensors = new HashMap<>();
        final Map<String, String> lastSensor = new HashMap<>();
        String lastPat = "";
        final List<long[]> patAbs = new ArrayList<>();
        final List<String> patAbsText = new ArrayList<>();
        final List<Object[]> eventsAbs = new ArrayList<>();
        final List<Object[]> sensorsAbs = new ArrayList<>();
    }

    static final class Listener implements GameEventListener {
        final PositionSource source;
        final Rec rec;
        final RedstoneParityTest.Driver d;
        final Set<String> seen;

        Listener(BlockPos at, Rec rec, RedstoneParityTest.Driver d, Set<String> seen) {
            this.source = new BlockPositionSource(at);
            this.rec = rec;
            this.d = d;
            this.seen = seen;
        }

        @Override
        public PositionSource getListenerSource() {
            return source;
        }

        @Override
        public int getListenerRadius() {
            return 40;
        }

        @Override
        public boolean handleGameEvent(ServerLevel level, Holder<GameEvent> event, GameEvent.Context context, Vec3 pos) {
            if (pos.x < d.minX - 3 || pos.x > d.maxX + 4 || pos.z < d.minZ - 3 || pos.z > d.maxZ + 4 || pos.y < d.minY - 3
                    || pos.y > d.maxY + 45) {
                return false;
            }
            Entity src = context.sourceEntity();
            String key = level.getGameTime() + "|" + B1184Probe.id(event) + "|" + pos + "|" + (src == null ? -1 : src.getId());
            if (!seen.add(key)) return false;
            String source = src == null ? "-" : src instanceof ServerPlayer sp ? sp.getScoreboardName()
                    : B1184Probe.id(src.getType().builtInRegistryHolder());
            rec.eventsAbs.add(new Object[] {d.serverTick, B1184Probe.id(event), pos.subtract(Vec3.atLowerCornerOf(rec.origin)),
                    source, context.affectedState() == null ? null : B1184Probe.stateText(context.affectedState())});
            return false;
        }
    }

    @GameTest(maxTicks = 400_000)
    public void standIn(GameTestHelper helper) {
        RedstoneParityTest.Driver d = RedstoneParityTest.Driver.get(helper.getLevel().getServer());
        List<JsonObject> cases = RedstoneParityTest.readCases(helper, "cases.json");
        List<Rec> recs = new ArrayList<>();
        int[] pending = {0};
        for (int k = 0; k < COPIES; k++) {
            for (String name : CASES) {
                JsonObject c = null;
                for (JsonObject one : cases) {
                    if (one.get("name").getAsString().equals(name)) c = one;
                }
                pending[0]++;
                d.submit(new RedstoneParityTest.Job(c, null, trace -> pending[0]--));
            }
        }
        Object[] state = {null, null, null, null};
        Set<String> seen = new HashSet<>();
        List<GameEventListenerRegistry> regs = new ArrayList<>();
        List<Listener> ls = new ArrayList<>();
        ServerTickEvents.END_SERVER_TICK.register(s -> {
            if (s != d.server) return;
            RedstoneParityTest.Job cur = d.cur;
            Rec rec = (Rec) state[1];
            if (cur != state[0]) {
                for (int i = 0; i < ls.size(); i++) regs.get(i).unregister(ls.get(i));
                ls.clear();
                regs.clear();
                if (rec != null) recs.add(rec);
                state[0] = cur;
                rec = null;
                if (cur != null) {
                    rec = new Rec();
                    rec.name = cur.name();
                }
                state[1] = rec;
                state[2] = Boolean.FALSE;
            }
            if (rec == null) return;
            rec.origin = d.origin;
            if (d.recording) rec.t0 = d.t0;
            if (state[2] == Boolean.FALSE) {
                // Registered as soon as the case is prepared (its box known), so the build's own events are heard too.
                state[2] = Boolean.TRUE;
                for (int sx = (d.minX - 16) >> 4; sx <= (d.maxX + 16) >> 4; sx++) {
                    for (int sz = (d.minZ - 16) >> 4; sz <= (d.maxZ + 16) >> 4; sz++) {
                        for (int sy = (d.minY - 16) >> 4; sy <= (d.maxY + 56) >> 4; sy++) {
                            BlockPos centre = new BlockPos(SectionPos.sectionToBlockCoord(sx) + 8,
                                    SectionPos.sectionToBlockCoord(sy) + 8, SectionPos.sectionToBlockCoord(sz) + 8);
                            GameEventListenerRegistry r = d.level.getChunkAt(centre).getListenerRegistry(sy);
                            Listener l = new Listener(centre, rec, d, seen);
                            r.register(l);
                            regs.add(r);
                            ls.add(l);
                        }
                    }
                }
            }
            ServerPlayer pat = d.pat == null ? null : d.pat.player();
            if (pat != null) {
                Vec3 p = pat.position().subtract(Vec3.atLowerCornerOf(d.origin));
                String text = B1184Probe.vec(p) + " look " + Math.round(pat.getYRot()) + " " + Math.round(pat.getXRot());
                if (!text.equals(rec.lastPat)) {
                    rec.lastPat = text;
                    rec.patAbs.add(new long[] {d.serverTick});
                    rec.patAbsText.add(text);
                }
            }
            if (d.recording) {
                for (int x = d.minX; x <= d.maxX; x++) {
                    for (int y = d.minY; y <= d.maxY; y++) {
                        for (int z = d.minZ; z <= d.maxZ; z++) {
                            BlockPos bp = new BlockPos(x, y, z);
                            BlockEntity be = d.level.getBlockEntity(bp);
                            if (!(be instanceof SculkSensorBlockEntity sensor)) continue;
                            String key = (x - d.origin.getX()) + "," + (y - d.origin.getY()) + "," + (z - d.origin.getZ());
                            String now = B1184Probe.stateText(d.level.getBlockState(bp)) + " freq="
                                    + sensor.getLastVibrationFrequency();
                            if (!now.equals(rec.lastSensor.get(key))) {
                                rec.lastSensor.put(key, now);
                                rec.sensorsAbs.add(new Object[] {d.serverTick, key, now});
                            }
                        }
                    }
                }
            }
        });
        long started = System.nanoTime();
        B1184Probe.untilDone(helper, () -> {
            if (pending[0] != 0) return false;
            pending[0] = -1;
            if (state[1] != null) recs.add((Rec) state[1]);
            JsonObject root = new JsonObject();
            root.addProperty("target", B1184Probe.target());
            root.addProperty("about", "comparator_reads and piston_movers played by RedstoneParityTest's driver, " + COPIES
                    + " times each at successive places; ticks from each case's tick 0 (the build is at -settle, -20; events are recorded from the case's preparation, so the build's own events are included);"
                    + " positions from the case's origin.");
            root.addProperty("seconds", Math.round((System.nanoTime() - started) / 1e9));
            JsonArray runs = new JsonArray();
            for (Rec r : recs) {
                JsonObject o = new JsonObject();
                o.addProperty("case", r.name);
                o.addProperty("origin", r.origin.toShortString());
                JsonArray ev = new JsonArray();
                for (Object[] e : r.eventsAbs) {
                    JsonArray a = new JsonArray();
                    a.add((long) e[0] - r.t0);
                    a.add((String) e[1]);
                    a.add(B1184Probe.vec((Vec3) e[2]));
                    a.add((String) e[3]);
                    a.add(e[4] == null ? "-" : (String) e[4]);
                    ev.add(a);
                }
                o.add("events", ev);
                JsonArray pat = new JsonArray();
                for (int i = 0; i < r.patAbs.size(); i++) {
                    JsonArray a = new JsonArray();
                    a.add(r.patAbs.get(i)[0] - r.t0);
                    a.add(r.patAbsText.get(i));
                    pat.add(a);
                }
                o.add("pat", pat);
                JsonArray sensors = new JsonArray();
                for (Object[] e : r.sensorsAbs) {
                    JsonArray a = new JsonArray();
                    a.add((long) e[0] - r.t0);
                    a.add((String) e[1]);
                    a.add((String) e[2]);
                    sensors.add(a);
                }
                o.add("sensors", sensors);
                runs.add(o);
            }
            root.add("runs", runs);
            B1184Probe.write("stand-in.json", root);
            return true;
        });
    }

    static JsonElement unused(Path p) throws java.io.IOException {
        return JsonParser.parseString(Files.readString(p, StandardCharsets.UTF_8));
    }
}
