package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.Direction;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.world.level.GameType;

/**
 * R48 (and R52's walker on wool and carpet): the player. Pat is moved each tick by the game's own entity movement to its
 * new position (the server's collisions, steps, landing and the rest; raw movement packets are refused at these speeds). Speeds in blocks a tick are
 * the game's walking (0.21585), sprinting (0.2806) and sneaking (0.0648) speeds held steady; falls follow gravity
 * (velocity minus 0.08, times 0.98, each tick). A sensor 4 blocks south of the path's middle and the event listener.
 */
public class B1184Player {
    static final double WALK = 0.21585;
    static final double SPRINT = 0.2806;
    static final double SNEAK = 0.0648;

    /** Walks Pat east from x 0.5 to 12.5 at {@code speed}, starting at tick 10. */
    static B1184Probe.Case walk(String name, double speed, boolean sprint, boolean sneak, GameType mode, String floor,
            boolean carpet) {
        B1184Probe.Case c = new B1184Probe.Case("player_" + name + "_" + mode.getName());
        c.about = "Pat (" + mode.getName() + ") walks east from (0.5, y, 0.5) to (12.5, y, 0.5) at " + speed
                + " blocks a tick from tick 10" + (sprint ? ", sprinting" : "") + (sneak ? ", sneaking" : "")
                + (floor != null ? "; the path's floor (y -1) is " + floor : "") + (carpet ? "; white carpet on the path (y 0)" : "")
                + "; sculk sensors at (6,0,4) and (2,0,-4).";
        c.box(-2, -1, -5, 14, 3, 5);
        c.mode = mode;
        double y = carpet ? 0.0625 : 0;
        c.pat(0.5, y, 0.5, -90f, 0f);
        c.end = 10 + (int) Math.ceil(12 / speed) + 50;
        c.watch(6, 0, 4).watch(2, 0, -4);
        c.build = x -> {
            x.set(6, 0, 4, "minecraft:sculk_sensor");
            x.set(2, 0, -4, "minecraft:sculk_sensor");
            for (int i = -1; i <= 13; i++) {
                if (floor != null) x.set(i, -1, 0, floor);
                if (carpet) x.set(i, 0, 0, "minecraft:white_carpet");
            }
        };
        c.step = (x, t) -> {
            if (t == 5) {
                x.sneak(sneak);
                x.pat().setSprinting(sprint);
            }
            if (t < 10) return;
            double px = Math.min(12.5, 0.5 + (t - 10 + 1) * speed);
            x.move(px, y, 0.5, -90f, 0f, true);
        };
        return c;
    }

    /** Pat stands on a stone column of height h (top at y h); at tick 10 the column is set to air and Pat falls. */
    static B1184Probe.Case fall(int h, GameType mode) {
        B1184Probe.Case c = new B1184Probe.Case("player_fall_" + h + "_" + mode.getName());
        c.about = "Pat (" + mode.getName() + ") stands on a stone column at (0,0..h-1,0) (top at y " + h + "); at 10 the column is"
                + " set to air by /fill and Pat falls by gravity to the floor (y 0); sculk sensor at (0,0,4).";
        c.box(-3, -1, -5, 3, h + 2, 5);
        c.mode = mode;
        c.pat(0.5, h, 0.5, -90f, 0f);
        c.end = 60;
        c.watch(0, 0, 4);
        c.build = x -> {
            x.set(0, 0, 4, "minecraft:sculk_sensor");
            for (int i = 0; i < h; i++) x.set(0, i, 0, "minecraft:stone");
        };
        c.step = (x, t) -> {
            if (t == 10) x.cmd("fill $(0,0,0) $(0," + (h - 1) + ",0) minecraft:air");
            if (t < 11) return;
            double[] s = (double[]) x.scratch.computeIfAbsent("y", k -> new double[] {h, 0, 0});
            if (s[2] == 1) {
                x.move(0.5, 0, 0.5, -90f, 0f, true);
                return;
            }
            s[1] = (s[1] - 0.08) * 0.98;
            s[0] += s[1];
            if (s[0] <= 0) {
                s[0] = 0;
                s[2] = 1;
                x.move(0.5, 0, 0.5, -90f, 0f, true);
            } else {
                x.move(0.5, s[0], 0.5, -90f, 0f, false);
            }
        };
        return c;
    }

    static B1184Probe.Case jump(GameType mode) {
        B1184Probe.Case c = new B1184Probe.Case("player_jump_" + mode.getName());
        c.about = "Pat (" + mode.getName() + ") at (0.5,0,0.5) jumps at 10 (the game's jumpFromGround, then up 0.42 and gravity) and lands; sculk sensor at"
                + " (0,0,4).";
        c.box(-3, -1, -5, 3, 3, 5);
        c.mode = mode;
        c.pat(0.5, 0, 0.5, -90f, 0f);
        c.end = 60;
        c.watch(0, 0, 4);
        c.build = x -> x.set(0, 0, 4, "minecraft:sculk_sensor");
        c.step = (x, t) -> {
            if (t < 10) return;
            if (t == 10) {
                // the game's own jump (its stats, exhaustion and anything it sends); the rise is then played below
                x.pat().jumpFromGround();
                x.note("jump", "deltaMovement after jumpFromGround " + x.pat().getDeltaMovement().y);
            }
            double[] s = (double[]) x.scratch.computeIfAbsent("y", k -> new double[] {0, 0.42, 0});
            if (s[2] == 1) {
                x.move(0.5, 0, 0.5, -90f, 0f, true);
                return;
            }
            s[0] += s[1];
            s[1] = (s[1] - 0.08) * 0.98;
            if (s[0] <= 0) {
                s[0] = 0;
                s[2] = 1;
                x.move(0.5, 0, 0.5, -90f, 0f, true);
            } else {
                x.move(0.5, s[0], 0.5, -90f, 0f, false);
            }
        };
        return c;
    }

    static B1184Probe.Case swim(GameType mode) {
        B1184Probe.Case c = new B1184Probe.Case("player_swim_" + mode.getName());
        c.about = "A pool two deep at x 2..10, z -1..1 (water at y -1 and -2); Pat (" + mode.getName() + ") walks east from"
                + " (0.5,0,0.5) at walking speed from 10, drops into the water at x 2 (down 0.1 a tick to y -1.5), and keeps"
                + " going east in it to x 9.5; sculk sensors at (6,0,4) and (0,0,4).";
        c.box(-2, -3, -5, 12, 3, 5);
        c.mode = mode;
        c.pat(0.5, 0, 0.5, -90f, 0f);
        c.end = 110;
        c.watch(6, 0, 4).watch(0, 0, 4);
        c.build = x -> {
            x.set(6, 0, 4, "minecraft:sculk_sensor");
            x.set(0, 0, 4, "minecraft:sculk_sensor");
            for (int i = 2; i <= 10; i++) {
                for (int z = -1; z <= 1; z++) {
                    x.set(i, -3, z, "minecraft:stone");
                    x.set(i, -2, z, "minecraft:water");
                    x.set(i, -1, z, "minecraft:water");
                }
            }
        };
        c.step = (x, t) -> {
            if (t < 10) return;
            double[] s = (double[]) x.scratch.computeIfAbsent("p", k -> new double[] {0.5, 0});
            s[0] = Math.min(9.5, s[0] + (s[0] < 2 ? WALK : 0.1));
            if (s[0] >= 2) s[1] = Math.max(-1.5, s[1] - 0.1);
            x.move(s[0], s[1], 0.5, -90f, 0f, s[1] == 0);
        };
        return c;
    }

    /** An action with an item: Pat at (0.5,0,0.5) looking east and down ({@code pitch}). */
    static B1184Probe.Case act(String name, GameType mode, String about, float pitch, B1184Probe.Builder build,
            B1184Probe.Stepper step, int end) {
        B1184Probe.Case c = new B1184Probe.Case("player_" + name + "_" + mode.getName());
        c.about = "Pat (" + mode.getName() + ") at (0.5,0,0.5) looking east" + (pitch != 0 ? " and " + pitch + " degrees down" : "")
                + ": " + about + " Sculk sensors at (0,0,4) and (4,0,4).";
        c.box(-3, -1, -5, 9, 3, 5);
        c.mode = mode;
        c.pat(0.5, 0, 0.5, -90f, pitch);
        c.end = end;
        c.watch(0, 0, 4).watch(4, 0, 4);
        c.build = x -> {
            x.set(0, 0, 4, "minecraft:sculk_sensor");
            x.set(4, 0, 4, "minecraft:sculk_sensor");
            build.build(x);
        };
        c.step = step;
        return c;
    }

    static List<B1184Probe.Case> cases() {
        List<B1184Probe.Case> out = new ArrayList<>();
        for (GameType mode : new GameType[] {GameType.CREATIVE, GameType.SURVIVAL}) {
            out.add(walk("walk", WALK, false, false, mode, null, false));
            out.add(walk("sprint", SPRINT, true, false, mode, null, false));
            out.add(walk("sneak", SNEAK, false, true, mode, null, false));
            out.add(walk("walk_on_wool", WALK, false, false, mode, "minecraft:white_wool", false));
            out.add(walk("walk_on_carpet", WALK, false, false, mode, null, true));
            out.add(walk("sneak_on_wool", SNEAK, false, true, mode, "minecraft:white_wool", false));
            out.add(jump(mode));
            for (int h = 1; h <= 4; h++) out.add(fall(h, mode));
            out.add(swim(mode));
            out.add(act("eat", mode, "food set to 10; bread in hand; used at 10 and held until eaten.", 0f,
                    x -> {},
                    (x, t) -> {
                        if (t == 5) {
                            x.pat().getFoodData().setFoodLevel(10);
                            x.hand("minecraft:bread", 4);
                        }
                        if (t == 10) x.useItem();
                    }, 80));
            out.add(act("drink", mode, "a potion (water bottle) in hand; used at 10 and held until drunk.", 0f,
                    x -> {},
                    (x, t) -> {
                        if (t == 5) x.hand("minecraft:potion", 1);
                        if (t == 10) x.useItem();
                    }, 80));
            out.add(act("bow", mode, "a bow and 4 arrows; the bow drawn at 10 and let go at 35; the arrow lands.", 20f,
                    x -> {},
                    (x, t) -> {
                        if (t == 5) {
                            x.hand("minecraft:bow", 1);
                            x.pat().getInventory().add(new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.ARROW, 4));
                        }
                        if (t == 10) x.useItem();
                        if (t == 35) x.pat().releaseUsingItem();
                    }, 120));
            out.add(act("bucket", mode, "a water bucket used at 10 (looking at the floor ahead), an empty bucket used at 60 on the"
                    + " water.", 45f, x -> {},
                    (x, t) -> {
                        if (t == 10) {
                            x.hand("minecraft:water_bucket", 1);
                            x.useItem();
                        }
                        if (t == 60) {
                            x.hand("minecraft:bucket", 1);
                            x.useItem();
                        }
                    }, 110));
            out.add(act("spawn_egg", mode, "a pig spawn egg used on the floor's top at (2,-1,0) at 10.", 0f, x -> {},
                    (x, t) -> {
                        if (t == 10) {
                            x.hand("minecraft:pig_spawn_egg", 1);
                            x.useOn(2, -1, 0, Direction.UP);
                        }
                    }, 60));
            out.add(act("chest", mode, "a chest at (2,0,0) opened by hand at 10 and its screen closed at 60.", 0f,
                    x -> x.set(2, 0, 0, "minecraft:chest[facing=west]"),
                    (x, t) -> {
                        if (t == 10) {
                            x.hand(null, 0);
                            x.useOn(2, 0, 0, Direction.WEST);
                        }
                        if (t == 60) x.pat().closeContainer();
                    }, 110));
            out.add(act("teleport", mode, "/tp Pat from (0.5,0,0.5) to (6.5,0,0.5) at 10.", 0f, x -> {},
                    (x, t) -> {
                        if (t == 10) x.cmd("tp Pat $f(6.5,0,0.5)");
                    }, 60));
        }
        return out;
    }

    @GameTest(maxTicks = 600_000)
    public void player(GameTestHelper helper) {
        B1184Probe.playCases(helper, "player", cases());
    }
}
