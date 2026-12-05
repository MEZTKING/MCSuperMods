package b880;

import com.mojang.authlib.GameProfile;
import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.FloatArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import io.netty.channel.embedded.EmbeddedChannel;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.ComponentArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.UUIDUtil;
import net.minecraft.network.Connection;
import net.minecraft.network.DisconnectionDetails;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ClientboundBundlePacket;
import net.minecraft.network.protocol.game.ClientboundGameEventPacket;
import net.minecraft.network.protocol.game.ClientboundPlayerCombatKillPacket;
import net.minecraft.network.protocol.game.ClientboundSetActionBarTextPacket;
import net.minecraft.network.protocol.game.ClientboundSetSubtitleTextPacket;
import net.minecraft.network.protocol.game.ClientboundSetTitleTextPacket;
import net.minecraft.network.protocol.game.ClientboundSystemChatPacket;
import net.minecraft.network.protocol.game.ServerboundAttackPacket;
import net.minecraft.network.protocol.game.ServerboundClientCommandPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerActionPacket;
import net.minecraft.network.protocol.game.ServerboundPlayerLoadedPacket;
import net.minecraft.network.protocol.game.ServerboundUseItemOnPacket;
import net.minecraft.network.protocol.game.ServerboundUseItemPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.CommonListenerCookie;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * B880 spike (throwaway), grown from B720: stand-in players on a real dedicated server, driven from the console. Each is a real
 * ServerPlayer on a vanilla Connection inside a Netty EmbeddedChannel, placed by PlayerList.placeNewPlayer with the
 * offline profile of its name (so leaving and joining again loads the saved player), ticked by doTick at the end of
 * each server tick (as its network listener would), acting only through the network handlers a client's packets reach.
 * What each sees in chat, titles and the action bar is printed as "B880SEE <name> <kind> <text>".
 */
public final class B880Spike implements ModInitializer {
    static final Map<String, EmbeddedChannel> CHANNELS = new HashMap<>();
    static final List<Long> TICKS = new ArrayList<>();
    static boolean perf;
    static long tickStart;
    static int seq = 1;
    static MinecraftServer SERVER;
    static final List<String> PENDING = new ArrayList<>();
    static final List<Integer> PENDING_N = new ArrayList<>();
    // B880 additions: walking stand-ins with simple client physics, packet counts and a watch print per player,
    // and a command run (and timed) at the end of every tick.
    static final Map<String, double[]> WALK = new HashMap<>();
    static final Map<String, Double> VY = new HashMap<>();
    static boolean physics;
    static final Map<String, Map<String, Integer>> PCOUNT = new HashMap<>();
    static final java.util.Set<String> WATCH = new java.util.HashSet<>();
    static String everyCmd;
    static int everyLeft;
    static final List<Long> EVERY = new ArrayList<>();

    /** Runs the commands queued by "b880 time" one by one, outside any other command, and prints how long each took. */
    static void runPending(MinecraftServer server) {
        List<String> todo = new ArrayList<>(PENDING);
        List<Integer> counts = new ArrayList<>(PENDING_N);
        PENDING.clear();
        PENDING_N.clear();
        for (int i = 0; i < todo.size(); i++) {
            String cmd = todo.get(i);
            int n = counts.get(i);
            long[] t = new long[n];
            for (int k = 0; k < n; k++) {
                CommandSourceStack src = server.createCommandSourceStack().withSuppressedOutput();
                long t0 = System.nanoTime();
                server.getCommands().performPrefixedCommand(src, cmd);
                t[k] = System.nanoTime() - t0;
            }
            long[] sorted = t.clone();
            Arrays.sort(sorted);
            say(String.format("time n=%d first=%.3f median=%.3f min=%.3f mean=%.3f ms /%s", n, t[0] / 1e6, sorted[n / 2] / 1e6,
                    sorted[0] / 1e6, Arrays.stream(t).average().orElse(0) / 1e6, cmd));
        }
    }

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((d, ctx, sel) -> register(d, ctx));
        ServerTickEvents.START_SERVER_TICK.register(s -> {
            SERVER = s;
            tickStart = System.nanoTime();
            move(s);
        });
        ServerTickEvents.END_SERVER_TICK.register(B880Spike::endTick);
        // K21: the hook the runtime's entity.death uses (ScriptBridges.afterDeath), observed for players.
        net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents.AFTER_DEATH.register((entity, source) -> {
            if (entity instanceof ServerPlayer p) {
                Entity killer = source.getEntity();
                say("AFTER_DEATH player=" + p.getScoreboardName() + " source=" + source.getMsgId() + " killer="
                        + (killer == null ? "none" : killer.getScoreboardName()) + " direct="
                        + (source.getDirectEntity() == null ? "none" : source.getDirectEntity().getType().toShortString())
                        + " killCredit=" + (p.getKillCredit() == null ? "none" : p.getKillCredit().getScoreboardName()));
            }
        });
    }

    static void endTick(MinecraftServer server) {
        for (String name : new ArrayList<>(CHANNELS.keySet())) {
            ServerPlayer p = server.getPlayerList().getPlayerByName(name);
            if (p != null && !p.isRemoved()) {
                if (!p.connection.hasClientLoaded()) {
                    p.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
                }
                // The network listener's own tick (it runs the player's doTick, the keep-alive and the load timeout).
                p.connection.tick();
            }
        }
        long took = System.nanoTime() - tickStart;
        if (perf) {
            TICKS.add(took);
        }
        runPending(server);
        if (everyCmd != null) {
            CommandSourceStack src = server.createCommandSourceStack().withSuppressedOutput();
            long t0 = System.nanoTime();
            server.getCommands().performPrefixedCommand(src, everyCmd);
            EVERY.add(System.nanoTime() - t0);
            if (--everyLeft <= 0) {
                long[] t = EVERY.stream().mapToLong(Long::longValue).toArray();
                Arrays.sort(t);
                say(String.format("every n=%d median=%.3f mean=%.3f p95=%.3f max=%.3f min=%.3f ms /%s", t.length, t[t.length / 2] / 1e6,
                        Arrays.stream(t).average().orElse(0) / 1e6, t[(int) (t.length * 0.95)] / 1e6, t[t.length - 1] / 1e6, t[0] / 1e6, everyCmd));
                everyCmd = null;
                EVERY.clear();
            }
        }
        for (Map.Entry<String, EmbeddedChannel> e : CHANNELS.entrySet()) {
            EmbeddedChannel ch = e.getValue();
            ch.flushOutbound();
            for (Object m = ch.readOutbound(); m != null; m = ch.readOutbound()) {
                if (m instanceof net.minecraft.network.protocol.common.ClientboundKeepAlivePacket k) {
                    ServerPlayer p = server.getPlayerList().getPlayerByName(e.getKey());
                    if (p != null) {
                        p.connection.handleKeepAlive(new net.minecraft.network.protocol.common.ServerboundKeepAlivePacket(k.getId()));
                    }
                } else if (m instanceof net.minecraft.network.protocol.game.ClientboundPlayerPositionPacket pos) {
                    // A client confirms every teleport the server sends (as the real client does at once).
                    ServerPlayer p = server.getPlayerList().getPlayerByName(e.getKey());
                    if (p != null) {
                        p.connection.handleAcceptTeleportPacket(new net.minecraft.network.protocol.game.ServerboundAcceptTeleportationPacket(
                                pos.id(), p.getX(), p.getY(), p.getZ(), p.getYRot(), p.getXRot()));
                    }
                } else if (m instanceof net.minecraft.network.protocol.game.ClientboundChunkBatchFinishedPacket) {
                    // B880: a client acknowledges each batch of chunks, or the server stops sending chunks (and so the
                    // entities in them) once the stand-in has moved away from where it joined.
                    ServerPlayer p = server.getPlayerList().getPlayerByName(e.getKey());
                    if (p != null) {
                        p.connection.handleChunkBatchReceived(new net.minecraft.network.protocol.game.ServerboundChunkBatchReceivedPacket(25f));
                    }
                } else if (m instanceof Packet<?> pk) {
                    count(e.getKey(), pk);
                    see(e.getKey(), pk);
                }
            }
        }
    }

    static void see(String name, Packet<?> pk) {
        String line = switch (pk) {
            case ClientboundBundlePacket b -> {
                b.subPackets().forEach(x -> see(name, x));
                yield null;
            }
            case ClientboundSystemChatPacket c -> (c.overlay() ? "actionbar " : "chat ") + c.content().getString();
            case ClientboundSetTitleTextPacket t -> "title " + t.text().getString();
            case ClientboundSetSubtitleTextPacket t -> "subtitle " + t.text().getString();
            case ClientboundSetActionBarTextPacket t -> "actionbar " + t.text().getString();
            case ClientboundPlayerCombatKillPacket k -> "deathscreen " + k.message().getString();
            case net.minecraft.network.protocol.game.ClientboundMerchantOffersPacket o -> "merchant offers=" + o.getOffers().size()
                    + (o.getOffers().isEmpty() ? "" : " first=" + o.getOffers().get(0).getCostA() + " -> " + o.getOffers().get(0).getResult()
                    + " " + o.getOffers().get(0).getResult().getComponentsPatch());
            case net.minecraft.network.protocol.common.ClientboundShowDialogPacket d -> "dialog " + d.dialog();
            case net.minecraft.network.protocol.common.ClientboundDisconnectPacket x -> "disconnected " + x.reason().getString();
            case ClientboundGameEventPacket g -> g.getEvent() == ClientboundGameEventPacket.CHANGE_GAME_MODE
                    ? "gamemode " + (int) g.getParam() : null;
            default -> WATCH.contains(name) ? watched(pk) : null;
        };
        if (line != null) {
            System.out.println("B880SEE " + name + " " + line);
        }
    }

    static String ent(int id) {
        if (SERVER == null) {
            return "#" + id;
        }
        for (ServerLevel l : SERVER.getAllLevels()) {
            Entity e = l.getEntity(id);
            if (e != null) {
                return e.getType().toShortString() + ":" + e.getScoreboardName().substring(0, Math.min(12, e.getScoreboardName().length())) + "#" + id;
            }
        }
        return "#" + id;
    }

    /** What a watched player's client is told, for the packets that say what others look like. */
    static String watched(Packet<?> pk) {
        String r = switch (pk) {
            case net.minecraft.network.protocol.game.ClientboundSetEntityDataPacket d -> "edata " + ent(d.id()) + " "
                    + d.packedItems().stream().map(v -> v.id() + "=" + v.value()).toList();
            case net.minecraft.network.protocol.game.ClientboundSetEquipmentPacket q -> "equip " + ent(q.getEntity()) + " "
                    + q.getSlots().stream().map(x -> x.getFirst().getName() + "=" + x.getSecond()).toList();
            case net.minecraft.network.protocol.game.ClientboundAddEntityPacket a -> "add " + a.getType().toShortString() + "#" + a.getId()
                    + String.format(" %.2f,%.2f,%.2f", a.getX(), a.getY(), a.getZ());
            case net.minecraft.network.protocol.game.ClientboundRemoveEntitiesPacket x -> "remove " + x.entityIds();
            case net.minecraft.network.protocol.game.ClientboundSetPlayerTeamPacket t -> "team " + t.getName() + " teamAction=" + t.getTeamAction()
                    + " playerAction=" + t.getPlayerAction() + " players=" + t.getPlayers()
                    + t.getParameters().map(x -> " nametag=" + x.nameTagVisibility() + " options=" + x.options() + " color=" + x.color()
                            + " prefix=" + x.playerPrefix().getString()).orElse("");
            case net.minecraft.network.protocol.game.ClientboundSetScorePacket sc -> "score " + sc.owner() + " " + sc.objectiveName() + "=" + sc.score()
                    + sc.display().map(c -> " display=" + c.getString()).orElse("") + sc.numberFormat().map(f -> " format=" + f).orElse("");
            case net.minecraft.network.protocol.game.ClientboundResetScorePacket sc -> "resetscore " + sc;
            case net.minecraft.network.protocol.game.ClientboundSetObjectivePacket o -> "objective " + o.getObjectiveName() + " method=" + o.getMethod();
            case net.minecraft.network.protocol.game.ClientboundSetDisplayObjectivePacket o -> "displayslot " + o.getSlot() + " " + o.getObjectiveName();
            case net.minecraft.network.protocol.game.ClientboundUpdateAdvancementsPacket a -> "adv reset=" + a.shouldReset() + " added="
                    + a.added().stream().map(x -> x.advancement().id() + (x.advancement().value().display().map(d -> (d.hidden() ? "(hidden)" : "") + "[" + d.type() + (d.background().isPresent() ? " bg=" + d.background().get() : "") + "]").orElse("(nodisplay)"))).sorted().toList()
                    + " removed=" + a.removed().stream().map(Object::toString).sorted().toList()
                    + " progress=" + a.progress().entrySet().stream().map(x -> x.getKey() + (x.getValue().isDone() ? ":done" : x.getValue().hasProgress() ? ":some" : ":none")).sorted().toList();
            case net.minecraft.network.protocol.game.ClientboundPlayerInfoUpdatePacket i -> "playerinfo " + i.actions() + " "
                    + i.entries().stream().map(x -> x.profileId().toString().substring(0, 8) + " mode=" + x.gameMode() + " listed=" + x.listed()).toList();
            case net.minecraft.network.protocol.game.ClientboundSetTitlesAnimationPacket x -> null;
            case net.minecraft.network.protocol.game.ClientboundOpenScreenPacket o -> "openscreen " + o.getType() + " " + o.getTitle().getString();
            case net.minecraft.network.protocol.game.ClientboundContainerSetContentPacket c -> "container " + c.items().stream().filter(x -> !x.isEmpty()).map(Object::toString).toList();
            default -> null;
        };
        return r;
    }

    static void count(String name, Packet<?> pk) {
        Map<String, Integer> m = PCOUNT.get(name);
        if (m == null) {
            return;
        }
        if (pk instanceof ClientboundBundlePacket b) {
            b.subPackets().forEach(x -> count(name, x));
            return;
        }
        String key = pk.getClass().getSimpleName();
        Entity moved = null;
        if (pk instanceof net.minecraft.network.protocol.game.ClientboundMoveEntityPacket mv && SERVER != null) {
            moved = mv.getEntity(SERVER.overworld());
        } else if (pk instanceof net.minecraft.network.protocol.game.ClientboundEntityPositionSyncPacket sy && SERVER != null) {
            moved = SERVER.overworld().getEntity(sy.id());
        } else if (pk instanceof net.minecraft.network.protocol.game.ClientboundTeleportEntityPacket tp && SERVER != null) {
            moved = SERVER.overworld().getEntity(tp.id());
        } else if (pk instanceof net.minecraft.network.protocol.game.ClientboundSetEntityDataPacket d && SERVER != null) {
            moved = SERVER.overworld().getEntity(d.id());
        } else if (pk instanceof net.minecraft.network.protocol.game.ClientboundRotateHeadPacket h && SERVER != null) {
            moved = h.getEntity(SERVER.overworld());
        }
        if (moved != null) {
            key += ":" + moved.getType().toShortString();
        }
        m.merge(key, 1, Integer::sum);
    }

    /** Walkers move by their velocity; with physics on, every stand-in falls when nothing is under its feet (a client's job). */
    static void move(MinecraftServer server) {
        for (String name : new ArrayList<>(CHANNELS.keySet())) {
            ServerPlayer p = server.getPlayerList().getPlayerByName(name);
            if (p == null || p.isRemoved() || p.isDeadOrDying() || p.isSpectator() || p.getAbilities().flying) {
                continue;
            }
            double[] v = WALK.get(name);
            if (v == null && !physics) {
                continue;
            }
            double x = p.getX() + (v == null ? 0 : v[0]);
            double z = p.getZ() + (v == null ? 0 : v[1]);
            double y = p.getY();
            boolean ground = false;
            if (physics) {
                ServerLevel l = (ServerLevel) p.level();
                for (double ox : new double[] {-0.299, 0.299}) {
                    for (double oz : new double[] {-0.299, 0.299}) {
                        BlockPos b = BlockPos.containing(x + ox, y - 0.01, z + oz);
                        if (!l.getBlockState(b).getCollisionShape(l, b).isEmpty()) {
                            ground = true;
                        }
                    }
                }
                double vy = VY.getOrDefault(name, 0.0);
                if (ground) {
                    vy = 0;
                } else {
                    vy = Math.min(vy + 0.08, 3.0);
                    // Fall in small steps and stop on the first floor met (a client sweeps its collisions too).
                    double target = y - vy;
                    while (y > target) {
                        double ny = Math.max(target, y - 0.25);
                        boolean hit = false;
                        for (double ox : new double[] {-0.299, 0.299}) {
                            for (double oz : new double[] {-0.299, 0.299}) {
                                BlockPos b = BlockPos.containing(x + ox, ny - 0.01, z + oz);
                                if (!l.getBlockState(b).getCollisionShape(l, b).isEmpty()) {
                                    hit = true;
                                    ny = Math.max(ny, b.getY() + 1.0);
                                }
                            }
                        }
                        y = ny;
                        if (hit) {
                            vy = 0;
                            ground = true;
                            break;
                        }
                    }
                }
                VY.put(name, vy);
            } else {
                ground = true;
            }
            // A raw move packet of 0.1 or more a tick is refused on 26.x ("Invalid move player packet received") even with
            // the input packet, so the walk sets the server position directly (what the tick functions read).
            p.setPos(x, y, z);
            p.setOnGround(ground);
        }
    }

    static ServerPlayer player(CommandContext<CommandSourceStack> c, String arg) {
        String name = StringArgumentType.getString(c, arg);
        ServerPlayer p = c.getSource().getServer().getPlayerList().getPlayerByName(name);
        if (p == null) {
            throw new IllegalStateException("no player " + name);
        }
        return p;
    }

    static void say(String s) {
        System.out.println("B880 t=" + (SERVER == null ? -1 : SERVER.overworld().getGameTime()) + " " + s);
    }

    static int join(CommandContext<CommandSourceStack> c) {
        MinecraftServer server = c.getSource().getServer();
        String name = StringArgumentType.getString(c, "name");
        GameProfile profile = new GameProfile(UUIDUtil.createOfflinePlayerUUID(name), name);
        CommonListenerCookie cookie = CommonListenerCookie.createInitial(profile, false);
        ServerPlayer player = new ServerPlayer(server, server.overworld(), profile, cookie.clientInformation());
        Connection connection = new Connection(PacketFlow.SERVERBOUND);
        EmbeddedChannel channel = new EmbeddedChannel(connection);
        CHANNELS.put(name, channel);
        // A returning player's saved data, as the login does before placing the player (26.x reads it in the
        // configuration phase): PlayerList.loadPlayerData, then Entity.load.
        var saved = server.getPlayerList().loadPlayerData(new net.minecraft.server.players.NameAndId(profile));
        say("saved data for " + name + ": " + saved.isPresent());
        if (saved.isPresent()) {
            player.load(net.minecraft.world.level.storage.TagValueInput.create(net.minecraft.util.ProblemReporter.DISCARDING,
                    server.registryAccess(), saved.get()));
            say("loaded saved data for " + name + " playerGameType=" + saved.get().getInt("playerGameType") + " modeAfterLoad="
                    + player.gameMode().getName());
        }
        server.getPlayerList().placeNewPlayer(connection, player, cookie);
        ServerPlayer placed = server.getPlayerList().getPlayerByName(name);
        placed.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
        say("joined " + name + " " + info(placed));
        return 1;
    }

    static int leave(CommandContext<CommandSourceStack> c) {
        ServerPlayer p = player(c, "name");
        String name = p.getScoreboardName();
        p.connection.onDisconnect(new DisconnectionDetails(Component.literal("Disconnected")));
        EmbeddedChannel ch = CHANNELS.remove(name);
        if (ch != null) {
            ch.close();
        }
        say("left " + name + " online=" + (c.getSource().getServer().getPlayerList().getPlayerByName(name) != null));
        return 1;
    }

    static String info(ServerPlayer p) {
        return String.format("%s hp=%.2f max=%.2f mode=%s dead=%s pos=%.2f,%.2f,%.2f dim=%s removed=%s head=%s glowing=%s slot=%d",
                p.getScoreboardName(), p.getHealth(), p.getMaxHealth(), p.gameMode.getGameModeForPlayer().getName(),
                p.isDeadOrDying(), p.getX(), p.getY(), p.getZ(), p.level().dimension().identifier(), p.isRemoved(),
                p.getItemBySlot(net.minecraft.world.entity.EquipmentSlot.HEAD), p.isCurrentlyGlowing(), p.getInventory().getSelectedSlot());
    }

    static Entity tagged(CommandSourceStack src, String tag) {
        for (ServerLevel level : src.getServer().getAllLevels()) {
            for (Entity e : level.getAllEntities()) {
                if (e.entityTags().contains(tag)) {
                    return e;
                }
            }
        }
        throw new IllegalStateException("no entity tagged " + tag);
    }

    static void register(CommandDispatcher<CommandSourceStack> d, net.minecraft.commands.CommandBuildContext ctx) {
        var name = Commands.argument("name", StringArgumentType.word());
        d.register(Commands.literal("b880")
                .then(Commands.literal("join").then(Commands.argument("name", StringArgumentType.word()).executes(B880Spike::join)))
                .then(Commands.literal("leave").then(Commands.argument("name", StringArgumentType.word()).executes(B880Spike::leave)))
                .then(Commands.literal("info").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    say("info " + info(player(c, "name")));
                    return 1;
                })))
                .then(Commands.literal("hit").then(Commands.argument("victim", StringArgumentType.word())
                        .then(Commands.argument("attacker", StringArgumentType.word())
                                .then(Commands.argument("amount", FloatArgumentType.floatArg()).executes(c -> {
                                    ServerPlayer v = player(c, "victim");
                                    ServerPlayer a = player(c, "attacker");
                                    ServerLevel l = (ServerLevel) v.level();
                                    boolean hurt = v.hurtServer(l, l.damageSources().playerAttack(a), FloatArgumentType.getFloat(c, "amount"));
                                    say("hit " + hurt + " " + info(v));
                                    return 1;
                                })))))
                .then(Commands.literal("hitentity").then(Commands.argument("tag", StringArgumentType.word())
                        .then(Commands.argument("attacker", StringArgumentType.word())
                                .then(Commands.argument("amount", FloatArgumentType.floatArg()).executes(c -> {
                                    Entity e = tagged(c.getSource(), StringArgumentType.getString(c, "tag"));
                                    ServerPlayer a = player(c, "attacker");
                                    ServerLevel l = (ServerLevel) e.level();
                                    boolean hurt = e.hurtServer(l, l.damageSources().playerAttack(a), FloatArgumentType.getFloat(c, "amount"));
                                    say("hitentity " + hurt + " removed=" + e.isRemoved() + " alive=" + e.isAlive());
                                    return 1;
                                })))))
                .then(Commands.literal("attack").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("tag", StringArgumentType.word()).executes(c -> {
                            ServerPlayer p = player(c, "name");
                            Entity e = tagged(c.getSource(), StringArgumentType.getString(c, "tag"));
                            p.connection.handleAttack(new ServerboundAttackPacket(e.getId()));
                            say("attack removed=" + e.isRemoved() + " alive=" + e.isAlive());
                            return 1;
                        }))))
                .then(Commands.literal("interact").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("tag", StringArgumentType.word()).executes(c -> {
                            ServerPlayer p = player(c, "name");
                            Entity e = tagged(c.getSource(), StringArgumentType.getString(c, "tag"));
                            p.connection.handleInteract(new net.minecraft.network.protocol.game.ServerboundInteractPacket(e.getId(),
                                    InteractionHand.MAIN_HAND, Vec3.ZERO, false));
                            say("interact menu=" + p.containerMenu.getClass().getSimpleName());
                            return 1;
                        }))))
                .then(Commands.literal("walk").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("dx", FloatArgumentType.floatArg()).then(Commands.argument("dz", FloatArgumentType.floatArg()).executes(c -> {
                            WALK.put(StringArgumentType.getString(c, "name"), new double[] {FloatArgumentType.getFloat(c, "dx"), FloatArgumentType.getFloat(c, "dz")});
                            return 1;
                        })))))
                .then(Commands.literal("dbgmove").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    ServerPlayer p = player(c, "name");
                    var pk = new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.Pos(p.getX() + 0.25, p.getY(), p.getZ(), true, false);
                    try {
                        var m = net.minecraft.server.network.ServerGamePacketListenerImpl.class.getDeclaredMethod("containsInvalidValues", double.class, double.class, double.class, float.class, float.class);
                        m.setAccessible(true);
                        say("dbgmove get=" + pk.getX(0) + "," + pk.getY(0) + "," + pk.getZ(0) + " rot=" + pk.getYRot(0f) + "," + pk.getXRot(0f) + " hasPos=" + pk.hasPosition()
                                + " invalid=" + m.invoke(null, pk.getX(0), pk.getY(0), pk.getZ(0), pk.getYRot(0f), pk.getXRot(0f)) + " playerRot=" + p.getYRot() + "," + p.getXRot());
                    } catch (Exception e) {
                        say("dbgmove " + e);
                    }
                    return 1;
                })))
                .then(Commands.literal("dbgsend").then(Commands.argument("name", StringArgumentType.word()).then(Commands.argument("v", IntegerArgumentType.integer()).then(Commands.argument("dx", FloatArgumentType.floatArg()).executes(c -> {
                    ServerPlayer p = player(c, "name");
                    int v = IntegerArgumentType.getInteger(c, "v");
                    double ddx = FloatArgumentType.getFloat(c, "dx");
                    net.minecraft.network.protocol.game.ServerboundMovePlayerPacket pk = switch (v) {
                        case 0 -> new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.Pos(p.getX() + ddx, p.getY(), p.getZ(), true, false);
                        case 3 -> new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.Pos(p.getX() + ddx, p.getY(), p.getZ(), false, false);
                        case 1 -> new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.PosRot(p.getX() + ddx, p.getY(), p.getZ(), p.getYRot(), p.getXRot(), true, false);
                        case 2 -> new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.Pos(p.getX(), p.getY(), p.getZ(), true, false);
                        default -> new net.minecraft.network.protocol.game.ServerboundMovePlayerPacket.Pos(p.getX() + ddx, p.getY(), p.getZ(), true, false);
                    };
                    try {
                        if (v >= 4) {
                            p.connection.handlePlayerInput(new net.minecraft.network.protocol.game.ServerboundPlayerInputPacket(
                                    new net.minecraft.world.entity.player.Input(true, false, false, false, false, false, true)));
                        }
                        if (v == 5) {
                            p.connection.handleClientTickEnd(new net.minecraft.network.protocol.game.ServerboundClientTickEndPacket());
                        }
                        p.connection.handleMovePlayer(pk);
                    } catch (Throwable t) {
                        say("dbgsend threw " + t);
                    }
                    say("dbgsend v=" + v + " connected=" + p.connection.isAcceptingMessages() + " " + info(p));
                    return 1;
                })))))
                // B880: survival mining (the client's start and stop of breaking a block) and choosing a hotbar slot.
                .then(Commands.literal("mine").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("act", StringArgumentType.word()).then(Commands.argument("x", IntegerArgumentType.integer()).then(Commands.argument("y", IntegerArgumentType.integer())
                                .then(Commands.argument("z", IntegerArgumentType.integer()).executes(c -> {
                                    ServerPlayer p = player(c, "name");
                                    BlockPos pos = new BlockPos(IntegerArgumentType.getInteger(c, "x"), IntegerArgumentType.getInteger(c, "y"),
                                            IntegerArgumentType.getInteger(c, "z"));
                                    String before = p.level().getBlockState(pos).toString();
                                    var act = switch (StringArgumentType.getString(c, "act")) {
                                        case "start" -> ServerboundPlayerActionPacket.Action.START_DESTROY_BLOCK;
                                        case "stop" -> ServerboundPlayerActionPacket.Action.STOP_DESTROY_BLOCK;
                                        default -> ServerboundPlayerActionPacket.Action.ABORT_DESTROY_BLOCK;
                                    };
                                    p.connection.handlePlayerAction(new ServerboundPlayerActionPacket(act, pos, Direction.UP, seq++));
                                    say("mine " + StringArgumentType.getString(c, "act") + " " + before + " -> " + p.level().getBlockState(pos));
                                    return 1;
                                })))))))
                .then(Commands.literal("slot").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("n", IntegerArgumentType.integer(0, 8)).executes(c -> {
                            ServerPlayer p = player(c, "name");
                            p.connection.handleSetCarriedItem(new net.minecraft.network.protocol.game.ServerboundSetCarriedItemPacket(IntegerArgumentType.getInteger(c, "n")));
                            say("slot " + info(p) + " hand=" + p.getMainHandItem());
                            return 1;
                        }))))
                // B880: a snapshot of what a round can leave behind (K46), and a block histogram of a box (K39).
                .then(Commands.literal("snap").then(Commands.argument("label", StringArgumentType.word()).executes(c -> {
                    MinecraftServer srv = c.getSource().getServer();
                    ServerLevel l = srv.overworld();
                    var b = l.getWorldBorder();
                    StringBuilder o = new StringBuilder("snap " + StringArgumentType.getString(c, "label"));
                    o.append(String.format(" border{size=%.1f centre=%.1f,%.1f damage=%.2f buffer=%.1f warnBlocks=%d warnTime=%d lerp=%d}", b.getSize(), b.getCenterX(),
                            b.getCenterZ(), b.getDamagePerBlock(), b.getSafeZone(), b.getWarningBlocks(), b.getWarningTime(), b.getLerpTime()));
                    var sb = srv.getScoreboard();
                    o.append(" display{");
                    for (net.minecraft.world.scores.DisplaySlot slot : net.minecraft.world.scores.DisplaySlot.values()) {
                        var obj = sb.getDisplayObjective(slot);
                        if (obj != null) o.append(slot.getSerializedName()).append('=').append(obj.getName()).append(' ');
                    }
                    o.append("} objectives=").append(sb.getObjectives().size());
                    o.append(" teams=").append(sb.getPlayerTeams().stream().map(t -> t.getName() + t.getPlayers().stream().sorted().toList()).sorted().toList());
                    o.append(" forceloaded=").append(l.getForceLoadedChunks().size());
                    Map<String, Integer> ents = new java.util.TreeMap<>();
                    for (Entity e : l.getAllEntities()) {
                        if (!(e instanceof ServerPlayer)) ents.merge(e.getType().toShortString() + (e.entityTags().isEmpty() ? "" : e.entityTags().stream().sorted().toList().toString()), 1, Integer::sum);
                    }
                    o.append(" entities=").append(ents);
                    o.append(" spawn=").append(l.getRespawnData().pos().toShortString());
                    say(o.toString());
                    for (ServerPlayer p : srv.getPlayerList().getPlayers()) {
                        StringBuilder q = new StringBuilder("snapp " + StringArgumentType.getString(c, "label") + " " + p.getScoreboardName());
                        q.append(" mode=").append(p.gameMode.getGameModeForPlayer().getName());
                        q.append(" tags=").append(p.entityTags().stream().sorted().toList());
                        q.append(" team=").append(p.getTeam() == null ? "-" : p.getTeam().getName());
                        q.append(" attrs=");
                        net.minecraft.core.registries.BuiltInRegistries.ATTRIBUTE.listElements().forEach(h -> {
                            var inst = p.getAttribute(h);
                            if (inst != null && (inst.getModifiers().size() > 0 || inst.getBaseValue() != h.value().getDefaultValue())) {
                                q.append(h.getRegisteredName()).append('=').append(inst.getBaseValue()).append('/').append(inst.getValue())
                                        .append(inst.getModifiers().stream().map(m -> m.id().toString()).toList()).append(' ');
                            }
                        });
                        q.append(" effects=").append(p.getActiveEffects().stream().map(e -> e.getEffect().getRegisteredName() + ":" + e.getDuration()).sorted().toList());
                        q.append(" respawn=").append(p.getRespawnConfig() == null ? "-" : p.getRespawnConfig().toString());
                        q.append(String.format(" hp=%.1f pos=%.1f,%.1f,%.1f", p.getHealth(), p.getX(), p.getY(), p.getZ()));
                        say(q.toString());
                    }
                    return 1;
                })))
                .then(Commands.literal("count").then(Commands.argument("x1", IntegerArgumentType.integer()).then(Commands.argument("y1", IntegerArgumentType.integer())
                        .then(Commands.argument("z1", IntegerArgumentType.integer()).then(Commands.argument("x2", IntegerArgumentType.integer())
                                .then(Commands.argument("y2", IntegerArgumentType.integer()).then(Commands.argument("z2", IntegerArgumentType.integer()).executes(c -> {
                                    ServerLevel l = c.getSource().getServer().overworld();
                                    Map<String, Integer> m = new java.util.TreeMap<>();
                                    for (BlockPos pos : BlockPos.betweenClosed(IntegerArgumentType.getInteger(c, "x1"), IntegerArgumentType.getInteger(c, "y1"),
                                            IntegerArgumentType.getInteger(c, "z1"), IntegerArgumentType.getInteger(c, "x2"), IntegerArgumentType.getInteger(c, "y2"),
                                            IntegerArgumentType.getInteger(c, "z2"))) {
                                        m.merge(l.isLoaded(pos) ? l.getBlockState(pos).getBlock().toString().replace("Block{minecraft:", "").replace("}", "") : "unloaded", 1, Integer::sum);
                                    }
                                    say("count " + m);
                                    return 1;
                                }))))))))
                .then(Commands.literal("halt").executes(c -> {
                    WALK.clear();
                    return 1;
                }))
                .then(Commands.literal("physics").then(Commands.argument("on", IntegerArgumentType.integer()).executes(c -> {
                    physics = IntegerArgumentType.getInteger(c, "on") == 1;
                    return 1;
                })))
                .then(Commands.literal("watch").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("on", IntegerArgumentType.integer()).executes(c -> {
                            String n = StringArgumentType.getString(c, "name");
                            if (IntegerArgumentType.getInteger(c, "on") == 1) WATCH.add(n); else WATCH.remove(n);
                            return 1;
                        }))))
                .then(Commands.literal("pcount").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.literal("start").executes(c -> {
                            PCOUNT.put(StringArgumentType.getString(c, "name"), new java.util.TreeMap<>());
                            return 1;
                        }))
                        .then(Commands.literal("stop").then(Commands.argument("ticks", IntegerArgumentType.integer(1)).executes(c -> {
                            String n = StringArgumentType.getString(c, "name");
                            Map<String, Integer> m = PCOUNT.remove(n);
                            int total = m == null ? 0 : m.values().stream().mapToInt(Integer::intValue).sum();
                            say("pcount " + n + " total=" + total + " perTick=" + String.format("%.2f", total / (double) IntegerArgumentType.getInteger(c, "ticks")) + " " + m);
                            return 1;
                        })))))
                .then(Commands.literal("every").then(Commands.argument("n", IntegerArgumentType.integer(1))
                        .then(Commands.argument("command", StringArgumentType.greedyString()).executes(c -> {
                            everyCmd = StringArgumentType.getString(c, "command");
                            everyLeft = IntegerArgumentType.getInteger(c, "n");
                            EVERY.clear();
                            return 1;
                        }))))
                .then(Commands.literal("ent").then(Commands.argument("tag", StringArgumentType.word()).executes(c -> {
                    Entity e = tagged(c.getSource(), StringArgumentType.getString(c, "tag"));
                    ServerPlayer seeker = c.getSource().getServer().getPlayerList().getPlayers().isEmpty() ? null : c.getSource().getServer().getPlayerList().getPlayers().get(0);
                    say("ent " + e.getType().toShortString() + " bbox=" + e.getBoundingBox() + " pickable=" + e.isPickable() + " collidable="
                            + e.canBeCollidedWith(seeker) + " attackable=" + e.isAttackable() + " hitByProjectile=" + e.canBeHitByProjectile()
                            + " invisible=" + e.isInvisible() + (seeker == null ? "" : " invisibleTo(" + seeker.getScoreboardName() + ")=" + e.isInvisibleTo(seeker)));
                    return 1;
                })))
                .then(Commands.literal("pinfo").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("seeker", StringArgumentType.word()).executes(c -> {
                            ServerPlayer p = player(c, "name");
                            ServerPlayer q = player(c, "seeker");
                            say("pinfo " + p.getScoreboardName() + " bbox=" + p.getBoundingBox() + " invisible=" + p.isInvisible() + " invisibleTo("
                                    + q.getScoreboardName() + ")=" + p.isInvisibleTo(q) + " pickable=" + p.isPickable() + " glowing=" + p.isCurrentlyGlowing()
                                    + " blockReach=" + p.blockInteractionRange() + " entityReach=" + p.entityInteractionRange());
                            return 1;
                        }))))
                .then(Commands.literal("shoot").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("x", FloatArgumentType.floatArg()).then(Commands.argument("y", FloatArgumentType.floatArg())
                                .then(Commands.argument("z", FloatArgumentType.floatArg()).then(Commands.argument("power", FloatArgumentType.floatArg()).executes(c -> {
                                    ServerPlayer p = player(c, "name");
                                    ServerLevel l = (ServerLevel) p.level();
                                    var arrow = new net.minecraft.world.entity.projectile.arrow.Arrow(l, p, new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.ARROW),
                                            new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.BOW));
                                    double dx = FloatArgumentType.getFloat(c, "x") - p.getX();
                                    double dy = FloatArgumentType.getFloat(c, "y") - p.getEyeY();
                                    double dz = FloatArgumentType.getFloat(c, "z") - p.getZ();
                                    arrow.shoot(dx, dy, dz, FloatArgumentType.getFloat(c, "power"), 0f);
                                    arrow.addTag("b880.arrow");
                                    l.addFreshEntity(arrow);
                                    say("shoot " + p.getScoreboardName() + " arrow#" + arrow.getId());
                                    return 1;
                                })))))))
                .then(Commands.literal("menu").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    say("menu " + player(c, "name").containerMenu.getClass().getSimpleName());
                    return 1;
                })))
                .then(Commands.literal("void").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    ServerPlayer v = player(c, "name");
                    ServerLevel l = (ServerLevel) v.level();
                    v.hurtServer(l, l.damageSources().fellOutOfWorld(), 1000f);
                    say("void " + info(v));
                    return 1;
                })))
                .then(Commands.literal("respawn").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    ServerPlayer p = player(c, "name");
                    p.connection.handleClientCommand(new ServerboundClientCommandPacket(ServerboundClientCommandPacket.Action.PERFORM_RESPAWN));
                    ServerPlayer q = c.getSource().getServer().getPlayerList().getPlayerByName(p.getScoreboardName());
                    q.connection.handleAcceptPlayerLoad(new ServerboundPlayerLoadedPacket());
                    say("respawned " + info(q));
                    return 1;
                })))
                .then(Commands.literal("use").then(Commands.argument("name", StringArgumentType.word()).executes(c -> {
                    ServerPlayer p = player(c, "name");
                    p.connection.handleUseItem(new ServerboundUseItemPacket(InteractionHand.MAIN_HAND, seq++, p.getYRot(), p.getXRot()));
                    say("use using=" + p.isUsingItem() + " " + info(p));
                    return 1;
                })))
                .then(Commands.literal("useon").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("x", IntegerArgumentType.integer()).then(Commands.argument("y", IntegerArgumentType.integer())
                                .then(Commands.argument("z", IntegerArgumentType.integer()).executes(c -> {
                                    ServerPlayer p = player(c, "name");
                                    BlockPos pos = new BlockPos(IntegerArgumentType.getInteger(c, "x"), IntegerArgumentType.getInteger(c, "y"),
                                            IntegerArgumentType.getInteger(c, "z"));
                                    BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(pos).add(0, 0.5, 0), Direction.UP, pos, false);
                                    p.connection.handleUseItemOn(new ServerboundUseItemOnPacket(InteractionHand.MAIN_HAND, hit, seq++));
                                    say("useon " + p.level().getBlockState(pos) + " above=" + p.level().getBlockState(pos.above()));
                                    return 1;
                                }))))))
                .then(Commands.literal("break").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("x", IntegerArgumentType.integer()).then(Commands.argument("y", IntegerArgumentType.integer())
                                .then(Commands.argument("z", IntegerArgumentType.integer()).executes(c -> {
                                    ServerPlayer p = player(c, "name");
                                    BlockPos pos = new BlockPos(IntegerArgumentType.getInteger(c, "x"), IntegerArgumentType.getInteger(c, "y"),
                                            IntegerArgumentType.getInteger(c, "z"));
                                    String before = p.level().getBlockState(pos).toString();
                                    p.connection.handlePlayerAction(new ServerboundPlayerActionPacket(
                                            ServerboundPlayerActionPacket.Action.START_DESTROY_BLOCK, pos, Direction.UP, seq++));
                                    say("break " + before + " -> " + p.level().getBlockState(pos));
                                    return 1;
                                }))))))
                .then(Commands.literal("as").then(Commands.argument("name", StringArgumentType.word())
                        .then(Commands.argument("command", StringArgumentType.greedyString()).executes(c -> {
                            ServerPlayer p = player(c, "name");
                            String cmd = StringArgumentType.getString(c, "command");
                            String who = p.getScoreboardName();
                            CommandSourceStack src = p.createCommandSourceStack().withCallback((ok, v) -> say("as " + who + " /" + cmd + " -> " + (ok ? v : -1)));
                            c.getSource().getServer().getCommands().performPrefixedCommand(src, cmd);
                            return 1;
                        }))))
                .then(Commands.literal("log").then(Commands.argument("text", ComponentArgument.textComponent(ctx)).executes(c -> {
                    long t = c.getSource().getServer().overworld().getGameTime();
                    String who = c.getSource().getEntity() == null ? "-" : c.getSource().getEntity().getScoreboardName();
                    System.out.println("B880LOG t=" + t + " as=" + who + " " + ComponentArgument.getResolvedComponent(c, "text").getString());
                    return 1;
                })))
                .then(Commands.literal("time").then(Commands.argument("n", IntegerArgumentType.integer(1))
                        .then(Commands.argument("command", StringArgumentType.greedyString()).executes(c -> {
                    String cmd = StringArgumentType.getString(c, "command");
                    PENDING.add(cmd);
                    PENDING_N.add(IntegerArgumentType.getInteger(c, "n"));
                    return 1;
                }))))
                .then(Commands.literal("perf").then(Commands.literal("start").executes(c -> {
                    TICKS.clear();
                    perf = true;
                    return 1;
                })).then(Commands.literal("stop").then(Commands.argument("label", StringArgumentType.word()).executes(c -> {
                    perf = false;
                    long[] t = TICKS.stream().mapToLong(Long::longValue).toArray();
                    Arrays.sort(t);
                    double mean = Arrays.stream(t).average().orElse(0) / 1e6;
                    say(String.format("perf %s n=%d mean=%.3f median=%.3f p95=%.3f max=%.3f", StringArgumentType.getString(c, "label"), t.length,
                            mean, t.length > 0 ? t[t.length / 2] / 1e6 : 0, t.length > 0 ? t[(int) (t.length * 0.95)] / 1e6 : 0,
                            t.length > 0 ? t[t.length - 1] / 1e6 : 0));
                    return 1;
                })))));
    }
}
