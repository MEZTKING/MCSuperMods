package dev.mcsupermods.runtime.events;

import com.mojang.brigadier.exceptions.CommandSyntaxException;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.dev.EventOverlay;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.hud.HudServer;
import dev.mcsupermods.runtime.registry.MsmMob;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import dev.mcsupermods.runtime.registry.mob.MobVariants;
import dev.mcsupermods.runtime.registry.portal.PortalLighting;
import dev.mcsupermods.runtime.scripting.ScriptHost;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.commands.functions.CommandFunction;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.dialog.Dialog;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.effect.MobEffect;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.Vec3;

/** Runs events on the logical server (ADR 0025 D4). */
public final class EventRunner {
    /** {@code trigger_event} chains nest at most this deep; the fired event is depth 1. */
    public static final int MAX_DEPTH = 16;

    private static final Map<String, Optional<BlockState>> STATES = new ConcurrentHashMap<>();
    /** Dialog ids {@code open_dialog} did not find, each logged once per run. */
    private static final Set<Identifier> UNKNOWN_DIALOGS = ConcurrentHashMap.newKeySet();
    /** {@code set_variant} and {@code play_block_animation} actions that did nothing, each logged once per run (owner, what). */
    private static final Set<String> SKIPPED = ConcurrentHashMap.newKeySet();
    private static volatile EventListener listener;
    private static final List<EventListener> LISTENERS = new CopyOnWriteArrayList<>();

    private EventRunner() {}

    /** Installs an observer (GameTests, diagnostics); null removes it. */
    public static void setListener(EventListener l) {
        listener = l;
    }

    /**
     * Adds an observer next to the one of {@link #setListener}, for observers that live across ticks
     * (entity GameTests) while other code sets and clears the single listener.
     */
    public static void addListener(EventListener l) {
        LISTENERS.add(l);
    }

    public static void removeListener(EventListener l) {
        LISTENERS.remove(l);
    }

    /**
     * Fires {@code eventId} of a definition. In dev mode the events of a dev overlay replace the installed ones (ADR 0084
     * D6, {@link EventOverlay}); otherwise the overlay map is empty and {@code events} run as given.
     */
    public static void fire(Identifier owner, Events events, Identifier eventId, EventContext ctx) {
        run(owner, EventOverlay.resolve(owner, events), eventId, ctx, 1);
    }

    private static void run(Identifier owner, Events events, Identifier eventId, EventContext ctx, int depth) {
        if (depth > MAX_DEPTH) {
            MsmRuntime.LOGGER.error("[{}] {}: event chain deeper than {} stopped before {}", MsmRuntime.MOD_ID, owner, MAX_DEPTH, eventId);
            return;
        }
        Optional<EventDefinition> event = events.get(eventId);
        if (event.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: unknown or dropped event {}", MsmRuntime.MOD_ID, owner, eventId);
            return;
        }
        EventListener l = listener;
        if (l != null) {
            l.onEvent(owner, eventId, depth, ctx);
        }
        for (EventListener extra : LISTENERS) {
            extra.onEvent(owner, eventId, depth, ctx);
        }
        for (Action action : event.get().actions()) {
            if (l != null) {
                l.onAction(owner, eventId, action, ctx);
            }
            for (EventListener extra : LISTENERS) {
                extra.onAction(owner, eventId, action, ctx);
            }
            switch (action) {
                case Action.RunFunction a -> runFunction(owner, a, ctx);
                case Action.SpawnParticle a -> spawnParticle(owner, a, ctx);
                case Action.SetBlockState a -> setBlockState(owner, a, ctx);
                case Action.GiveItem a -> giveItem(owner, a, ctx);
                case Action.PlaySound a -> playSound(owner, a, ctx);
                case Action.TriggerEvent a -> run(owner, events, a.event(), ctx, depth + 1);
                case Action.PlayAnimation a -> {
                    // Only entity definitions keep play_animation (dropped at load elsewhere).
                    if (ctx.entity() instanceof AnimationTarget target) {
                        target.playAnimation(a.controller(), a.animation());
                    }
                }
                case Action.RunScript a -> ScriptHost.runAction(owner, eventId, a.handler(), ctx);
                case Action.ApplyEffect a -> applyEffect(owner, a, ctx);
                case Action.Launch a -> launch(a, ctx);
                case Action.Damage a -> damage(a, ctx);
                case Action.Heal a -> heal(a, ctx);
                case Action.LightPortal a -> lightPortal(a, ctx);
                case Action.Explode a -> Explosions.explode(a, ctx);
                case Action.ShowHud a -> HudServer.action(owner, a, ctx);
                case Action.HideHud a -> HudServer.action(owner, a, ctx);
                case Action.SetHud a -> HudServer.action(owner, a, ctx);
                case Action.OpenDialog a -> openDialog(owner, a, ctx);
                case Action.SetVariant a -> setVariant(owner, a, ctx);
                case Action.PlayBlockAnimation a -> playBlockAnimation(owner, a, ctx);
            }
        }
    }

    private static void runFunction(Identifier owner, Action.RunFunction a, EventContext ctx) {
        MinecraftServer server = ctx.level().getServer();
        Optional<CommandFunction<CommandSourceStack>> function = server.getFunctions().get(a.function());
        if (function.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: unknown function {}", MsmRuntime.MOD_ID, owner, a.function());
            return;
        }
        CommandSourceStack source = server.createCommandSourceStack()
                .withLevel(ctx.level())
                .withPosition(ctx.origin())
                .withPermission(LevelBasedPermissionSet.GAMEMASTER) // permission level 2, as for function tags
                .withSuppressedOutput();
        // As the player when the event has one (the player who interacts with, hurts or kills an entity; the player an
        // entity hits); else as the actor: in a block event the stepper, placer or entity inside (ADR 0058 D1), in an
        // item event the mob attacking with or holding the item (ADR 0061 D1), in an entity's own event the mob itself
        // (msm:on_tick, msm:on_spawn, and on_hurt or on_death without a player). Effect and thrown-item events keep
        // the player-only rule.
        net.minecraft.world.entity.Entity as = ctx.player() != null ? ctx.player()
                : ctx.source() == EventContext.Source.BLOCK || ctx.source() == EventContext.Source.ITEM
                        || ctx.source() == EventContext.Source.ENTITY ? ctx.entity() : null;
        if (as != null) {
            source = source.withEntity(as).withRotation(as.getRotationVector());
        }
        server.getFunctions().execute(function.get(), source);
    }

    /**
     * {@code spawn_particle} (ADR 0080 D5): the particle is decoded once per registry access ({@link ParticleSpecs#resolve});
     * a particle that does not decode sends nothing.
     */
    private static void spawnParticle(Identifier owner, Action.SpawnParticle a, EventContext ctx) {
        Optional<ParticleOptions> particle = ParticleSpecs.resolve(a.spec(), ctx.level().registryAccess(), owner + ": spawn_particle");
        if (particle.isEmpty()) {
            return;
        }
        ParticleSpecs.send(ctx.level(), particle.get(), ctx.origin(), a.count(), a.spread(), a.speed(), a.motion(), a.force());
    }

    private static void setBlockState(Identifier owner, Action.SetBlockState a, EventContext ctx) {
        Optional<BlockState> state = parseState(a.state());
        if (state.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: invalid block state '{}'", MsmRuntime.MOD_ID, owner, a.state());
            return;
        }
        BlockPos target = ctx.base().offset(a.dx(), a.dy(), a.dz());
        ctx.level().setBlockAndUpdate(target, state.get());
    }

    /** Parses a block state string once; blocks of other definitions exist by the time events run. */
    public static Optional<BlockState> parseState(String state) {
        return STATES.computeIfAbsent(state, s -> {
            try {
                return Optional.of(BlockStateParser.parseForBlock(BuiltInRegistries.BLOCK, s, false).blockState());
            } catch (CommandSyntaxException e) {
                return Optional.empty();
            }
        });
    }

    private static void giveItem(Identifier owner, Action.GiveItem a, EventContext ctx) {
        if (ctx.player() == null) {
            return;
        }
        Optional<Item> item = BuiltInRegistries.ITEM.getOptional(a.item());
        if (item.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: unknown item {}", MsmRuntime.MOD_ID, owner, a.item());
            return;
        }
        int left = a.count();
        int max = item.get().getDefaultMaxStackSize();
        while (left > 0) {
            ItemStack stack = new ItemStack(item.get(), Math.min(left, max));
            left -= stack.getCount();
            if (!ctx.player().addItem(stack) && !stack.isEmpty()) {
                Block.popResource(ctx.level(), ctx.player().blockPosition(), stack);
            }
        }
    }

    /**
     * {@code apply_effect}: {@code self} is the event's player, or the entity of an entity definition when there is
     * no player; {@code other} is {@link EventContext#other()}. Without a living target nothing happens.
     */
    private static void applyEffect(Identifier owner, Action.ApplyEffect a, EventContext ctx) {
        Optional<Holder.Reference<MobEffect>> effect = BuiltInRegistries.MOB_EFFECT.get(a.effect());
        if (effect.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: unknown mob effect {}", MsmRuntime.MOD_ID, owner, a.effect());
            return;
        }
        LivingEntity target = livingTarget(a.target(), ctx);
        if (target != null) {
            target.addEffect(new MobEffectInstance(effect.get(), a.ticks(), a.amplifier()));
        }
    }

    /**
     * The living entity an action with an {@code EffectTarget} affects: {@code self} is the event's player, else the
     * event's entity when it is living; {@code other} is {@link EventContext#other()}. Null when there is none.
     */
    static LivingEntity livingTarget(Action.EffectTarget target, EventContext ctx) {
        return switch (target) {
            case SELF -> ctx.player() != null ? ctx.player() : ctx.entity() instanceof LivingEntity living ? living : null;
            case OTHER -> ctx.other();
        };
    }

    /** {@code damage} (ADR 0055 D4): magic damage, as poison and instant damage deal. */
    private static void damage(Action.Damage a, EventContext ctx) {
        LivingEntity target = livingTarget(a.target(), ctx);
        if (target != null && a.amount() > 0 && target.isAlive()) {
            target.hurtServer(ctx.level(), ctx.level().damageSources().magic(), a.amount());
        }
    }

    /**
     * {@code light_portal} (ADR 0077 D3 (b)): the portal at the event's block (else its base) or a neighbour. A
     * {@code portal} that is not a portal block was a load error; the action does nothing.
     */
    private static void lightPortal(Action.LightPortal a, EventContext ctx) {
        PortalLighting.byId(a.portal()).ifPresent(portal ->
                PortalLighting.lightNear(ctx.level(), portal, ctx.block() != null ? ctx.block() : ctx.base()));
    }

    /** {@code heal} (ADR 0055 D4). */
    private static void heal(Action.Heal a, EventContext ctx) {
        LivingEntity target = livingTarget(a.target(), ctx);
        if (target != null && a.amount() > 0 && target.isAlive()) {
            target.heal(a.amount());
        }
    }

    /**
     * {@code launch} (ADR 0052): the same target rule as {@code apply_effect}; the push follows the target's look
     * direction, flattened for {@code horizontal}, or goes straight up.
     */
    private static void launch(Action.Launch a, EventContext ctx) {
        net.minecraft.world.entity.Entity target = switch (a.target()) {
            case SELF -> ctx.player() != null ? ctx.player() : ctx.entity();
            case OTHER -> ctx.other();
        };
        if (target == null) return;
        Vec3 look = target.getLookAngle();
        Vec3 direction = switch (a.direction()) {
            case LOOK -> look;
            case HORIZONTAL -> {
                Vec3 flat = new Vec3(look.x, 0, look.z);
                yield flat.lengthSqr() < 1.0E-6 ? Vec3.ZERO : flat.normalize();
            }
            case UP -> new Vec3(0, 1, 0);
        };
        Vec3 push = direction.scale(a.strength()).add(0, a.up(), 0);
        if (a.add()) {
            Motion.add(target, push.x, push.y, push.z);
        } else {
            Motion.set(target, push.x, push.y, push.z);
        }
    }

    private static void playSound(Identifier owner, Action.PlaySound a, EventContext ctx) {
        Optional<SoundEvent> sound = BuiltInRegistries.SOUND_EVENT.getOptional(a.sound());
        if (sound.isEmpty()) {
            MsmRuntime.LOGGER.error("[{}] {}: unknown sound {}", MsmRuntime.MOD_ID, owner, a.sound());
            return;
        }
        Vec3 o = ctx.origin();
        // Block events always play as blocks (ADR 0058 D1); the others as neutral when an entity is involved.
        SoundSource source = ctx.source() != EventContext.Source.BLOCK && ctx.entity() != null ? SoundSource.NEUTRAL : SoundSource.BLOCKS;
        ctx.level().playSound(null, o.x, o.y, o.z, sound.get(), source, a.volume(), a.pitch());
    }

    /**
     * {@code open_dialog} (ADR 0111 D4): {@code self} is the event's player, else the event's entity; {@code other} is
     * {@link EventContext#other()}. Only a player sees a dialog: any other target, or none, does nothing. The dialog is
     * looked up in the player's registries ({@code Registries.DIALOG}, data pack dialogs included); an unknown id is
     * logged once and does nothing.
     */
    private static void openDialog(Identifier owner, Action.OpenDialog a, EventContext ctx) {
        net.minecraft.world.entity.Entity target = switch (a.target()) {
            case SELF -> ctx.player() != null ? ctx.player() : ctx.entity();
            case OTHER -> ctx.other();
        };
        if (!(target instanceof ServerPlayer player)) {
            return;
        }
        Optional<Holder.Reference<Dialog>> dialog = player.registryAccess().lookupOrThrow(Registries.DIALOG)
                .get(ResourceKey.create(Registries.DIALOG, a.dialog()));
        if (dialog.isEmpty()) {
            if (UNKNOWN_DIALOGS.add(a.dialog())) {
                MsmRuntime.LOGGER.error("[{}] {}: open_dialog: {} is no dialog of this game", MsmRuntime.MOD_ID, owner, a.dialog());
            }
            return;
        }
        player.openDialog(dialog.get());
    }

    /**
     * {@code set_variant} (ADR 0142 D12): the event's entity ({@link EventContext#entity()}: the mob itself in its own
     * events, a stepping or holding mob in block and item events) takes the variant, or one at random. Nothing happens,
     * logged once per owner and reason, without a project mob with {@code msm:variants} or for an unknown id.
     */
    private static void setVariant(Identifier owner, Action.SetVariant a, EventContext ctx) {
        if (!setVariant(ctx.entity(), a.variant().orElse(null))) {
            String why = !(ctx.entity() instanceof MsmMob mob) ? "the event has no project mob"
                    : mob.definition() == null || mob.definition().components().variants().isEmpty()
                            ? mob.definitionId() + " has no msm:variants"
                            : mob.definitionId() + " has no variant '" + a.variant().orElse("") + "'";
            if (SKIPPED.add(owner + " set_variant " + why)) {
                MsmRuntime.LOGGER.warn("[{}] {}: set_variant did nothing: {}", MsmRuntime.MOD_ID, owner, why);
            }
        }
    }

    /**
     * Sets {@code entity}'s variant (the hook of the {@code set_variant} action and of the script API's
     * {@code Entity.setVariant}, ADR 0142 D12): {@code id}, or when null one picked at random by weight
     * ({@link MobVariants#pick} over every variant, as {@code choose: random}), through {@link MobVariants#set(MsmMob, String)}.
     * False, changing nothing, for an entity that is not a project mob with {@code msm:variants} or an unknown id.
     */
    public static boolean setVariant(net.minecraft.world.entity.Entity entity, String id) {
        if (!(entity instanceof MsmMob mob) || mob.definition() == null) {
            return false;
        }
        Optional<EntityComponents.Variants> variants = mob.definition().components().variants();
        if (variants.isEmpty()) {
            return false;
        }
        String chosen = id != null ? id
                : variants.get().variants().get(MobVariants.pick(variants.get(), null, mob.asMob().getRandom())).id();
        return MobVariants.set(mob, chosen);
    }

    /**
     * {@code play_block_animation} (ADR 0142 D12): the event's block ({@link EventContext#block()}, the only {@code at}) plays
     * the animation once through {@link BlockDisplays#playAnimation}. Nothing happens, logged once per owner and reason,
     * without a block in the event or a display model on it.
     */
    private static void playBlockAnimation(Identifier owner, Action.PlayBlockAnimation a, EventContext ctx) {
        BlockPos block = ctx.block();
        if (block == null || !BlockDisplays.playAnimation(ctx.level(), block, a.animation())) {
            Block shown = block == null ? null : ctx.level().getBlockState(block).getBlock();
            String why = shown == null ? "the event has no block"
                    : BlockDisplays.of(shown).filter(d -> d.display().model().isPresent()).isEmpty()
                            ? BuiltInRegistries.BLOCK.getKey(shown) + " shows no display model"
                            : "the animation name is longer than the payload's limit";
            if (SKIPPED.add(owner + " play_block_animation " + why)) {
                MsmRuntime.LOGGER.warn("[{}] {}: play_block_animation did nothing: {}", MsmRuntime.MOD_ID, owner, why);
            }
        }
    }
}
