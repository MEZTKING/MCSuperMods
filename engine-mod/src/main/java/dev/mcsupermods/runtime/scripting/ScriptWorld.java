package dev.mcsupermods.runtime.scripting;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.serialization.DataResult;
import java.util.List;
import java.util.Optional;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;
import net.minecraft.util.valueproviders.IntProvider;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gamerules.GameRule;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.ScriptRuntime;
import org.mozilla.javascript.Scriptable;

/**
 * {@code World} (ADR 0032 D2) over a {@link ServerLevel}; {@code getContainer} (script API 1.2, ADR 0076 D5) gives a
 * {@link ScriptContainer}; {@code spawnParticle} takes particle options objects, {@code motion} and {@code force} (script
 * API 1.3, ADR 0080 D5); script API 1.4 (ADR 0082 D5) adds {@code dayTime}, {@code isRaining}, {@code isThundering},
 * {@code breakBlock}, {@code dropItem}, {@code explode} and {@code setWeather}; script API 1.6 (ADR 0096 D4) adds
 * {@code itemsNear} ({@link DroppedItemHandle}); script API 1.7 (ADR 0111 D5) adds {@code gameRule} and {@code setGameRule}
 * (the server's rules, any rule of the {@code game_rule} registry: vanilla's, a project's, another mod's); script API 1.9
 * (ADR 0142 D12) adds {@code playBlockAnimation} ({@link ScriptServices#playBlockAnimation}). Weather is the server's
 * ({@code MinecraftServer.getWeatherData()}), shown only in dimensions with an open sky. Commands and functions run as the server with permission
 * level 2 (as {@code run_function} actions do) and suppressed output, at the world spawn point with no {@code @s}, or
 * at the optional {@code at} position (ADR 0058 D2). {@code Entity.runCommand} and {@code Entity.runFunction} share
 * {@link #runCommand} and {@link #runFunction}.
 */
final class ScriptWorld {
    private ScriptWorld() {}

    /** {@code explode}'s highest power (script API 1.4, ADR 0082 D5; the Rules cap). */
    static final int MAX_EXPLOSION_POWER = 10;
    /** {@code setWeather}'s longest duration in seconds. */
    static final int MAX_WEATHER_SECONDS = 1_000_000;
    /** {@code dropItem}'s most stacks per call. */
    static final int MAX_DROP_STACKS = 64;

    static final ScriptType TYPE = ScriptType.of("World")
            .constant("dimension", ServerLevel.class, (api, l) -> l.dimension().identifier().toString())
            .live("time", ServerLevel.class, (api, l) -> (double) l.getGameTime())
            .live("dayTime", ServerLevel.class, (api, l) -> (double) dayTime(l))
            .live("isRaining", ServerLevel.class, (api, l) -> openSky(l) && l.getServer().getWeatherData().isRaining())
            .live("isThundering", ServerLevel.class, (api, l) -> openSky(l) && l.getServer().getWeatherData().isRaining()
                    && l.getServer().getWeatherData().isThundering())
            .method("getBlock", 1, 1, ServerLevel.class, (api, l, args) ->
                    BlockStateParser.serialize(l.getBlockState(ScriptPos.arg(args, 0, "pos").block())))
            .method("setBlock", 2, 2, ServerLevel.class, (api, l, args) -> {
                ScriptPos pos = ScriptPos.arg(args, 0, "pos");
                Optional<BlockState> state = ScriptServices.get().parseState(ScriptValues.string(args, 1, "state"));
                return state.isPresent() && l.setBlockAndUpdate(pos.block(), state.get());
            })
            .method("breakBlock", 1, 2, ServerLevel.class, (api, l, args) -> {
                ScriptPos pos = ScriptPos.arg(args, 0, "pos");
                Scriptable options = ScriptValues.options(args, 1, "options");
                return l.destroyBlock(pos.block(), ScriptValues.booleanMember(options, "drops", true));
            })
            .method("spawnParticle", 2, 3, ServerLevel.class, (api, l, args) -> {
                ParticleOptions particle = particle(l, args);
                Vec3 at = ScriptPos.arg(args, 1, "pos").vec();
                Scriptable options = ScriptValues.options(args, 2, "options");
                Optional<Vec3> motion = motion(ScriptValues.member(options, "motion"));
                int count = (int) Math.max(1, ScriptValues.numberMember(options, "count", 1));
                int max = ScriptServices.get().maxParticleCount();
                if (motion.isPresent() && count > max) {
                    throw ScriptValues.rangeError("options.count is " + count + "; with options.motion at most "
                            + max + " particles are sent per call");
                }
                double spread = Math.max(0, ScriptValues.numberMember(options, "spread", 0));
                double speed = Math.max(0, ScriptValues.numberMember(options, "speed", 0));
                boolean force = ScriptValues.booleanMember(options, "force", false);
                ScriptServices.get().sendParticles(l, particle, at, count, spread, speed, motion, force);
                return null;
            })
            .method("playSound", 2, 3, ServerLevel.class, (api, l, args) -> {
                SoundEvent sound = ScriptValues.entry(BuiltInRegistries.SOUND_EVENT, ScriptValues.string(args, 0, "id"), "sound");
                Vec3 at = ScriptPos.arg(args, 1, "pos").vec();
                float volume = (float) Math.max(0, ScriptValues.option(args, 2, "volume", 1));
                float pitch = (float) Math.max(0, ScriptValues.option(args, 2, "pitch", 1));
                l.playSound(null, at.x, at.y, at.z, sound, SoundSource.BLOCKS, volume, pitch);
                return null;
            })
            .method("runCommand", 1, 2, ServerLevel.class, (api, l, args) ->
                    runCommand(source(l, args, 1), ScriptValues.string(args, 0, "command")))
            .method("runFunction", 1, 2, ServerLevel.class, (api, l, args) ->
                    runFunction(source(l, args, 1), ScriptValues.string(args, 0, "id")))
            .method("spawnEntity", 2, 2, ServerLevel.class, (api, l, args) -> {
                String id = ScriptValues.string(args, 0, "id");
                ScriptPos pos = ScriptPos.arg(args, 1, "pos");
                Optional<EntityType<?>> type = BuiltInRegistries.ENTITY_TYPE.getOptional(ScriptValues.id(id, "entity type"));
                if (type.isEmpty()) {
                    return null;
                }
                // Spawned at the bottom centre of the block that contains the position, as /summon on block coordinates.
                Entity entity = type.get().spawn(l, pos.block(), EntitySpawnReason.COMMAND);
                return entity == null ? null : api.entity(entity);
            })
            .method("dropItem", 2, 2, ServerLevel.class, (api, l, args) -> {
                Vec3 at = ScriptPos.arg(args, 0, "pos").vec();
                ItemStack stack = ScriptItems.spec(api, args, 1);
                int max = stack.getMaxStackSize();
                long stacks = (stack.getCount() + (long) max - 1) / max;
                if (stacks > MAX_DROP_STACKS) {
                    throw ScriptValues.rangeError("item.count is " + stack.getCount() + "; at most " + MAX_DROP_STACKS
                            + " stacks (" + (MAX_DROP_STACKS * max) + " of this item) are dropped per call");
                }
                for (int left = stack.getCount(); left > 0; left -= max) {
                    ItemEntity entity = new ItemEntity(l, at.x, at.y, at.z, stack.copyWithCount(Math.min(left, max)));
                    entity.setDefaultPickUpDelay();
                    l.addFreshEntity(entity);
                }
                return null;
            })
            .method("entitiesNear", 2, 2, ServerLevel.class, (api, l, args) -> {
                Vec3 at = ScriptPos.arg(args, 0, "pos").vec();
                double radius = Math.max(0, ScriptValues.number(args, 1, "radius"));
                List<LivingEntity> found = l.getEntitiesOfClass(LivingEntity.class, AABB.ofSize(at, radius * 2, radius * 2, radius * 2),
                        e -> e.position().distanceToSqr(at) <= radius * radius);
                return api.array(found.stream().map(api::entity).toArray());
            })
            .method("itemsNear", 2, 2, ServerLevel.class, (api, l, args) -> {
                Vec3 at = ScriptPos.arg(args, 0, "pos").vec();
                double radius = Math.max(0, ScriptValues.number(args, 1, "radius"));
                List<ItemEntity> found = l.getEntitiesOfClass(ItemEntity.class, AABB.ofSize(at, radius * 2, radius * 2, radius * 2),
                        e -> e.isAlive() && e.position().distanceToSqr(at) <= radius * radius);
                return api.array(found.stream().map(api::droppedItem).toArray());
            })
            .method("raycast", 3, 4, ServerLevel.class, (api, l, args) -> ScriptRaycast.cast(api, l,
                    ScriptPos.arg(args, 0, "from").vec(), ScriptPos.arg(args, 1, "direction").vec(), args, 2, null))
            .method("getContainer", 1, 1, ServerLevel.class, (api, l, args) -> {
                ScriptContainer container = ScriptContainer.at(l, ScriptPos.arg(args, 0, "pos").block());
                return container == null ? null : api.container(container);
            })
            .method("explode", 2, 3, ServerLevel.class, (api, l, args) -> {
                Vec3 at = ScriptPos.arg(args, 0, "pos").vec();
                double power = ScriptValues.number(args, 1, "power");
                if (!(power >= 0 && power <= MAX_EXPLOSION_POWER)) {
                    throw ScriptValues.rangeError("power is " + ScriptRuntime.numberToString(power, 10) + "; it must be 0 to "
                            + MAX_EXPLOSION_POWER);
                }
                Scriptable options = ScriptValues.options(args, 2, "options");
                boolean fire = ScriptValues.booleanMember(options, "fire", false);
                boolean breaks = ScriptValues.booleanMember(options, "breaksBlocks", true);
                l.explode(null, at.x, at.y, at.z, (float) power, fire,
                        breaks ? Level.ExplosionInteraction.BLOCK : Level.ExplosionInteraction.NONE);
                return null;
            })
            .method("setWeather", 1, 2, ServerLevel.class, (api, l, args) -> {
                String kind = ScriptValues.string(args, 0, "kind");
                if (!kind.equals("clear") && !kind.equals("rain") && !kind.equals("thunder")) {
                    throw ScriptRuntime.typeError("kind '" + kind + "' is not \"clear\", \"rain\" or \"thunder\"");
                }
                int ticks;
                if (ScriptValues.present(args, 1)) {
                    double seconds = ScriptValues.number(args, 1, "seconds");
                    if (!(seconds > 0 && seconds <= MAX_WEATHER_SECONDS)) {
                        throw ScriptValues.rangeError("seconds is " + ScriptRuntime.numberToString(seconds, 10)
                                + "; it must be more than 0 and at most " + MAX_WEATHER_SECONDS);
                    }
                    ticks = (int) Math.max(1, Math.round(seconds * 20));
                } else {
                    IntProvider length = switch (kind) {
                        case "clear" -> ServerLevel.RAIN_DELAY;
                        case "rain" -> ServerLevel.RAIN_DURATION;
                        default -> ServerLevel.THUNDER_DURATION;
                    };
                    ticks = length.sample(l.getRandom());
                }
                boolean clear = kind.equals("clear");
                l.getServer().setWeatherParameters(clear ? ticks : 0, clear ? 0 : ticks, !clear, kind.equals("thunder"));
                return null;
            })
            // Script API 1.7 (ADR 0111 D5): game rules, the server's (every world shares them).
            .method("gameRule", 1, 1, ServerLevel.class, (api, l, args) -> {
                String text = ScriptValues.string(args, 0, "game rule id");
                GameRule<?> rule = BuiltInRegistries.GAME_RULE.getValue(ScriptValues.id(text, "game rule id"));
                return rule == null ? null : l.getServer().getGameRules().get(rule);
            })
            .method("setGameRule", 2, 2, ServerLevel.class, (api, l, args) -> {
                setGameRule(l.getServer(), gameRule(args), args[1]);
                return null;
            })
            // Script API 1.9 (ADR 0142 D12): a block's display model (msm:display) plays an animation once.
            .method("playBlockAnimation", 2, 2, ServerLevel.class, (api, l, args) -> ScriptServices.get()
                    .playBlockAnimation(l, ScriptPos.arg(args, 0, "pos").block(), ScriptValues.string(args, 1, "name")));

    /** The game rule a {@code gameRule} or {@code setGameRule} call names; an invalid or unknown id is a TypeError. */
    static GameRule<?> gameRule(Object[] args) {
        String text = ScriptValues.string(args, 0, "game rule id");
        GameRule<?> rule = BuiltInRegistries.GAME_RULE.getValue(ScriptValues.id(text, "game rule id"));
        if (rule == null) {
            throw ScriptRuntime.typeError("unknown game rule '" + text + "'");
        }
        return rule;
    }

    /**
     * Sets {@code rule} as {@code /gamerule} does (saved with the world, Fabric's change callbacks run): a boolean rule
     * takes {@code true} or {@code false}, a whole-number rule a finite number, rounded down and kept within the rule's
     * range; any other value is a TypeError.
     */
    @SuppressWarnings("unchecked")
    static void setGameRule(MinecraftServer server, GameRule<?> rule, Object value) {
        if (rule.valueClass() == Boolean.class) {
            if (!(value instanceof Boolean b)) {
                throw ScriptRuntime.typeError("game rule " + rule.id() + " takes true or false");
            }
            server.getGameRules().set((GameRule<Boolean>) rule, b, server);
            return;
        }
        if (rule.valueClass() == Integer.class) {
            if (!(value instanceof Number n) || !Double.isFinite(n.doubleValue())) {
                throw ScriptRuntime.typeError("game rule " + rule.id() + " takes a whole number");
            }
            GameRule<Integer> integer = (GameRule<Integer>) rule;
            server.getGameRules().set(integer, withinRange(integer, Math.floor(n.doubleValue())), server);
            return;
        }
        throw ScriptRuntime.typeError("game rule " + rule.id() + " holds neither true or false nor a whole number");
    }

    /**
     * {@code value} kept within {@code rule}'s range. 26.3: the rule's argument is Brigadier's
     * {@link IntegerArgumentType}, which holds the range. 26.4 (the release): it is the game's own whole-number argument,
     * so the bound is found by asking the rule which values it takes ({@code GameRule.deserialize}, as {@code /gamerule}
     * reads one), between its default (always taken) and {@code value} (B1211).
     */
    static int withinRange(GameRule<Integer> rule, double value) {
        long wanted = (long) Math.max(Integer.MIN_VALUE, Math.min(Integer.MAX_VALUE, value));
        if (rule.argument() instanceof IntegerArgumentType range) {
            return (int) Math.max(range.getMinimum(), Math.min(range.getMaximum(), wanted));
        }
        if (takes(rule, wanted)) {
            return (int) wanted;
        }
        long taken = rule.defaultValue();
        long refused = wanted;
        while (Math.abs(refused - taken) > 1) {
            long mid = taken + (refused - taken) / 2;
            if (takes(rule, mid)) {
                taken = mid;
            } else {
                refused = mid;
            }
        }
        return (int) taken;
    }

    private static boolean takes(GameRule<Integer> rule, long value) {
        return rule.deserialize(Long.toString(value)).isSuccess();
    }

    /**
     * {@code dayTime} (script API 1.4): the dimension's own clock, or the Overworld's when its type names no clock,
     * as ticks 0 to 23999.
     */
    static long dayTime(ServerLevel level) {
        long ticks = level.dimensionType().defaultClock().isPresent() ? level.getDefaultClockTime() : level.getOverworldClockTime();
        return Math.floorMod(ticks, 24000L);
    }

    /** Whether weather shows in {@code level}: sky light and no ceiling (the Overworld, not the Nether or the End). */
    static boolean openSky(ServerLevel level) {
        return level.dimensionType().hasSkyLight() && !level.dimensionType().hasCeiling();
    }

    /**
     * The {@code particle} argument of {@code spawnParticle} (script API 1.3, ADR 0080 D5): a particle type id without
     * options, or a vanilla options object such as {@code { type: "minecraft:dust", color: [1, 0.5, 0], scale: 1.5 }},
     * converted to JSON and decoded as a {@code spawn_particle} action's object is. Anything that does not decode is a
     * {@code TypeError} naming the problem.
     */
    private static ParticleOptions particle(ServerLevel level, Object[] args) {
        DataResult<ParticleOptions> decoded;
        if (ScriptValues.present(args, 0) && args[0] instanceof Scriptable object && !(args[0] instanceof Function)
                && !(args[0] instanceof CharSequence)) {
            decoded = ScriptServices.get().particle(level, ScriptJson.fromScript(object));
        } else {
            String id = ScriptValues.string(args, 0, "particle");
            ScriptValues.entry(BuiltInRegistries.PARTICLE_TYPE, id, "particle type");
            decoded = ScriptServices.get().particle(level, ScriptValues.id(id, "particle type"));
        }
        if (decoded.isError()) {
            throw ScriptRuntime.typeError(decoded.error().map(DataResult.Error::message).orElse("particle"));
        }
        return decoded.getOrThrow();
    }

    /** {@code options.motion}: absent, or {@code [x, y, z]} of three finite numbers; anything else is a {@code TypeError}. */
    private static Optional<Vec3> motion(Object value) {
        if (value == null) {
            return Optional.empty();
        }
        JsonElement json = value instanceof Scriptable ? ScriptJson.fromScript(value) : null;
        if (json instanceof JsonArray array && array.size() == 3 && array.asList().stream().allMatch(e -> e instanceof JsonPrimitive p
                && p.isNumber() && Double.isFinite(p.getAsDouble()))) {
            return Optional.of(new Vec3(array.get(0).getAsDouble(), array.get(1).getAsDouble(), array.get(2).getAsDouble()));
        }
        throw ScriptRuntime.typeError("options.motion must be [x, y, z]: three finite numbers in blocks per tick");
    }

    /**
     * The server's source in {@code level} with permission level 2 and suppressed output: at the world spawn point
     * ({@code MinecraftServer.createCommandSourceStack()}), or at the position argument {@code at} when it is given.
     */
    private static CommandSourceStack source(ServerLevel level, Object[] args, int at) {
        CommandSourceStack source = level.getServer().createCommandSourceStack()
                .withLevel(level)
                .withPermission(LevelBasedPermissionSet.GAMEMASTER) // permission level 2
                .withSuppressedOutput();
        return ScriptValues.present(args, at) ? source.withPosition(ScriptPos.arg(args, at, "at").vec()) : source;
    }

    /** Runs a command (a leading slash is allowed) and returns the summed result count of its successful parts. */
    static int runCommand(CommandSourceStack source, String command) {
        int[] result = {0};
        CommandSourceStack counted = source.withCallback((success, value) -> {
            if (success) {
                result[0] += value;
            }
        });
        source.getServer().getCommands().performPrefixedCommand(counted, command);
        return result[0];
    }

    /** Runs a data pack function; false when no function has the id (an invalid id is a script type error). */
    static boolean runFunction(CommandSourceStack source, String id) {
        MinecraftServer server = source.getServer();
        Optional<CommandFunction<CommandSourceStack>> function = server.getFunctions().get(ScriptValues.id(id, "function id"));
        if (function.isEmpty()) {
            return false;
        }
        server.getFunctions().execute(function.get(), source);
        return true;
    }
}
