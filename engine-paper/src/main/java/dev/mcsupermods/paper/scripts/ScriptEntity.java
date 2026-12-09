package dev.mcsupermods.paper.scripts;

import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import org.bukkit.Bukkit;
import org.bukkit.FluidCollisionMode;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.attribute.Attributable;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Damageable;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.EntityEquipment;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.RayTraceResult;
import org.bukkit.util.Vector;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * {@code Entity}: the members of the Rules profile over Paper's API, each by its row of the spike's member map
 * ({@code docs/reference/spikes/b1096/results/member-map.json}). Entities are held by id ({@link EntityHandle}).
 */
final class ScriptEntity {
    private ScriptEntity() {}

    /** The longest ray of {@code raycast}, the Fabric runtime's. */
    static final double MAX_RAY_DISTANCE = 128;

    static final ScriptType TYPE = ScriptType.of("Entity")
            .constant("type", Entity.class, (api, e) -> e.getType().getKey().toString())
            .constant("uuid", Entity.class, (api, e) -> e.getUniqueId().toString())
            .live("pos", Entity.class, (api, e) -> api.pos(ScriptPos.of(e.getLocation())))
            .live("world", Entity.class, (api, e) -> api.world(e.getWorld()))
            .live("health", Entity.class, (api, e) -> e instanceof Damageable d ? d.getHealth() : 0.0)
            .live("maxHealth", Entity.class, (api, e) -> maxHealth(e))
            .live("isAlive", Entity.class, (api, e) -> e.isValid() && !e.isDead())
            .constant("isPlayer", Entity.class, (api, e) -> e instanceof Player)
            .live("name", Entity.class, (api, e) -> e.getName())
            .live("look", Entity.class, (api, e) -> api.pos(ScriptPos.of(e.getLocation().getDirection())))
            .live("data", Entity.class, (api, e) -> api.entityData(e))
            .live("vehicle", Entity.class, (api, e) -> e.getVehicle() == null ? null : api.entity(e.getVehicle()))
            .method("setVelocity", 3, 3, Entity.class, (api, e, args) -> {
                e.setVelocity(new Vector(ScriptValues.number(args, 0, "x"), ScriptValues.number(args, 1, "y"),
                        ScriptValues.number(args, 2, "z")));
                return null;
            })
            .method("damage", 1, 2, Entity.class, (api, e, args) -> {
                double amount = ScriptValues.number(args, 0, "amount");
                Scriptable options = ScriptValues.options(args, 1, "options");
                DamageSource source = options == null ? null : damageSource(options);
                if (amount > 0 && e instanceof Damageable d && e.isValid()) {
                    if (source == null) {
                        d.damage(amount);
                    } else {
                        d.damage(amount, source);
                    }
                }
                return null;
            })
            .method("heal", 1, 1, Entity.class, (api, e, args) -> {
                double amount = ScriptValues.number(args, 0, "amount");
                if (e instanceof LivingEntity l && amount > 0 && e.isValid()) {
                    l.heal(amount);
                }
                return null;
            })
            .method("remove", 0, 0, Entity.class, (api, e, args) -> {
                if (e instanceof Player) {
                    throw ScriptRuntime.typeError("a player cannot be removed");
                }
                e.remove();
                return null;
            })
            .method("teleport", 1, 2, Entity.class, (api, e, args) -> {
                ScriptPos pos = ScriptPos.arg(args, 0, "pos");
                Scriptable options = ScriptValues.options(args, 1, "options");
                World target = e.getWorld();
                String dimension = ScriptValues.stringMember(options, "dimension", null);
                if (dimension != null) {
                    target = Bukkit.getWorld(ScriptValues.id(dimension, "dimension"));
                    if (target == null) {
                        throw ScriptRuntime.typeError("unknown dimension '" + dimension + "'");
                    }
                }
                Location now = e.getLocation();
                float yaw = (float) ScriptValues.numberMember(options, "yaw", now.getYaw());
                float pitch = (float) Math.clamp(ScriptValues.numberMember(options, "pitch", now.getPitch()), -90.0, 90.0);
                e.teleport(new Location(target, pos.x(), pos.y(), pos.z(), yaw, pitch));
                return null;
            })
            .method("addEffect", 2, 3, Entity.class, (api, e, args) -> {
                PotionEffectType effect = effect(ScriptValues.string(args, 0, "id"));
                int ticks = (int) Math.max(1, Math.min(Integer.MAX_VALUE, ScriptValues.number(args, 1, "ticks")));
                int amplifier = (int) Math.clamp(ScriptValues.number(args, 2, "amplifier", 0), 0, 255);
                if (e instanceof LivingEntity l) {
                    // Not ambient, with particles and its icon, as the game's own effects and the Fabric runtime's; the
                    // API's three-argument form would make it ambient (a beacon's faint particles).
                    l.addPotionEffect(new PotionEffect(effect, ticks, amplifier, false, true, true));
                }
                return null;
            })
            .method("removeEffect", 1, 1, Entity.class, (api, e, args) -> {
                PotionEffectType effect = effect(ScriptValues.string(args, 0, "id"));
                if (!(e instanceof LivingEntity l) || !l.hasPotionEffect(effect)) {
                    return false;
                }
                l.removePotionEffect(effect);
                return true;
            })
            .method("asPlayer", 0, 0, Entity.class, (api, e, args) -> e instanceof Player ? api.entity(e) : null)
            .method("runCommand", 1, 1, Entity.class, (api, e, args) ->
                    (double) ScriptCommands.asEntity(api.host(), e, ScriptValues.string(args, 0, "command")))
            .method("runFunction", 1, 1, Entity.class, (api, e, args) ->
                    ScriptCommands.functionAsEntity(e, ScriptValues.string(args, 0, "id")))
            .method("equipment", 1, 1, Entity.class, (api, e, args) -> {
                EquipmentSlot slot = ScriptItems.equipmentSlot(args, 0);
                EntityEquipment equipment = e instanceof LivingEntity l ? l.getEquipment() : null;
                if (equipment == null) {
                    return null;
                }
                try {
                    return api.item(ItemRef.of(equipment.getItem(slot)));
                } catch (IllegalArgumentException noSuchSlot) {
                    // A mob without that slot holds nothing in it.
                    return null;
                }
            })
            .method("raycast", 1, 2, Entity.class, (api, e, args) -> raycast(api, e, args))
            .method("ride", 1, 1, Entity.class, (api, e, args) -> ride(e, ScriptValues.entity(args[0], "entity")))
            .method("dismount", 0, 0, Entity.class, (api, e, args) -> e.isInsideVehicle() && e.leaveVehicle());

    private static double maxHealth(Entity e) {
        AttributeInstance max = e instanceof Attributable a ? a.getAttribute(Attribute.MAX_HEALTH) : null;
        return max == null ? 0.0 : max.getValue();
    }

    /**
     * {@code Entity.ride(vehicle)}: refused outright (false) for riding itself, riding something that rides it (directly
     * or further up), riding in another world, a removed entity, and riding a player, as on the Fabric runtime. An entity
     * already on {@code vehicle} answers true. Otherwise the server decides ({@code Entity.addPassenger}).
     */
    static boolean ride(Entity e, Entity vehicle) {
        if (vehicle == e || !e.isValid() || !vehicle.isValid() || !e.getWorld().equals(vehicle.getWorld())
                || vehicle instanceof Player) {
            return false;
        }
        for (Entity up = vehicle.getVehicle(); up != null; up = up.getVehicle()) {
            if (up == e) {
                return false;
            }
        }
        if (vehicle.equals(e.getVehicle())) {
            return true;
        }
        return vehicle.addPassenger(e) && vehicle.equals(e.getVehicle());
    }

    /**
     * {@code Entity.raycast(maxDistance)}: from the eyes along the look, the first block (plants and other blocks one
     * walks through count, fluids do not) or living entity, never the entity itself or a spectator. A distance under 0
     * or over {@value #MAX_RAY_DISTANCE} is a {@code RangeError}.
     */
    private static Object raycast(ScriptApi api, Entity e, Object[] args) {
        double max = ScriptValues.number(args, 0, "maxDistance");
        if (max < 0 || max > MAX_RAY_DISTANCE) {
            throw ScriptValues.rangeError("maxDistance " + ScriptRuntime.numberToString(max, 10) + " is not 0 to "
                    + (int) MAX_RAY_DISTANCE);
        }
        ScriptValues.options(args, 1, "options");
        Location eye = e instanceof LivingEntity l ? l.getEyeLocation() : e.getLocation();
        Vector direction = eye.getDirection();
        if (max == 0 || direction.lengthSquared() < 1.0E-12) {
            return null;
        }
        RayTraceResult hit = e.getWorld().rayTrace(eye, direction, max, FluidCollisionMode.NEVER, false, 0.0,
                other -> other instanceof LivingEntity && other != e && other.isValid() && !other.isDead()
                        && !(other instanceof Player p && p.getGameMode() == GameMode.SPECTATOR));
        return hit == null ? null : api.rayHit(ScriptPos.of(hit.getHitPosition()));
    }

    /**
     * The damage source of {@code damage(amount, options)}: {@code type} (default {@code minecraft:generic}; an unknown
     * type is a script type error), {@code attacker} the causing entity and {@code direct} the entity that hit
     * ({@code attacker} when not given), so a player attacker gives kill credit.
     */
    private static DamageSource damageSource(Scriptable options) {
        String typeId = ScriptValues.stringMember(options, "type", "minecraft:generic");
        DamageType type = RegistryAccess.registryAccess().getRegistry(RegistryKey.DAMAGE_TYPE).get(ScriptValues.id(typeId, "damage type"));
        if (type == null) {
            throw ScriptRuntime.typeError("unknown damage type '" + typeId + "'");
        }
        Object attackerValue = ScriptValues.member(options, "attacker");
        Object directValue = ScriptValues.member(options, "direct");
        Entity attacker = attackerValue == null ? null : ScriptValues.entity(attackerValue, "options.attacker");
        Entity direct = directValue == null ? attacker : ScriptValues.entity(directValue, "options.direct");
        DamageSource.Builder builder = DamageSource.builder(type);
        if (direct != null) {
            builder.withDirectEntity(direct);
        }
        if (attacker != null) {
            builder.withCausingEntity(attacker);
        }
        return builder.build();
    }

    /** A mob effect by id; an unknown id is a script type error. */
    static PotionEffectType effect(String id) {
        PotionEffectType effect = RegistryAccess.registryAccess().getRegistry(RegistryKey.MOB_EFFECT).get(ScriptValues.id(id, "effect id"));
        if (effect == null) {
            throw ScriptRuntime.typeError("unknown effect '" + id + "'");
        }
        return effect;
    }
}
