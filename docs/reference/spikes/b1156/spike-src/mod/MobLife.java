package b1156;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.ItemAttributeModifiers;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.AABB;

/** TQ5: a mock player's hits on a project mob (and a vanilla zombie for reference); every item's attack damage. */
final class MobLife {
    static final BlockPos A = new BlockPos(3000, 120, 3000);

    static void items(MinecraftServer server, String file) {
        Map<String, Object> out = new LinkedHashMap<>();
        ServerPlayer pat = B1156Spike.pat();
        double base = pat == null ? Double.NaN : pat.getAttributeBaseValue(Attributes.ATTACK_DAMAGE);
        double speedBase = pat == null ? Double.NaN : pat.getAttributeBaseValue(Attributes.ATTACK_SPEED);
        out.put("playerAttackDamageBase", base);
        out.put("playerAttackSpeedBase", speedBase);
        Map<String, Object> items = new TreeMap<>();
        int total = 0;
        for (Item item : BuiltInRegistries.ITEM) {
            total++;
            ItemStack stack = item.getDefaultInstance();
            ItemAttributeModifiers mods = stack.getOrDefault(DataComponents.ATTRIBUTE_MODIFIERS, ItemAttributeModifiers.EMPTY);
            double dmg = mods.compute(Attributes.ATTACK_DAMAGE, 1.0, EquipmentSlot.MAINHAND);
            double spd = mods.compute(Attributes.ATTACK_SPEED, 4.0, EquipmentSlot.MAINHAND);
            if (dmg != 1.0 || spd != 4.0) {
                items.put(BuiltInRegistries.ITEM.getKey(item).toString(), B1156Spike.obj("damage", round(dmg), "attackSpeed", round(spd)));
            }
        }
        out.put("itemsCounted", total);
        out.put("itemsWithOwnDamageOrSpeed", items);
        B1156Spike.write(file, out);
    }

    static double round(double d) {
        return Math.round(d * 10000) / 10000.0;
    }

    // ---- the hits ----

    static final List<Map<String, Object>> LOG = new ArrayList<>();
    static final List<Runnable> STEPS = new ArrayList<>();
    static final List<Integer> DELAYS = new ArrayList<>();
    static int stepIndex;

    static void step(int delay, Runnable r) {
        DELAYS.add(delay);
        STEPS.add(r);
    }

    static void next() {
        if (stepIndex >= STEPS.size()) return;
        int i = stepIndex++;
        B1156Spike.after(DELAYS.get(i), () -> {
            try {
                STEPS.get(i).run();
            } catch (Throwable e) {
                B1156Spike.say("ERROR mobs step " + i + " " + e);
            }
            next();
        });
    }

    static LivingEntity mob;
    static LivingEntity mob2;

    static void mobs(MinecraftServer server, String file) {
        ServerLevel level = server.overworld();
        LOG.clear();
        STEPS.clear();
        DELAYS.clear();
        stepIndex = 0;
        for (int x = -6; x <= 6; x++) for (int z = -6; z <= 6; z++) {
            level.setBlock(A.offset(x, -1, z), Blocks.STONE.defaultBlockState(), 3);
            level.setBlock(A.offset(x, 5, z), Blocks.STONE.defaultBlockState(), 3);
            for (int y = 0; y <= 4; y++) level.setBlock(A.offset(x, y, z), Blocks.AIR.defaultBlockState(), 3);
        }
        ServerPlayer pat = B1156Spike.pat();
        pat.setGameMode(GameType.SURVIVAL);
        pat.teleportTo(level, A.getX() + 0.5, A.getY(), A.getZ() + 0.5, java.util.Set.of(), -90f, 0f, false);
        String[] mobs = {"msm_sample_creatures:archer", "minecraft:zombie"};
        String[] weapons = {"air", "msm_sample_mod:ruby_sword", "minecraft:iron_sword"};
        for (String m : mobs) {
            for (String w : weapons) {
                // S1: one charged hit, the trace for 30 ticks.
                step(1, () -> { kill(level); hold(w); });
                step(1, () -> mob = summon(m, 2));
                step(40, () -> hit(m, w, "single", mob));
                for (int t = 1; t <= 30; t++) {
                    final int tt = t;
                    step(1, () -> LOG.add(B1156Spike.obj("scenario", "single-trace", "mob", m, "weapon", w, "t", tt, "health", mob.getHealth(),
                            "hurtTime", mob.hurtTime, "invulnerableTime", mob.getInvulnerableTime(), "invulnerableField", field(mob, Entity.class, "invulnerableTime"), "deathTime", mob.deathTime,
                            "removed", mob.isRemoved())));
                }
                // S2: a second hit at 5, 10, 11 and 20 ticks after the first (fresh mob each, the player recharged).
                for (int gap : new int[] {1, 5, 9, 10, 11, 20}) {
                    step(1, () -> kill(level));
                    step(1, () -> mob = summon(m, 2));
                    step(40, () -> hit(m, w, "pair-" + gap + "-first", mob));
                    step(gap, () -> hit(m, w, "pair-" + gap + "-second", mob));
                }
                // S2b: a weak hit, then a stronger one while hurt (the hand then the iron sword at 5 ticks), and the reverse.
                if (w.equals("air")) {
                    step(1, () -> kill(level));
                    step(1, () -> mob = summon(m, 2));
                    step(40, () -> hit(m, "air", "weak-then-strong-first", mob));
                    step(1, () -> hold("minecraft:iron_sword"));
                    step(4, () -> hit(m, "minecraft:iron_sword", "weak-then-strong-second-at-5", mob));
                    step(1, () -> kill(level));
                    step(1, () -> mob = summon(m, 2));
                    step(40, () -> hit(m, "minecraft:iron_sword", "strong-then-weak-first", mob));
                    step(1, () -> hold("air"));
                    step(4, () -> hit(m, "air", "strong-then-weak-second-at-5", mob));
                    step(1, () -> hold(w));
                }
                // S3: cooldown: two fresh mobs, the second hit 2, 5 and 10 ticks after the first (charged) hit.
                for (int gap : new int[] {2, 5, 10, 13}) {
                    step(1, () -> kill(level));
                    step(1, () -> { mob = summon(m, 2); mob2 = summon(m, -2); });
                    step(40, () -> hit(m, w, "cooldown-" + gap + "-first", mob));
                    step(gap, () -> hit(m, w, "cooldown-" + gap + "-other-mob", mob2));
                }
                // S4: to death, a charged hit every 25 ticks, then each tick until removed.
                step(1, () -> kill(level));
                step(1, () -> mob = summon(m, 2));
                for (int k = 0; k < 25; k++) {
                    final int kk = k;
                    step(kk == 0 ? 40 : 25, () -> {
                        if (mob.getHealth() > 0 && !mob.isRemoved()) hit(m, w, "death-hit-" + kk, mob);
                    });
                    if (w.equals("air") && k > 22) break;
                }
            }
        }
        step(1, () -> {
            kill(level);
            B1156Spike.write(file, B1156Spike.obj("patId", pat.getId(), "log", LOG));
            B1156Spike.say("DONE mobs");
        });
        next();
    }

    static void hold(String item) {
        ServerPlayer pat = B1156Spike.pat();
        ItemStack s = item.equals("air") ? ItemStack.EMPTY
                : new ItemStack(BuiltInRegistries.ITEM.getValue(Identifier.parse(item)));
        pat.setItemSlot(EquipmentSlot.MAINHAND, s);
    }

    static LivingEntity summon(String id, int dx) {
        ServerLevel level = B1156Spike.SERVER.overworld();
        B1156Spike.cmd("summon " + id + " " + (A.getX() + dx + 0.5) + " " + A.getY() + " " + (A.getZ() + 0.5)
                + " {NoAI:1b,Tags:[\"b1156\"],PersistenceRequired:1b,attributes:[{id:\"minecraft:max_health\",base:20.0}],Health:20.0f}");
        LivingEntity found = null;
        for (Entity e : level.getEntities((Entity) null, new AABB(A).inflate(8), x -> x.entityTags().contains("b1156"))) {
            if (e instanceof LivingEntity le && Math.abs(e.getX() - (A.getX() + dx + 0.5)) < 0.01 && !e.isRemoved()) found = le;
        }
        if (found == null) B1156Spike.say("ERROR no mob " + id);
        return found;
    }

    static void kill(ServerLevel level) {
        for (Entity e : level.getEntities((Entity) null, new AABB(A).inflate(10), x -> !(x instanceof ServerPlayer))) e.discard();
    }

    static void hit(String m, String w, String scenario, LivingEntity target) {
        ServerPlayer pat = B1156Spike.pat();
        float before = target.getHealth();
        int hurt = target.hurtTime;
        int inv = target.getInvulnerableTime();
        float scale = pat.getAttackStrengthScale(0.5f);
        String held = BuiltInRegistries.ITEM.getKey(pat.getMainHandItem().getItem()).toString();
        pat.attack(target);
        if (scenario.startsWith("death-hit") && target.getHealth() <= 0) {
            final long hitTick = B1156Spike.serverTick;
            for (int t = 1; t <= 30; t++) {
                final int tt = t;
                B1156Spike.after(t, () -> LOG.add(B1156Spike.obj("scenario", "death-trace", "mob", m, "weapon", w, "tAfterKillingHit", tt,
                        "tickNow", B1156Spike.serverTick - hitTick, "health", target.getHealth(), "deathTime", target.deathTime,
                        "removed", target.isRemoved(), "removalReason", String.valueOf(target.getRemovalReason()), "alive", target.isAlive(),
                        "inLevel", B1156Spike.SERVER.overworld().getEntity(target.getId()) != null,
                        "items", B1156Spike.SERVER.overworld().getEntitiesOfClass(ItemEntity.class, new AABB(A).inflate(8)).size())));
            }
        }
        LOG.add(B1156Spike.obj("scenario", scenario, "mob", m, "weapon", w, "held", held, "tick", B1156Spike.serverTick,
                "healthBefore", before, "healthAfter", target.getHealth(), "dealt", before - target.getHealth(),
                "strengthScaleBefore", scale, "hurtTimeBefore", hurt, "invulnerableTimeBefore", inv,
                "hurtTimeAfter", target.hurtTime, "invulnerableTimeAfter", target.getInvulnerableTime(), "invulnerableFieldAfter", field(target, Entity.class, "invulnerableTime"), "lastHurtAfter", field(target, LivingEntity.class, "lastHurt"),
                "maxHealth", target.getMaxHealth(), "armor", target.getArmorValue()));
    }

    static Object field(Object e, Class<?> c, String name) {
        try {
            java.lang.reflect.Field f = c.getDeclaredField(name);
            f.setAccessible(true);
            return f.get(e);
        } catch (Throwable t) {
            return "n/a";
        }
    }
}
