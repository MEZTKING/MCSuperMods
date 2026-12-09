package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.Direction;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * R49 mobs and R50 things. Mobs: a pig and a zombie walking east by their own navigation (told to go to (10.5,0,0.5)
 * every tick), and hurt by Pat's hits and killed. Things: items and arrows dropped straight down onto stone and onto wool,
 * a minecart over a detector rail, TNT lit by Pat and summoned, a summoned lightning bolt. Sensors as each case says.
 */
public class B1184Mobs {
    static Mob mob(B1184Probe.Ctx x) {
        for (Entity e : x.level.getEntities((Entity) null, new AABB(x.d.minX - 3, x.d.minY - 2, x.d.minZ - 3, x.d.maxX + 4, x.d.maxY + 4, x.d.maxZ + 4),
                e -> e instanceof Mob)) {
            return (Mob) e;
        }
        return null;
    }

    static B1184Probe.Case walk(String type) {
        B1184Probe.Case c = new B1184Probe.Case("mob_" + type + "_walk");
        c.about = "A " + type + " summoned at (0.5,0,0.5) at 5 (persistent); from 10 its navigation is told every tick to go to"
                + " (10.5,0,0.5) at speed 1; sculk sensor at (5,0,4)." + (type.equals("zombie") ? " Difficulty easy, time"
                + " 18000 (so it does not burn)." : "");
        c.box(-3, -1, -5, 14, 3, 5);
        c.end = 160;
        if (type.equals("zombie")) {
            c.difficulty = "easy";
            c.time = "18000";
        }
        c.watch(5, 0, 4);
        c.build = x -> x.set(5, 0, 4, "minecraft:sculk_sensor");
        c.step = (x, t) -> {
            if (t == 5) x.cmd("summon " + type + " $f(0.5,0,0.5) {PersistenceRequired:1b,Rotation:[" + x.yaw(-90f) + "f,0f]}");
            if (t >= 10) {
                Mob m = mob(x);
                if (m != null) {
                    Vec3 to = x.v(10.5, 0, 0.5);
                    m.getNavigation().moveTo(to.x, to.y, to.z, 1.0);
                    x.note("mob", B1184Probe.vec(x.back(m.position())).toString());
                }
            }
        };
        return c;
    }

    static B1184Probe.Case hurt(String type) {
        B1184Probe.Case c = new B1184Probe.Case("mob_" + type + "_hurt_and_die");
        c.about = "A " + type + " with NoAI at (0.5,0,0.5) summoned at 5; Pat (creative, empty hand) at (-1.5,0,0.5) hits it at"
                + " 20 and 40; at 60 it is hurt by 100 (a player's attack from Pat, through hurtServer) and dies; sculk sensor"
                + " at (0,0,4)." + (type.equals("zombie") ? " Difficulty easy, time 18000." : "");
        c.box(-4, -1, -5, 4, 3, 5);
        c.end = 120;
        if (type.equals("zombie")) {
            c.difficulty = "easy";
            c.time = "18000";
        }
        c.pat(-1.5, 0, 0.5, -90f, 0f);
        c.watch(0, 0, 4);
        c.build = x -> x.set(0, 0, 4, "minecraft:sculk_sensor");
        c.step = (x, t) -> {
            if (t == 5) x.cmd("summon " + type + " $f(0.5,0,0.5) {NoAI:1b,PersistenceRequired:1b,Rotation:[" + x.yaw(90f)
                    + "f,0f]}");
            Mob m = mob(x);
            if (m == null) return;
            if (t == 20 || t == 40) {
                x.hand(null, 0);
                x.pat().attack(m);
                x.note("hit", "health " + m.getHealth());
            }
            if (t == 60) {
                m.hurtServer(x.level, x.level.damageSources().playerAttack(x.pat()), 100f);
                x.note("killed", "health " + m.getHealth());
            }
        };
        return c;
    }

    /** A thing dropped straight down from (0.5, 2, 0.5) at 10 onto the floor block at (0,-1,0). */
    static B1184Probe.Case drop(String what, String floor) {
        String f = floor.substring(10);
        B1184Probe.Case c = new B1184Probe.Case("thing_" + what + "_on_" + f);
        c.about = "A " + what + " summoned at (0.5,2,0.5) at 10 with no motion (an arrow moving 0.1 down) over " + f + " at"
                + " (0,-1,0) (the rest of the floor stone); sculk sensors at (0,0,4) and (3,0,0).";
        c.box(-4, -1, -5, 4, 4, 5);
        c.end = 80;
        c.watch(0, 0, 4).watch(3, 0, 0);
        c.build = x -> {
            x.set(0, 0, 4, "minecraft:sculk_sensor");
            x.set(3, 0, 0, "minecraft:sculk_sensor");
            x.set(0, -1, 0, floor);
        };
        c.step = (x, t) -> {
            if (t != 10) return;
            switch (what) {
                case "item" -> x.cmd("summon item $f(0.5,2,0.5) {Item:{id:\"minecraft:stone\",count:1},PickupDelay:32767,"
                        + "Motion:[0.0,0.0,0.0]}");
                case "wool_item" -> x.cmd("summon item $f(0.5,2,0.5) {Item:{id:\"minecraft:white_wool\",count:1},"
                        + "PickupDelay:32767,Motion:[0.0,0.0,0.0]}");
                case "arrow" -> x.cmd("summon arrow $f(0.5,2,0.5) {Motion:[0.0,-0.1,0.0],pickup:0b}");
                default -> throw new IllegalStateException(what);
            }
        };
        return c;
    }

    static List<B1184Probe.Case> things() {
        List<B1184Probe.Case> out = new ArrayList<>();
        for (String floor : new String[] {"minecraft:stone", "minecraft:white_wool"}) {
            out.add(drop("item", floor));
            out.add(drop("arrow", floor));
            out.add(drop("wool_item", floor));
        }
        B1184Probe.Case cart = new B1184Probe.Case("thing_minecart_detector_rail");
        cart.about = "Rails from (-3,0,0) to (6,0,0), a detector rail at (2,0,0); a minecart summoned at (-2.5,0,0.5) moving east"
                + " 0.3 a tick at 10; sculk sensors at (2,0,4) and (2,0,-4).";
        cart.box(-5, -1, -5, 8, 3, 5);
        cart.end = 100;
        cart.watch(2, 0, 4).watch(2, 0, -4).watch(2, 0, 0);
        cart.build = x -> {
            x.set(2, 0, 4, "minecraft:sculk_sensor");
            x.set(2, 0, -4, "minecraft:sculk_sensor");
            for (int i = -3; i <= 6; i++) x.set(i, 0, 0, i == 2 ? "minecraft:detector_rail[shape=east_west]" : "minecraft:rail[shape=east_west]");
        };
        cart.step = (x, t) -> {
            if (t == 10) {
                Vec3 m = x.v(0.3 + 0.5, 0, 0.5).subtract(x.v(0.5, 0, 0.5));
                x.cmd("summon minecart $f(-2.5,0.0625,0.5) {Motion:[" + B1184Probe.r3(m.x) + "d,0.0d," + B1184Probe.r3(m.z) + "d]}");
            }
        };
        out.add(cart);
        B1184Probe.Case lit = new B1184Probe.Case("thing_tnt_lit_by_pat");
        lit.about = "TNT at (0,0,0) lit by Pat (creative, flint and steel, from (-2.5,0,0.5)) at 10; it explodes; sculk sensor at"
                + " (0,0,7), calibrated sculk sensor (no input, facing north) at (0,0,-12).";
        lit.box(-6, -1, -14, 6, 4, 9);
        lit.end = 120;
        lit.pat(-2.5, 0, 0.5, -90f, 0f);
        lit.watch(0, 0, 7).watch(0, 0, -12);
        lit.build = x -> {
            x.set(0, 0, 0, "minecraft:tnt");
            x.set(0, 0, 7, "minecraft:sculk_sensor");
            x.set(0, 0, -12, "minecraft:calibrated_sculk_sensor[facing=north]");
        };
        lit.step = (x, t) -> {
            if (t == 10) {
                x.hand("minecraft:flint_and_steel", 1);
                x.useOn(0, 0, 0, Direction.WEST);
            }
        };
        out.add(lit);
        B1184Probe.Case tnt = new B1184Probe.Case("thing_tnt_summoned");
        tnt.about = "Primed TNT summoned at (0.5,0,0.5) with fuse 40 at 10; sculk sensor at (0,0,7), calibrated sensor (no input) at"
                + " (0,0,-12).";
        tnt.box(-6, -1, -14, 6, 4, 9);
        tnt.end = 90;
        tnt.watch(0, 0, 7).watch(0, 0, -12);
        tnt.build = x -> {
            x.set(0, 0, 7, "minecraft:sculk_sensor");
            x.set(0, 0, -12, "minecraft:calibrated_sculk_sensor[facing=north]");
        };
        tnt.step = (x, t) -> {
            if (t == 10) x.cmd("summon tnt $f(0.5,0,0.5) {fuse:40}");
        };
        out.add(tnt);
        B1184Probe.Case bolt = new B1184Probe.Case("thing_lightning");
        bolt.about = "A lightning bolt summoned at (0.5,0,0.5) at 10; sculk sensor at (0,0,6), calibrated sensor (no input) at"
                + " (0,0,-12).";
        bolt.box(-6, -1, -14, 6, 4, 8);
        bolt.end = 70;
        bolt.watch(0, 0, 6).watch(0, 0, -12);
        bolt.build = x -> {
            x.set(0, 0, 6, "minecraft:sculk_sensor");
            x.set(0, 0, -12, "minecraft:calibrated_sculk_sensor[facing=north]");
        };
        bolt.step = (x, t) -> {
            if (t == 10) x.cmd("summon lightning_bolt $f(0.5,0,0.5)");
        };
        out.add(bolt);
        return out;
    }

    @GameTest(maxTicks = 600_000)
    public void mobs(GameTestHelper helper) {
        B1184Probe.playCases(helper, "mobs", List.of(walk("pig"), walk("zombie"), hurt("pig"), hurt("zombie")));
    }

    @GameTest(maxTicks = 600_000)
    public void things(GameTestHelper helper) {
        B1184Probe.playCases(helper, "things", things());
    }
}
