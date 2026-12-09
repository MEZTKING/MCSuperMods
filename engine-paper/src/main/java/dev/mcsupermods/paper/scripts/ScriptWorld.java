package dev.mcsupermods.paper.scripts;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.GameRule;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.Registry;
import org.bukkit.SoundCategory;
import org.bukkit.SoundGroup;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.data.BlockData;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.bukkit.inventory.ItemStack;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * {@code World}: the members of the Rules profile over Paper's API by the spike's member map. Where the Fabric runtime's
 * weather and game rules are the server's, Paper's are each world's: both are read from the world asked (game rules from
 * the first world, the Overworld) and set on every world (B1096 PR7).
 */
final class ScriptWorld {
    private ScriptWorld() {}

    /** {@code explode}'s largest power, the Fabric runtime's. */
    static final double MAX_EXPLOSION_POWER = 10;
    /** {@code setWeather}'s longest duration in seconds. */
    static final int MAX_WEATHER_SECONDS = 1_000_000;
    /** {@code dropItem}'s most stacks per call. */
    static final int MAX_DROP_STACKS = 64;
    /** Particles of a block broken without drops (about what the game shows). */
    private static final int BREAK_PARTICLES = 32;

    static final ScriptType TYPE = ScriptType.of("World")
            .constant("dimension", World.class, (api, w) -> w.getKey().toString())
            .live("dayTime", World.class, (api, w) -> (double) Math.floorMod(w.getTime(), 24000L))
            .live("isRaining", World.class, (api, w) -> openSky(w) && w.hasStorm())
            .live("isThundering", World.class, (api, w) -> openSky(w) && w.hasStorm() && w.isThundering())
            .method("getBlock", 1, 1, World.class, (api, w, args) ->
                    ScriptPos.arg(args, 0, "pos").block(w).getBlockData().getAsString())
            .method("setBlock", 2, 2, World.class, (api, w, args) -> {
                Block block = ScriptPos.arg(args, 0, "pos").block(w);
                BlockData data;
                try {
                    data = Bukkit.createBlockData(ScriptValues.string(args, 1, "state"));
                } catch (IllegalArgumentException notAState) {
                    return false;
                }
                if (block.getBlockData().equals(data)) {
                    return false;
                }
                block.setBlockData(data, true);
                return true;
            })
            .method("breakBlock", 1, 2, World.class, (api, w, args) -> {
                Block block = ScriptPos.arg(args, 0, "pos").block(w);
                Scriptable options = ScriptValues.options(args, 1, "options");
                boolean drops = ScriptValues.booleanMember(options, "drops", true);
                if (block.getType().isAir()) {
                    return false;
                }
                if (drops) {
                    return block.breakNaturally(true, true);
                }
                // No one API call breaks a block with its effect and without drops (B1096 PR7): the effect by hand.
                Location middle = block.getLocation().add(0.5, 0.5, 0.5);
                BlockData data = block.getBlockData();
                SoundGroup sounds = block.getBlockSoundGroup();
                w.spawnParticle(Particle.BLOCK, middle, BREAK_PARTICLES, 0.25, 0.25, 0.25, 0.0, data);
                w.playSound(middle, sounds.getBreakSound(), SoundCategory.BLOCKS, (sounds.getVolume() + 1.0f) / 2.0f, sounds.getPitch() * 0.8f);
                block.setType(Material.AIR, true);
                return true;
            })
            .method("spawnParticle", 2, 3, World.class, (api, w, args) -> {
                Location at = ScriptPos.arg(args, 1, "pos").in(w);
                Scriptable options = ScriptValues.options(args, 2, "options");
                int count = (int) Math.max(1, Math.min(Integer.MAX_VALUE, ScriptValues.numberMember(options, "count", 1)));
                double spread = Math.max(0, ScriptValues.numberMember(options, "spread", 0));
                double speed = Math.max(0, ScriptValues.numberMember(options, "speed", 0));
                spawnParticle(w, args, at, count, spread, speed);
                return null;
            })
            .method("playSound", 2, 3, World.class, (api, w, args) -> {
                String sound = ScriptValues.id(ScriptValues.string(args, 0, "id"), "sound").toString();
                Location at = ScriptPos.arg(args, 1, "pos").in(w);
                float volume = (float) Math.max(0, ScriptValues.option(args, 2, "volume", 1));
                float pitch = (float) Math.max(0, ScriptValues.option(args, 2, "pitch", 1));
                w.playSound(at, sound, SoundCategory.BLOCKS, volume, pitch);
                return null;
            })
            .method("runCommand", 1, 2, World.class, (api, w, args) -> (double) ScriptCommands.inWorld(api.host(), w,
                    ScriptValues.present(args, 1) ? ScriptPos.arg(args, 1, "at") : null, ScriptValues.string(args, 0, "command")))
            .method("runFunction", 1, 2, World.class, (api, w, args) -> ScriptCommands.functionInWorld(w,
                    ScriptValues.present(args, 1) ? ScriptPos.arg(args, 1, "at") : null, ScriptValues.string(args, 0, "id")))
            .method("spawnEntity", 2, 2, World.class, (api, w, args) -> {
                String id = ScriptValues.string(args, 0, "id");
                Block block = ScriptPos.arg(args, 1, "pos").block(w);
                EntityType type = Registry.ENTITY_TYPE.get(ScriptValues.id(id, "entity type"));
                if (type == null || !type.isSpawnable()) {
                    return null;
                }
                // At the bottom centre of the block that contains the position, as /summon on block coordinates.
                Entity entity = w.spawnEntity(block.getLocation().add(0.5, 0, 0.5), type);
                return api.entity(entity);
            })
            .method("dropItem", 2, 2, World.class, (api, w, args) -> {
                Location at = ScriptPos.arg(args, 0, "pos").in(w);
                ScriptItems.Spec spec = ScriptItems.spec(args, 1);
                int max = Math.max(1, spec.item().getMaxStackSize());
                long stacks = (spec.count() + (long) max - 1) / max;
                if (stacks > MAX_DROP_STACKS) {
                    throw ScriptValues.rangeError("item.count is " + spec.count() + "; at most " + MAX_DROP_STACKS
                            + " stacks (" + (MAX_DROP_STACKS * max) + " of this item) are dropped per call");
                }
                for (int left = spec.count(); left > 0; left -= max) {
                    w.dropItem(at, new ItemStack(spec.item(), Math.min(left, max)));
                }
                return null;
            })
            .method("explode", 2, 3, World.class, (api, w, args) -> {
                Location at = ScriptPos.arg(args, 0, "pos").in(w);
                double power = ScriptValues.number(args, 1, "power");
                if (!(power >= 0 && power <= MAX_EXPLOSION_POWER)) {
                    throw ScriptValues.rangeError("power is " + ScriptRuntime.numberToString(power, 10) + "; it must be 0 to "
                            + (int) MAX_EXPLOSION_POWER);
                }
                Scriptable options = ScriptValues.options(args, 2, "options");
                boolean fire = ScriptValues.booleanMember(options, "fire", false);
                boolean breaks = ScriptValues.booleanMember(options, "breaksBlocks", true);
                w.createExplosion(at, (float) power, fire, breaks);
                return null;
            })
            .method("setWeather", 1, 2, World.class, (api, w, args) -> {
                String kind = ScriptValues.string(args, 0, "kind");
                if (!kind.equals("clear") && !kind.equals("rain") && !kind.equals("thunder")) {
                    throw ScriptRuntime.typeError("kind '" + kind + "' is not \"clear\", \"rain\" or \"thunder\"");
                }
                int ticks = 0;
                if (ScriptValues.present(args, 1)) {
                    double seconds = ScriptValues.number(args, 1, "seconds");
                    if (!(seconds > 0 && seconds <= MAX_WEATHER_SECONDS)) {
                        throw ScriptValues.rangeError("seconds is " + ScriptRuntime.numberToString(seconds, 10)
                                + "; it must be more than 0 and at most " + MAX_WEATHER_SECONDS);
                    }
                    ticks = (int) Math.max(1, Math.round(seconds * 20));
                }
                for (World world : Bukkit.getWorlds()) {
                    setWeather(world, kind, ticks);
                }
                return null;
            })
            .method("gameRule", 1, 1, World.class, (api, w, args) -> {
                String text = ScriptValues.string(args, 0, "game rule id");
                GameRule<?> rule = Registry.GAME_RULE.get(ScriptValues.id(text, "game rule id"));
                Object value = rule == null ? null : Bukkit.getWorlds().get(0).getGameRuleValue(rule);
                return value instanceof Number n ? (Object) n.doubleValue() : value instanceof Boolean ? value : null;
            })
            .method("setGameRule", 2, 2, World.class, (api, w, args) -> {
                String text = ScriptValues.string(args, 0, "game rule id");
                GameRule<?> rule = Registry.GAME_RULE.get(ScriptValues.id(text, "game rule id"));
                if (rule == null) {
                    throw ScriptRuntime.typeError("unknown game rule '" + text + "'");
                }
                setGameRule(rule, args[1]);
                return null;
            });

    /** Whether weather shows in {@code world}: sky light and no ceiling (the Overworld, not the Nether or the End). */
    static boolean openSky(World world) {
        return world.hasSkyLight() && !world.hasCeiling();
    }

    /** The weather of one world; without a length ({@code ticks} 0) the server picks one, as it does for itself. */
    private static void setWeather(World world, String kind, int ticks) {
        boolean clear = kind.equals("clear");
        boolean thunder = kind.equals("thunder");
        world.setStorm(!clear);
        world.setThundering(thunder);
        if (ticks > 0) {
            if (clear) {
                world.setClearWeatherDuration(ticks);
            } else {
                world.setWeatherDuration(ticks);
                if (thunder) {
                    world.setThunderDuration(ticks);
                }
            }
        }
    }

    /**
     * Sets {@code rule} on every world: a rule that is on or off takes {@code true} or {@code false}, a number rule a
     * finite number, rounded down; any other value is a TypeError. The server keeps a number within the rule's range.
     */
    @SuppressWarnings("unchecked")
    private static void setGameRule(GameRule<?> rule, Object value) {
        Object set;
        if (rule.getType() == Boolean.class) {
            if (!(value instanceof Boolean)) {
                throw ScriptRuntime.typeError("game rule " + rule.getKey() + " takes true or false");
            }
            set = value;
        } else if (rule.getType() == Integer.class) {
            if (!(value instanceof Number n) || !Double.isFinite(n.doubleValue())) {
                throw ScriptRuntime.typeError("game rule " + rule.getKey() + " takes a whole number");
            }
            set = (int) Math.max(Integer.MIN_VALUE, Math.min(Integer.MAX_VALUE, Math.floor(n.doubleValue())));
        } else {
            throw ScriptRuntime.typeError("game rule " + rule.getKey() + " holds neither true or false nor a whole number");
        }
        for (World world : Bukkit.getWorlds()) {
            world.setGameRule((GameRule<Object>) rule, set);
        }
    }

    /**
     * {@code spawnParticle}: a particle type id without options, or a vanilla particle options object such as
     * {@code { type: "minecraft:dust", color: [1, 0.5, 0], scale: 1.5 }}, read by {@link ParticleOptions}. A particle
     * whose options the API gives no data type for is a {@code TypeError} naming it.
     */
    private static void spawnParticle(World w, Object[] args, Location at, int count, double spread, double speed) {
        JsonObject options = null;
        String id;
        if (ScriptValues.present(args, 0) && args[0] instanceof Scriptable object && !(args[0] instanceof Function)
                && !(args[0] instanceof CharSequence)) {
            JsonElement json = ScriptJson.fromScript(object);
            if (!json.isJsonObject() || !json.getAsJsonObject().has("type") || !json.getAsJsonObject().get("type").isJsonPrimitive()) {
                throw ScriptRuntime.typeError("particle must be a particle type id or an options object with a type");
            }
            options = json.getAsJsonObject();
            id = options.get("type").getAsString();
        } else {
            id = ScriptValues.string(args, 0, "particle");
        }
        Particle particle = Registry.PARTICLE_TYPE.get(ScriptValues.id(id, "particle type"));
        if (particle == null) {
            throw ScriptRuntime.typeError("unknown particle type '" + id + "'");
        }
        Object data;
        try {
            data = ParticleOptions.data(particle, id, options == null ? new JsonObject() : options, "a Paper server's script host");
        } catch (ParticleOptions.Unreadable e) {
            throw ScriptRuntime.typeError(e.getMessage());
        }
        if (data == null) {
            w.spawnParticle(particle, at, count, spread, spread, spread, speed);
        } else {
            w.spawnParticle(particle, at, count, spread, spread, spread, speed, data);
        }
    }
}
