package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.Holder;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gameevent.vibrations.VibrationSystem;

/**
 * R51 to R55: what a sensor hears of a game event by its exact point. Events are sent through the level's public
 * {@code gameEvent} method at chosen points (each by its name, with Pat as the source where the case says), so the
 * distance, the choice between events, the line to the sensor, the comparator, the calibrated sensor's table and
 * resonance are measured against exact positions. Lanes 20 blocks apart (out of each other's range).
 */
public class B1184Sensors {
    static Holder<GameEvent> f(int frequency) {
        Holder<GameEvent> h = B1184Events.ofFrequency(frequency);
        if (h == null) throw new IllegalStateException("no vibration event of frequency " + frequency);
        return h;
    }

    static String name(Holder<GameEvent> h) {
        return B1184Probe.id(h) + " (frequency " + VibrationSystem.getGameEventFrequency(h) + ")";
    }

    // ---- R51 distance ----

    /** Offsets of the event from the sensor's centre, one lane each. */
    static List<double[]> distanceOffsets() {
        List<double[]> out = new ArrayList<>();
        for (int q = 1; q <= 18; q++) out.add(new double[] {q * 0.5, 0, 0});
        for (double dy : new double[] {2, 4, 6, 8, 8.5}) out.add(new double[] {0, dy, 0});
        for (double a : new double[] {2, 4, 5.5, 5.7}) out.add(new double[] {a, 0, a});
        out.add(new double[] {0, -0.5, 0});
        out.add(new double[] {0.49, 0, 0});
        return out;
    }

    static B1184Probe.Case distance(boolean entity) {
        List<double[]> offs = distanceOffsets();
        int freq = entity ? 1 : 12;
        B1184Probe.Case c = new B1184Probe.Case("distance_" + (entity ? "entity_event" : "block_event"));
        c.about = "A sculk sensor at (0,0,20i) for lane i; at 20 one event of frequency " + freq + " (by name, below) at the sensor's"
                + " centre plus the lane's offset" + (entity ? ", Pat (creative, far away) as its source" : ", no source")
                + "; offsets " + offsetsText(offs) + ".";
        c.box(-3, -1, -3, 12, 10, 20 * offs.size());
        c.end = 60;
        c.margin = 12;
        for (int i = 0; i < offs.size(); i++) c.watch(0, 0, 20 * i);
        c.build = x -> {
            for (int i = 0; i < offs.size(); i++) x.set(0, 0, 20 * i, "minecraft:sculk_sensor");
        };
        c.step = (x, t) -> {
            if (t != 20) return;
            Holder<GameEvent> ev = f(freq);
            x.note("event", name(ev));
            for (int i = 0; i < offs.size(); i++) {
                double[] o = offs.get(i);
                x.emit(ev, 0.5 + o[0], 0.5 + o[1], 20 * i + 0.5 + o[2], entity ? x.pat() : null);
            }
        };
        return c;
    }

    static String offsetsText(List<double[]> offs) {
        List<String> s = new ArrayList<>();
        for (int i = 0; i < offs.size(); i++) {
            double[] o = offs.get(i);
            s.add(i + ": (" + o[0] + ", " + o[1] + ", " + o[2] + ")");
        }
        return String.join("; ", s);
    }

    // ---- R51 choice ----

    /** {first freq, first dx, first tick, second freq, second dx, second tick}; dx along x from the sensor's centre. */
    static final double[][] CHOICE = {
        {5, 3, 20, 10, -3, 20}, {10, -3, 20, 5, 3, 20}, {5, 5, 20, 10, -3, 20}, {5, 3, 20, 10, -5, 20},
        {5, 8, 20, 10, -2, 22}, {5, 2, 20, 10, -8, 21}, {5, 4, 20, 10, -4, 21}, {5, 6, 20, 10, -2, 24},
        {5, 3, 20, 10, -3, 25}, {10, 3, 20, 5, -3, 20},
    };

    static B1184Probe.Case choice() {
        B1184Probe.Case c = new B1184Probe.Case("choice");
        StringBuilder about = new StringBuilder("A sculk sensor at (0,0,20i) for lane i; two events, each at the sensor's centre"
                + " plus (dx,0,0), no source, sent in the order listed: ");
        for (int i = 0; i < CHOICE.length; i++) {
            double[] l = CHOICE[i];
            about.append(String.format(java.util.Locale.ROOT, "%d: frequency %d at dx %.0f at %d, then frequency %d at dx %.0f at %d; ",
                    i, (int) l[0], l[1], (int) l[2], (int) l[3], l[4], (int) l[5]));
        }
        c.about = about.toString();
        c.box(-10, -1, -3, 10, 3, 20 * CHOICE.length);
        c.end = 80;
        c.margin = 10;
        for (int i = 0; i < CHOICE.length; i++) c.watch(0, 0, 20 * i);
        c.build = x -> {
            for (int i = 0; i < CHOICE.length; i++) x.set(0, 0, 20 * i, "minecraft:sculk_sensor");
        };
        c.step = (x, t) -> {
            for (int i = 0; i < CHOICE.length; i++) {
                double[] l = CHOICE[i];
                if (t == (int) l[2]) x.emit(f((int) l[0]), 0.5 + l[1], 0.5, 20 * i + 0.5, null);
                if (t == (int) l[5]) x.emit(f((int) l[3]), 0.5 + l[4], 0.5, 20 * i + 0.5, null);
            }
        };
        return c;
    }

    // ---- R52 occluding ----

    /** {event y over the sensor's base, block, bx, by, bz}: the block put on the line (or beside it). */
    static final Object[][] OCCLUDE = {
        {0.0, "white_wool", 2, 0, 0}, {0.25, "white_wool", 2, 0, 0}, {0.5, "white_wool", 2, 0, 0},
        {0.75, "white_wool", 2, 0, 0}, {0.99, "white_wool", 2, 0, 0}, {1.0, "white_wool", 2, 0, 0},
        {1.25, "white_wool", 2, 0, 0}, {1.5, "white_wool", 2, 0, 0}, {2.0, "white_wool", 2, 0, 0},
        {0.5, "white_wool", 2, 1, 0}, {0.5, "white_wool", 2, 0, 1}, {0.5, "white_carpet", 2, 0, 0},
        {0.5, "glass", 2, 0, 0}, {0.5, "stone", 2, 0, 0}, {0.5, "air", 2, 0, 0}, {1.6, "white_wool", 1, 0, 0},
        {1.6, "white_wool", 3, 0, 0},
    };

    static B1184Probe.Case occlude() {
        B1184Probe.Case c = new B1184Probe.Case("occluding");
        StringBuilder about = new StringBuilder("A sculk sensor at (0,0,20i); an event of frequency 12, no source, at 20 at"
                + " (4.5, y, 20i+0.5) (the sensor's centre is (0.5,0.5,20i+0.5)); a block on or near the line: ");
        for (int i = 0; i < OCCLUDE.length; i++) {
            Object[] o = OCCLUDE[i];
            about.append(i).append(": y ").append(o[0]).append(", ").append(o[1]).append(" at (").append(o[2]).append(',')
                    .append(o[3]).append(',').append(o[4]).append("); ");
        }
        c.about = about.toString();
        c.box(-3, -1, -3, 7, 4, 20 * OCCLUDE.length);
        c.end = 60;
        for (int i = 0; i < OCCLUDE.length; i++) c.watch(0, 0, 20 * i);
        c.build = x -> {
            for (int i = 0; i < OCCLUDE.length; i++) {
                Object[] o = OCCLUDE[i];
                x.set(0, 0, 20 * i, "minecraft:sculk_sensor");
                x.set((Integer) o[2], (Integer) o[3], 20 * i + (Integer) o[4], "minecraft:" + o[1]);
            }
        };
        c.step = (x, t) -> {
            if (t != 20) return;
            for (int i = 0; i < OCCLUDE.length; i++) x.emit(f(12), 4.5, (Double) OCCLUDE[i][0], 20 * i + 0.5, null);
        };
        return c;
    }

    // ---- R53 the comparator ----

    static final int[] COMPARATOR_FREQS = {1, 5, 10, 13, 15, 3};

    static B1184Probe.Case comparator() {
        B1184Probe.Case c = new B1184Probe.Case("comparator_reads_sensor");
        c.about = "Lane 0: sculk sensor (0,0,0), comparator (1,0,0) facing west. Lane 1: calibrated sensor (0,0,20) facing north,"
                + " comparator (1,0,20) facing west. Lane 2: sculk sensor (-1,0,40), stone (0,0,40), comparator (1,0,40)."
                + " Lane 3: calibrated (-1,0,60) facing north, stone (0,0,60), comparator (1,0,60). Events of frequency 1, 5, 10,"
                + " 13, 15, 3 at 20, 80, 140, 200, 260, 320, no source, 3 blocks west of each lane's sensor (its centre plus"
                + " (-3,0,0)).";
        c.box(-6, -1, -3, 4, 3, 63);
        c.end = 420;
        for (int z : new int[] {0, 20}) c.watch(0, 0, z).watch(1, 0, z);
        for (int z : new int[] {40, 60}) c.watch(-1, 0, z).watch(1, 0, z);
        c.build = x -> {
            x.set(0, 0, 0, "minecraft:sculk_sensor");
            x.set(1, 0, 0, "minecraft:comparator[facing=west]");
            x.set(0, 0, 20, "minecraft:calibrated_sculk_sensor[facing=north]");
            x.set(1, 0, 20, "minecraft:comparator[facing=west]");
            x.set(-1, 0, 40, "minecraft:sculk_sensor");
            x.set(0, 0, 40, "minecraft:stone");
            x.set(1, 0, 40, "minecraft:comparator[facing=west]");
            x.set(-1, 0, 60, "minecraft:calibrated_sculk_sensor[facing=north]");
            x.set(0, 0, 60, "minecraft:stone");
            x.set(1, 0, 60, "minecraft:comparator[facing=west]");
        };
        c.step = (x, t) -> {
            if (t < 20 || (t - 20) % 60 != 0 || (t - 20) / 60 >= COMPARATOR_FREQS.length) return;
            Holder<GameEvent> ev = f(COMPARATOR_FREQS[(t - 20) / 60]);
            x.note("event", name(ev));
            x.emit(ev, -2.5, 0.5, 0.5, null);
            x.emit(ev, -2.5, 0.5, 20.5, null);
            x.emit(ev, -3.5, 0.5, 40.5, null);
            x.emit(ev, -3.5, 0.5, 60.5, null);
        };
        return c;
    }

    // ---- R54 the calibrated sensor ----

    static B1184Probe.Case calibrated(String name, String about, B1184Probe.Builder input) {
        B1184Probe.Case c = new B1184Probe.Case("calibrated_" + name);
        c.about = "A calibrated sculk sensor at (0,0,0) facing north (its back to the south, (0,0,1)); input: " + about
                + "; one event of each frequency 1 to 15 (by name, the first of the vibrations tag with it) at (-2.5,0.5,0.5),"
                + " 3 blocks west of its centre, frequency f at 20 + 30 (f - 1).";
        c.box(-4, -1, -2, 2, 3, 18);
        c.end = 20 + 30 * 15;
        c.watch(0, 0, 0).watch(0, 0, 1);
        c.build = x -> {
            x.set(0, 0, 0, "minecraft:calibrated_sculk_sensor[facing=north]");
            input.build(x);
        };
        c.step = (x, t) -> {
            if (t < 20 || (t - 20) % 30 != 0) return;
            int fr = (t - 20) / 30 + 1;
            if (fr > 15) return;
            Holder<GameEvent> ev = f(fr);
            x.note("event", name(ev));
            x.emit(ev, -2.5, 0.5, 0.5, null);
        };
        return c;
    }

    static List<B1184Probe.Case> calibratedCases() {
        List<B1184Probe.Case> out = new ArrayList<>();
        out.add(calibrated("input_0", "nothing", x -> {}));
        for (int s = 1; s <= 14; s++) {
            int len = 16 - s;
            out.add(calibrated("input_" + s, "dust from (0,0,1) to (0,0," + len + ") fed by a redstone block at (0,0," + (len + 1)
                    + ") (strength " + s + " at (0,0,1))", x -> {
                        for (int z = 1; z <= len; z++) x.set(0, 0, z, "minecraft:redstone_wire");
                        x.set(0, 0, len + 1, "minecraft:redstone_block");
                    }));
        }
        out.add(calibrated("input_15", "a redstone block at (0,0,1)", x -> x.set(0, 0, 1, "minecraft:redstone_block")));
        out.add(calibrated("repeater_facing_north", "a repeater at (0,0,1) facing north, a redstone block at (0,0,2)", x -> {
            x.set(0, 0, 1, "minecraft:repeater[facing=north]");
            x.set(0, 0, 2, "minecraft:redstone_block");
        }));
        out.add(calibrated("repeater_facing_south", "a repeater at (0,0,1) facing south, a redstone block at (0,0,2)", x -> {
            x.set(0, 0, 1, "minecraft:repeater[facing=south]");
            x.set(0, 0, 2, "minecraft:redstone_block");
        }));
        out.add(calibrated("comparator_facing_north", "a comparator at (0,0,1) facing north reading a composter (level 5) at"
                + " (0,0,2)", x -> {
                    x.set(0, 0, 1, "minecraft:comparator[facing=north]");
                    x.set(0, 0, 2, "minecraft:composter[level=5]");
                }));
        out.add(calibrated("comparator_facing_south", "a comparator at (0,0,1) facing south reading a composter (level 5) at"
                + " (0,0,2)", x -> {
                    x.set(0, 0, 1, "minecraft:comparator[facing=south]");
                    x.set(0, 0, 2, "minecraft:composter[level=5]");
                }));
        out.add(calibrated("side_input_15", "a redstone block at its side (1,0,0)", x -> x.set(1, 0, 0, "minecraft:redstone_block")));
        return out;
    }

    // ---- R55 resonance and chains ----

    static B1184Probe.Case resonance(int freq, boolean amethyst, boolean calibratedA) {
        B1184Probe.Case c = new B1184Probe.Case((amethyst ? "resonance_" : "chain_") + (calibratedA ? "calibrated_" : "") + freq);
        c.about = (calibratedA ? "A calibrated sculk sensor (no input, facing north)" : "A sculk sensor") + " A at (0,0,0)"
                + (amethyst ? ", an amethyst block beside it at (0,0,1)" : ", nothing beside it") + "; a second sculk sensor B at"
                + " (6,0,0) (9 blocks from the event, out of its range); one event of frequency " + freq + " at 20 at"
                + " (-2.5,0.5,0.5) (3 blocks west of A's centre), no source.";
        c.box(-4, -1, -3, 8, 3, 3);
        c.end = 100;
        c.margin = 8;
        c.watch(0, 0, 0).watch(6, 0, 0);
        c.build = x -> {
            x.set(0, 0, 0, calibratedA ? "minecraft:calibrated_sculk_sensor[facing=north]" : "minecraft:sculk_sensor");
            if (amethyst) x.set(0, 0, 1, "minecraft:amethyst_block");
            x.set(6, 0, 0, "minecraft:sculk_sensor");
        };
        c.step = (x, t) -> {
            if (t != 20) return;
            Holder<GameEvent> ev = f(freq);
            x.note("event", name(ev));
            x.emit(ev, -2.5, 0.5, 0.5, null);
        };
        return c;
    }

    static List<B1184Probe.Case> resonanceCases() {
        List<B1184Probe.Case> out = new ArrayList<>();
        for (int freq : new int[] {1, 4, 8, 11, 15}) {
            out.add(resonance(freq, true, false));
            out.add(resonance(freq, false, false));
        }
        out.add(resonance(8, true, true));
        out.add(resonance(8, false, true));
        return out;
    }

    @GameTest(maxTicks = 600_000)
    public void distance(GameTestHelper helper) {
        B1184Probe.playCases(helper, "sensors-distance", List.of(distance(false), distance(true), choice(), occlude()));
    }

    @GameTest(maxTicks = 600_000)
    public void comparator(GameTestHelper helper) {
        B1184Probe.playCases(helper, "sensors-comparator", List.of(comparator()));
    }

    @GameTest(maxTicks = 2_000_000)
    public void calibrated(GameTestHelper helper) {
        B1184Probe.playCases(helper, "sensors-calibrated", calibratedCases());
    }

    @GameTest(maxTicks = 600_000)
    public void resonance(GameTestHelper helper) {
        B1184Probe.playCases(helper, "sensors-resonance", resonanceCases());
    }
}
