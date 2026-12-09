package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.tags.GameEventTags;
import net.minecraft.world.level.gameevent.GameEvent;
import net.minecraft.world.level.gameevent.vibrations.VibrationSystem;

/**
 * R47: the engine's changes as game events. Each lane is a case of its own: the change at (0,0,0) at tick 20 (and its
 * undoing at 70 where it has one), a sculk sensor 3 blocks south at (0,0,3) (as B1076's {@code vib_events}), Pat at
 * (-2.5, 0, 0.5) looking east where Pat acts, every game event recorded.
 */
public class B1184Events {
    /** The first event (by name) of the vibrations tag with this frequency, resonance events last. */
    static Holder<GameEvent> ofFrequency(int f) {
        TreeMap<String, Holder<GameEvent>> sorted = new TreeMap<>();
        BuiltInRegistries.GAME_EVENT.listElements().forEach(h -> sorted.put(B1184Probe.id(h), h));
        Holder<GameEvent> fallback = null;
        for (var e : sorted.entrySet()) {
            Holder<GameEvent> h = e.getValue();
            if (!h.is(GameEventTags.VIBRATIONS) || VibrationSystem.getGameEventFrequency(h) != f) continue;
            if (!e.getKey().startsWith("resonate")) return h;
            if (fallback == null) fallback = h;
        }
        return fallback;
    }

    static B1184Probe.Case lane(String name, String about, B1184Probe.Builder build, B1184Probe.Stepper step) {
        B1184Probe.Case c = new B1184Probe.Case("change_" + name);
        c.about = about + " Sensor at (0,0,3).";
        c.box(-4, -1, -4, 4, 3, 4);
        c.end = 110;
        c.pat(-2.5, 0, 0.5, -90f, 0f);
        c.watch(0, 0, 3).watch(0, 0, 0);
        c.build = x -> {
            x.set(0, 0, 3, "minecraft:sculk_sensor");
            build.build(x);
        };
        c.step = step;
        return c;
    }

    static List<B1184Probe.Case> lanes() {
        List<B1184Probe.Case> out = new ArrayList<>();
        out.add(lane("break_by_player", "Stone at (0,0,0) broken by Pat (creative) at 20.",
                x -> x.set(0, 0, 0, "minecraft:stone"),
                (x, t) -> {
                    if (t == 20) x.pat().gameMode.destroyBlock(x.p(0, 0, 0));
                }));
        out.add(lane("break_by_level", "Stone at (0,0,0) broken by level.destroyBlock (the parity fixture's break step) at 20.",
                x -> x.set(0, 0, 0, "minecraft:stone"),
                (x, t) -> {
                    if (t == 20) x.level.destroyBlock(x.p(0, 0, 0), false, null, 512);
                }));
        out.add(lane("place_by_player", "Pat places stone on the floor's top at (0,-1,0) at 20.", x -> {},
                (x, t) -> {
                    if (t == 20) {
                        x.hand("minecraft:stone", 2);
                        x.useOn(0, -1, 0, Direction.UP);
                    }
                }));
        out.add(lane("place_set_block", "Stone set at (0,0,0) by level.setBlock with updates (the fixture's place step) at 20.",
                x -> {},
                (x, t) -> {
                    if (t == 20) x.level.setBlock(x.p(0, 0, 0), x.st("minecraft:stone"), 3);
                }));
        out.add(lane("setblock_command", "Stone set at (0,0,0) by /setblock at 20, air by /setblock at 70.", x -> {},
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(0,0,0) minecraft:stone");
                    if (t == 70) x.cmd("setblock $(0,0,0) minecraft:air");
                }));
        out.add(lane("lever", "A floor lever at (0,0,0) used by Pat at 20 (on) and 70 (off).",
                x -> x.set(0, 0, 0, "minecraft:lever[face=floor,facing=north]"),
                (x, t) -> {
                    if (t == 20 || t == 70) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.UP);
                    }
                }));
        out.add(lane("piston", "A piston at (0,0,0) facing north, a redstone block set at (0,0,1) by /setblock at 20 and removed"
                + " at 70.", x -> x.set(0, 0, 0, "minecraft:piston[facing=north]"),
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(0,0,1) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(0,0,1) minecraft:air");
                }));
        out.add(lane("sticky_piston_moves_block", "A sticky piston at (0,0,0) facing north with stone at (0,0,-1); a redstone"
                + " block set at (0,0,1) at 20 (stone pushed to (0,0,-2)) and removed at 70 (pulled back).", x -> {
                    x.set(0, 0, 0, "minecraft:sticky_piston[facing=north]");
                    x.set(0, 0, -1, "minecraft:stone");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(0,0,1) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(0,0,1) minecraft:air");
                }));
        out.add(lane("note_block_use", "A note block at (0,0,0) used by Pat at 20.",
                x -> x.set(0, 0, 0, "minecraft:note_block"),
                (x, t) -> {
                    if (t == 20) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.UP);
                    }
                }));
        out.add(lane("note_block_powered", "A note block at (0,0,0), a redstone block set at (-1,0,0) at 20, removed at 70.",
                x -> x.set(0, 0, 0, "minecraft:note_block"),
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("door_by_hand", "An oak door at (0,0,0) used by Pat at 20 (open) and 70 (close).", x -> {
                    x.set(0, 0, 0, "minecraft:oak_door[half=lower,facing=north]");
                    x.set(0, 1, 0, "minecraft:oak_door[half=upper,facing=north]");
                },
                (x, t) -> {
                    if (t == 20 || t == 70) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.WEST);
                    }
                }));
        out.add(lane("iron_door_powered", "An iron door at (0,0,0), a redstone block set at (-1,0,0) at 20, removed at 70.", x -> {
                    x.set(0, 0, 0, "minecraft:iron_door[half=lower,facing=north]");
                    x.set(0, 1, 0, "minecraft:iron_door[half=upper,facing=north]");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("trapdoor_by_hand", "An oak trapdoor at (0,0,0) used by Pat at 20 and 70.",
                x -> x.set(0, 0, 0, "minecraft:oak_trapdoor[facing=north,half=bottom]"),
                (x, t) -> {
                    if (t == 20 || t == 70) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.UP);
                    }
                }));
        out.add(lane("fence_gate_by_hand", "An oak fence gate at (0,0,0) used by Pat at 20 and 70.",
                x -> x.set(0, 0, 0, "minecraft:oak_fence_gate[facing=north]"),
                (x, t) -> {
                    if (t == 20 || t == 70) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.WEST);
                    }
                }));
        out.add(lane("dust", "Dust at (0,0,0) and (0,0,-1); a redstone block set at (-1,0,0) at 20, removed at 70.", x -> {
                    x.set(0, 0, 0, "minecraft:redstone_wire");
                    x.set(0, 0, -1, "minecraft:redstone_wire");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("lamp", "A redstone lamp at (0,0,0); a redstone block set at (-1,0,0) at 20, removed at 70.",
                x -> x.set(0, 0, 0, "minecraft:redstone_lamp"),
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("repeater", "A repeater at (0,0,0) facing west (fed from (-1,0,0)?) and one facing east; a redstone block set"
                + " at (-1,0,0) at 20, removed at 70 (the lane says which one turned on).", x -> {
                    x.set(0, 0, 0, "minecraft:repeater[facing=west]");
                    x.set(-2, 0, 0, "minecraft:repeater[facing=east]");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("comparator", "A comparator at (0,0,0) facing west reading a chest at (1,0,0); a stone put in the chest by"
                + " /item at 20, taken out at 70.", x -> {
                    x.set(0, 0, 0, "minecraft:comparator[facing=west]");
                    x.set(1, 0, 0, "minecraft:chest");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("item replace block $(1,0,0) container.0 with minecraft:stone 64");
                    if (t == 70) x.cmd("item replace block $(1,0,0) container.0 with minecraft:air");
                }));
        out.add(lane("dispenser_empty", "An empty dispenser at (0,0,0) facing up; a redstone block set at (-1,0,0) at 20, removed"
                + " at 70.", x -> x.set(0, 0, 0, "minecraft:dispenser[facing=up]"),
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("dropper_item", "A dropper at (0,0,0) facing east holding stone; a redstone block set at (-1,0,0) at 20,"
                + " removed at 70 (the item thrown lands).", x -> {
                    x.set(0, 0, 0, "minecraft:dropper[facing=east]");
                    x.cmd("item replace block $(0,0,0) container.0 with minecraft:stone 1");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("button", "A stone button on the floor at (0,0,0) used by Pat at 20 (released by itself).",
                x -> x.set(0, 0, 0, "minecraft:stone_button[face=floor,facing=north]"),
                (x, t) -> {
                    if (t == 20) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.UP);
                    }
                }));
        out.add(lane("pressure_plate_item", "An oak pressure plate at (0,0,0); a stone item summoned 1 block over it at 20 (no"
                + " motion, never picked up) and killed at 70.", x -> x.set(0, 0, 0, "minecraft:oak_pressure_plate"),
                (x, t) -> {
                    if (t == 20) x.cmd("summon item $f(0.5,1,0.5) {Item:{id:\"minecraft:stone\",count:1},PickupDelay:32767,"
                            + "Motion:[0.0,0.0,0.0]}");
                    if (t == 70) x.cmd("kill @e[type=item,x=$c,distance=..3]".replace("x=$c", "x=" + x.p(0, 0, 0).getX()
                            + ",y=" + x.p(0, 0, 0).getY() + ",z=" + x.p(0, 0, 0).getZ()));
                }));
        out.add(lane("observer", "An observer at (0,0,0) facing west (looking at (-1,0,0)), its back to the east; stone set at"
                + " (-1,0,0) by /setblock at 20, air at 70.", x -> x.set(0, 0, 0, "minecraft:observer[facing=west]"),
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:stone");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        out.add(lane("chest_by_hand", "A chest at (0,0,0) opened by Pat at 20 and closed (the screen closed) at 70.",
                x -> x.set(0, 0, 0, "minecraft:chest[facing=west]"),
                (x, t) -> {
                    if (t == 20) {
                        x.hand(null, 0);
                        x.useOn(0, 0, 0, Direction.UP);
                    }
                    if (t == 70) x.pat().closeContainer();
                }));
        out.add(lane("daylight_detector", "A daylight detector at (0,0,0); time set to 13000 at 20 and 1000 at 70.",
                x -> x.set(0, 0, 0, "minecraft:daylight_detector"),
                (x, t) -> {
                    if (t == 20) x.cmd("time set 13000");
                    if (t == 70) x.cmd("time set 1000");
                }));
        out.add(lane("redstone_torch", "A redstone torch on stone: stone (0,0,0), torch (0,1,0); a redstone block set at (-1,0,0)"
                + " at 20 (torch off), removed at 70.", x -> {
                    x.set(0, 0, 0, "minecraft:stone");
                    x.set(0, 1, 0, "minecraft:redstone_torch");
                },
                (x, t) -> {
                    if (t == 20) x.cmd("setblock $(-1,0,0) minecraft:redstone_block");
                    if (t == 70) x.cmd("setblock $(-1,0,0) minecraft:air");
                }));
        return out;
    }

    @GameTest(maxTicks = 400_000)
    public void changes(GameTestHelper helper) {
        B1184Probe.playCases(helper, "events-changes", lanes());
    }
}
