package dev.mcsupermods.runtime.client.emitter;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.RenderCalls;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.components.ItemComponents;
import dev.mcsupermods.runtime.events.ParticleSpecs;
import dev.mcsupermods.runtime.loader.EntityDefinition;
import dev.mcsupermods.runtime.loader.ItemDefinition;
import dev.mcsupermods.runtime.model.GeoMesh;
import dev.mcsupermods.runtime.model.GeoMeshReader;
import dev.mcsupermods.runtime.registry.MsmBowItem;
import dev.mcsupermods.runtime.registry.MsmCrossbowItem;
import dev.mcsupermods.runtime.registry.MsmEntityRegistrar;
import dev.mcsupermods.runtime.registry.MsmItem;
import dev.mcsupermods.runtime.registry.MsmMaceItem;
import dev.mcsupermods.runtime.registry.MsmThrownItem;
import dev.mcsupermods.runtime.registry.boat.MsmBoatItem;
import dev.mcsupermods.runtime.registry.inventory.MsmBundleItem;
import java.io.IOException;
import java.io.Reader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.util.RandomSource;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.phys.Vec3;

/**
 * Particle emitters on the client (ADR 0142 D8 as amended after the spike B1000, CS20): every client tick, for the
 * entities the client tracks, a project mob's {@code msm:particles}, the {@code msm:held_particles} of an item in any
 * living entity's hand, and the {@code trail} of a thrown project item, spawned through {@code ClientLevel.addParticle}
 * as vanilla spawns its own ambient mob particles: no packets, nothing on a dedicated server (limit CL8).
 *
 * <p>Where each spawns, before its {@code offset} (world axes) and a random point of its {@code spread} box:
 *
 * <ul>
 *   <li>a mob's emitters: at its {@code bone}'s rest place in the model (the runtime's own renderer only; the bone's
 *       animation is not followed), else, and with GeckoLib, the body centre;
 *   <li>held-item emitters: for a player at {@code Player.getRopeHoldPosition} (first person follows the camera, third
 *       person the body; B1000 CS20), mirrored for the off hand; for a project mob with {@code hands} at the hand bone's
 *       rest place, at the arm's end (the vanilla renderer) or the bone itself (GeckoLib); for any other living
 *       entity at a humanoid's hand height beside its body;
 *   <li>a trail: at the thrown item, each tick.
 * </ul>
 *
 * <p>A client spawns at most {@link EmitterMath#MAX_PER_TICK} emitter particles a tick; past that the nearest sources
 * to the camera go first. Named only from {@code MsmRuntimeClient}, so a dedicated server never loads it.
 */
public final class EmitterClient {
    /** Model pixels from a hand bone's pivot (a vanilla arm's shoulder) to where the item is held (B1006). */
    static final float ARM_LENGTH_PIXELS = 10f;
    /** A held item's height on an entity without hand bones, as a share of its height. */
    static final float HAND_HEIGHT = 0.42f;

    /** What a source is, for the counts the client GameTests read. */
    public enum Kind {
        MOB, HELD, TRAIL
    }

    /** One source's particles this tick. */
    private record Request(Kind kind, Entity entity, Vec3 anchor, ClientComponents.Emitter emitter, int count, double distance) {}

    /** The counts since start, and of the last tick (client GameTests). */
    public record Stats(long ticks, long requested, long spawned, int maxSpawnedInATick, int lastRequested, int lastSpawned,
            Map<Kind, Long> spawnedByKind, Map<Kind, Vec3> lastPlace) {}

    private static final RandomSource RANDOM = RandomSource.create();
    private static final Map<EntityType<?>, Optional<EntityDefinition>> MOBS = new IdentityHashMap<>();
    private static final Map<Item, Optional<ClientComponents.HeldParticles>> ITEMS = new IdentityHashMap<>();
    private static final Map<Identifier, Map<String, GeoMesh.Vec3>> PIVOTS = new HashMap<>();
    private static final Set<String> WARNED = new HashSet<>();

    private static long ticks;
    private static long requestedTotal;
    private static long spawnedTotal;
    private static int maxSpawned;
    private static int lastRequested;
    private static int lastSpawned;
    private static final Map<Kind, Long> BY_KIND = new EnumMap<>(Kind.class);
    private static final Map<Kind, Vec3> LAST_PLACE = new EnumMap<>(Kind.class);

    private EmitterClient() {}

    /** Called once from {@code MsmRuntimeClient.onInitializeClient}: starts the client tick. */
    public static void init() {
        ClientTickEvents.END_CLIENT_TICK.register(EmitterClient::tick);
    }

    /** The counts so far (client GameTests). */
    public static synchronized Stats stats() {
        return new Stats(ticks, requestedTotal, spawnedTotal, maxSpawned, lastRequested, lastSpawned, Map.copyOf(BY_KIND),
                Map.copyOf(LAST_PLACE));
    }

    static synchronized void tick(Minecraft mc) {
        ClientLevel level = mc.level;
        if (level == null || mc.isPaused()) {
            return;
        }
        Vec3 camera = RenderCalls.mainCamera(mc.gameRenderer).position();
        long time = level.getGameTime();
        List<Request> requests = new ArrayList<>();
        for (Entity entity : level.entitiesForRendering()) {
            collect(entity, time, camera, requests);
        }
        int asked = 0;
        for (Request r : requests) {
            asked += r.count();
        }
        if (asked > EmitterMath.MAX_PER_TICK) {
            requests.sort(Comparator.comparingDouble(Request::distance));
        }
        int[] wanted = new int[requests.size()];
        for (int i = 0; i < wanted.length; i++) {
            wanted[i] = requests.get(i).count();
        }
        int[] given = EmitterMath.allot(wanted, EmitterMath.MAX_PER_TICK);
        int spawned = 0;
        for (int i = 0; i < given.length; i++) {
            spawned += spawn(level, requests.get(i), given[i]);
        }
        ticks++;
        requestedTotal += asked;
        spawnedTotal += spawned;
        lastRequested = asked;
        lastSpawned = spawned;
        maxSpawned = Math.max(maxSpawned, spawned);
    }

    /** The requests of one entity this tick. */
    private static void collect(Entity entity, long time, Vec3 camera, List<Request> out) {
        if (entity.isRemoved() || entity instanceof LivingEntity dying && dying.isDeadOrDying()) {
            return; // a dying mob stays drawn for its fall, without its particles
        }
        if (entity instanceof Mob mob) {
            mobDefinition(mob).flatMap(def -> def.components().particles()).ifPresent(particles -> {
                Vec3 anchor = mobAnchor(mob, particles.bone());
                List<ClientComponents.Emitter> emitters = particles.emitters();
                for (int i = 0; i < emitters.size(); i++) {
                    ClientComponents.Emitter emitter = emitters.get(i);
                    if (active(mob, emitter.when())) {
                        add(out, Kind.MOB, entity, anchor, emitter, time, i, camera);
                    }
                }
            });
        }
        if (entity instanceof LivingEntity living) {
            for (InteractionHand hand : InteractionHand.values()) {
                Item item = living.getItemInHand(hand).getItem();
                Optional<ClientComponents.HeldParticles> held = heldParticles(item);
                if (held.isEmpty() || !inHand(held.get().hand(), hand)) {
                    continue;
                }
                Vec3 anchor = handPlace(living, hand);
                List<ClientComponents.Emitter> emitters = held.get().emitters();
                for (int i = 0; i < emitters.size(); i++) {
                    add(out, Kind.HELD, entity, anchor, emitters.get(i), time, 4 + hand.ordinal() * 2 + i, camera);
                }
            }
        }
        if (entity instanceof MsmThrownItem thrown) {
            thrown.throwable().flatMap(ItemComponents.Throwable::trail)
                    .ifPresent(trail -> add(out, Kind.TRAIL, entity, entity.position(), trail, time, 8, camera));
        }
    }

    private static void add(List<Request> out, Kind kind, Entity entity, Vec3 anchor, ClientComponents.Emitter emitter, long time,
            int index, Vec3 camera) {
        int count = EmitterMath.countAt(emitter.rate(), time + entity.getId() * 31L + index * 7L);
        if (count > 0) {
            out.add(new Request(kind, entity, anchor, emitter, count, anchor.distanceToSqr(camera)));
        }
    }

    /** Spawns {@code count} particles of one request; returns how many were spawned. */
    private static int spawn(ClientLevel level, Request request, int count) {
        if (count <= 0) {
            return 0;
        }
        ClientComponents.Emitter emitter = request.emitter();
        Optional<ParticleOptions> particle = ParticleSpecs.resolve(emitter.particle(), level.registryAccess(),
                typeId(request.entity()) + ": emitter");
        if (particle.isEmpty()) {
            return 0;
        }
        List<Float> offset = emitter.offset();
        List<Float> spread = emitter.spread();
        List<Float> motion = emitter.motion();
        double x0 = request.anchor().x + offset.get(0);
        double y0 = request.anchor().y + offset.get(1);
        double z0 = request.anchor().z + offset.get(2);
        for (int i = 0; i < count; i++) {
            double x = x0 + (RANDOM.nextDouble() * 2 - 1) * spread.get(0);
            double y = y0 + (RANDOM.nextDouble() * 2 - 1) * spread.get(1);
            double z = z0 + (RANDOM.nextDouble() * 2 - 1) * spread.get(2);
            level.addParticle(particle.get(), x, y, z, motion.get(0), motion.get(1), motion.get(2));
        }
        BY_KIND.merge(request.kind(), (long) count, Long::sum);
        LAST_PLACE.put(request.kind(), new Vec3(x0, y0, z0));
        return count;
    }

    private static String typeId(Entity entity) {
        return BuiltInRegistries.ENTITY_TYPE.getKey(entity.getType()).toString();
    }

    /** Whether a mob's emitter spawns now ({@code when}). */
    static boolean active(Mob mob, ClientComponents.EmitterWhen when) {
        return switch (when) {
            case ALWAYS -> true;
            case MOVING -> moving(mob);
            case STILL -> !moving(mob);
            case ANGRY -> mob.isAggressive();
            case IN_WATER -> mob.isInWater();
            case BURNING -> mob.isOnFire();
        };
    }

    private static boolean moving(Entity entity) {
        double dx = entity.getX() - entity.xo;
        double dy = entity.getY() - entity.yo;
        double dz = entity.getZ() - entity.zo;
        return dx * dx + dy * dy + dz * dz > 1.0E-4;
    }

    private static boolean inHand(ItemComponents.HeldHand wanted, InteractionHand hand) {
        return switch (wanted) {
            case EITHER -> true;
            case MAIN -> hand == InteractionHand.MAIN_HAND;
            case OFF -> hand == InteractionHand.OFF_HAND;
        };
    }

    // Definitions

    private static Optional<EntityDefinition> mobDefinition(Mob mob) {
        return MOBS.computeIfAbsent(mob.getType(), MsmEntityRegistrar::definition);
    }

    /** An item's {@code msm:held_particles}, for every runtime item class that carries a definition. */
    static Optional<ClientComponents.HeldParticles> heldParticles(Item item) {
        return ITEMS.computeIfAbsent(item, i -> itemDefinition(i).flatMap(def -> def.components().heldParticles()));
    }

    private static Optional<ItemDefinition> itemDefinition(Item item) {
        return switch (item) {
            case MsmItem i -> Optional.of(i.definition());
            case MsmBowItem i -> Optional.of(i.definition());
            case MsmCrossbowItem i -> Optional.of(i.definition());
            case MsmMaceItem i -> Optional.of(i.definition());
            case MsmBundleItem i -> Optional.of(i.definition());
            case MsmBoatItem i -> Optional.of(i.definition());
            default -> Optional.empty();
        };
    }

    // Places

    /** A mob's emitters' anchor: its bone's rest place with the runtime's own renderer, else the body centre. */
    private static Vec3 mobAnchor(Mob mob, Optional<String> bone) {
        if (bone.isPresent() && !MsmEntityRegistrar.geoTypes().contains(mob.getType())) {
            Optional<Vec3> at = bonePlace(mob, bone.get(), 0f);
            if (at.isPresent()) {
                return at.get();
            }
        }
        return mob.position().add(0, mob.getBbHeight() / 2.0, 0);
    }

    /** Where {@code living} holds the item of {@code hand}. */
    static Vec3 handPlace(LivingEntity living, InteractionHand hand) {
        if (living instanceof Player player) {
            Vec3 rope = player.getRopeHoldPosition(1f);
            if (hand == InteractionHand.MAIN_HAND) {
                return rope;
            }
            Vec3 d = rope.subtract(player.position());
            Minecraft mc = Minecraft.getInstance();
            float yaw = mc.player == player && !RenderCalls.mainCamera(mc.gameRenderer).isDetached() ? player.getYRot() : player.yBodyRot;
            double[] m = EmitterMath.mirror(d.x, d.y, d.z, yaw);
            return player.position().add(m[0], m[1], m[2]);
        }
        HumanoidArm arm = hand == InteractionHand.MAIN_HAND ? living.getMainArm() : living.getMainArm().getOpposite();
        if (living instanceof Mob mob) {
            Optional<EntityDefinition> def = mobDefinition(mob);
            Optional<String> boneName = def.flatMap(d -> d.components().animatedModel().hands())
                    .flatMap(h -> arm == HumanoidArm.RIGHT ? h.right() : h.left());
            if (boneName.isPresent()) {
                boolean geo = MsmEntityRegistrar.geoTypes().contains(mob.getType());
                Optional<Vec3> at = bonePlace(mob, boneName.get(), geo ? 0f : ARM_LENGTH_PIXELS);
                if (at.isPresent()) {
                    return at.get();
                }
            }
        }
        double side = living.getBbWidth() * 0.6;
        double[] p = EmitterMath.bodyPoint(arm == HumanoidArm.RIGHT ? side : -side, living.getBbHeight() * HAND_HEIGHT, 0.1,
                living.yBodyRot);
        return living.position().add(p[0], p[1], p[2]);
    }

    /**
     * The rest place of bone {@code name} of a project mob's model, {@code down} model pixels below its pivot; empty
     * when the model or the bone cannot be read (warned once).
     */
    private static Optional<Vec3> bonePlace(Mob mob, String name, float down) {
        Optional<EntityDefinition> def = mobDefinition(mob);
        if (def.isEmpty()) {
            return Optional.empty();
        }
        EntityComponents.AnimatedModel model = def.get().components().animatedModel();
        GeoMesh.Vec3 pivot = pivots(model.model()).get(name);
        if (pivot == null) {
            warnOnce(model.model() + "#" + name, "bone '" + name + "' is not in " + model.model() + "; its particles use the body centre");
            return Optional.empty();
        }
        double[] p = EmitterMath.modelPoint(pivot.x(), pivot.y() + down, pivot.z(), mob.yBodyRot, model.scale() * mob.getScale());
        return Optional.of(mob.position().add(p[0], p[1], p[2]));
    }

    /** Every bone's pivot of the geometry {@code model} ({@code ns:entity/x}), read once from the client's resources. */
    private static Map<String, GeoMesh.Vec3> pivots(Identifier model) {
        return PIVOTS.computeIfAbsent(model, id -> {
            Identifier file = id.withPath(p -> "geckolib/models/" + p + ".geo.json");
            Optional<Resource> resource = Minecraft.getInstance().getResourceManager().getResource(file);
            if (resource.isEmpty()) {
                return Map.of();
            }
            try (Reader reader = resource.get().openAsReader()) {
                Map<String, GeoMesh.Vec3> out = new HashMap<>();
                for (GeoMesh.Bone bone : GeoMeshReader.read(reader).bones()) {
                    out.putIfAbsent(bone.name(), bone.pivot());
                }
                return out;
            } catch (IOException | RuntimeException e) {
                warnOnce(file.toString(), "could not read " + file + " for its bones: " + e.getMessage());
                return Map.of();
            }
        });
    }

    private static void warnOnce(String key, String message) {
        if (WARNED.add(key)) {
            MsmRuntime.LOGGER.warn("[{}] emitters: {}", MsmRuntime.MOD_ID, message);
        }
    }
}
