package dev.mcsupermods.paper.games;

import dev.mcsupermods.paper.games.GameFile.Box;
import dev.mcsupermods.paper.games.GameFile.Pos;
import dev.mcsupermods.paper.games.GameFile.Protect;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.type.Bed;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockMultiPlaceEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.player.PlayerBucketEmptyEvent;
import org.bukkit.event.player.PlayerBucketFillEvent;
import org.bukkit.scoreboard.Team;

/**
 * {@code protect_blocks} (B780 P11): in the game's dimension no block is broken or placed outside what the game's
 * mechanics allow. Breaking, placing, buckets and explosions are cancelled by the file's boxes:
 *
 * <ul>
 *   <li>A player in the round being played (the round's {@code in} tag while the state is playing) may break a block in a
 *       {@code break} box (the floor, a mine, a team's bed, their own plot) and place a block in a {@code place} box (their
 *       own plot, the play area). A block a player placed in a {@code place} box this round may be broken again.</li>
 *   <li>A plot box is only its builder's: the player whose plot score is the box's number. A bed box is the bed's foot;
 *       either half of the bed may be broken, but not by the bed's own team.</li>
 *   <li>Anyone else, and anyone while the game waits, counts down or ends (the lobby), breaks and places nothing. Players
 *       in creative mode are left alone: that is how a map is built.</li>
 *   <li>An explosion breaks only blocks placed this round and blocks in a floor or mine box.</li>
 * </ul>
 *
 * Each check is a few box tests and the player's tags and scores: about 2.5 to 3.9 microseconds on average with 16 stand-ins (B784,
 * against 130 ns for the box tests alone in P11), well under a tenth of a millisecond a tick. No move event is used. The
 * checks' count and time are logged when the plugin is disabled.
 */
public final class BlockProtection implements Extra {
    private final GameContext context;
    private final Protect protect;
    /** Blocks placed by players in a {@code place} box this round, which may be broken again. */
    private final Set<Long> placed = new HashSet<>();
    private final AtomicLong checks = new AtomicLong();
    private final AtomicLong nanos = new AtomicLong();
    /** Whether a box names a team (a bed): only then is the actor's team looked up. */
    private final boolean teams;

    public BlockProtection(GameContext context, Protect protect) {
        this.context = context;
        this.protect = protect;
        this.teams = protect.breaks().stream().anyMatch(box -> box.team().isPresent());
    }

    @Override
    public String setting() {
        return "protect_blocks";
    }

    /** Who acts: whether they are in the round being played, their plot number and their team. */
    public record Actor(boolean playing, OptionalInt plot, Optional<String> team) {}

    /**
     * Whether {@code actor} may break the block at {@code x y z}. {@code bedFoot} is the foot of the bed the block is part
     * of, if it is a bed; {@code placedThisRound} whether a player placed it in a {@code place} box this round.
     */
    public static boolean mayBreak(Protect protect, Actor actor, int x, int y, int z, Optional<Pos> bedFoot, boolean placedThisRound) {
        if (!actor.playing()) {
            return false;
        }
        if (placedThisRound && inAny(protect.places(), actor, x, y, z)) {
            return true;
        }
        for (Box box : protect.breaks()) {
            if (box.what().equals("bed")) {
                if (bedFoot.isPresent() && box.contains(bedFoot.get().x(), bedFoot.get().y(), bedFoot.get().z())
                        && !(box.team().isPresent() && box.team().equals(actor.team()))) {
                    return true;
                }
                continue;
            }
            if (box.contains(x, y, z) && owns(box, actor)) {
                return true;
            }
        }
        return false;
    }

    /** Whether {@code actor} may place a block at {@code x y z}. */
    public static boolean mayPlace(Protect protect, Actor actor, int x, int y, int z) {
        return actor.playing() && inAny(protect.places(), actor, x, y, z);
    }

    /** Whether an explosion may break the block at {@code x y z}. */
    public static boolean mayExplode(Protect protect, int x, int y, int z, boolean placedThisRound) {
        if (placedThisRound) {
            return true;
        }
        for (Box box : protect.breaks()) {
            if ((box.what().equals("floor") || box.what().equals("mine")) && box.contains(x, y, z)) {
                return true;
            }
        }
        return false;
    }

    private static boolean inAny(List<Box> boxes, Actor actor, int x, int y, int z) {
        for (Box box : boxes) {
            if (box.contains(x, y, z) && owns(box, actor)) {
                return true;
            }
        }
        return false;
    }

    /** A plot box is its builder's only; every other box is anyone's. */
    private static boolean owns(Box box, Actor actor) {
        return box.plot().isEmpty() || (actor.plot().isPresent() && actor.plot().getAsInt() == box.plot().getAsInt());
    }

    /** The foot of the bed {@code data} at {@code x y z} is part of, if it is a bed. */
    public static Optional<Pos> bedFoot(BlockData data, int x, int y, int z) {
        if (!(data instanceof Bed bed)) {
            return Optional.empty();
        }
        if (bed.getPart() == Bed.Part.FOOT) {
            return Optional.of(new Pos(x, y, z));
        }
        BlockFace facing = bed.getFacing();
        return Optional.of(new Pos(x - facing.getModX(), y, z - facing.getModZ()));
    }

    static long key(int x, int y, int z) {
        return ((long) (x & 0x3FFFFFF) << 38) | ((long) (z & 0x3FFFFFF) << 12) | (y & 0xFFF);
    }

    /** Whether the game protects what {@code player} does in {@code block}'s world. */
    private boolean guards(Player player, Block block) {
        return context.isGameWorld(block.getWorld()) && player.getGameMode() != GameMode.CREATIVE && player.getGameMode() != GameMode.SPECTATOR;
    }

    private Actor actor(Player player) {
        boolean playing = context.inPlay(player);
        OptionalInt plot = protect.plotObjective().isPresent() ? GameContext.score(protect.plotObjective().get(), player.getName())
                : OptionalInt.empty();
        Team team = teams ? Bukkit.getScoreboardManager().getMainScoreboard().getEntryTeam(player.getName()) : null;
        return new Actor(playing, plot, team == null ? Optional.empty() : Optional.of(team.getName()));
    }

    private boolean breakAllowed(Player player, Block block) {
        long start = System.nanoTime();
        try {
            return mayBreak(protect, actor(player), block.getX(), block.getY(), block.getZ(),
                    bedFoot(block.getBlockData(), block.getX(), block.getY(), block.getZ()),
                    placed.contains(key(block.getX(), block.getY(), block.getZ())));
        } finally {
            count(start);
        }
    }

    private boolean placeAllowed(Player player, Block block) {
        long start = System.nanoTime();
        try {
            return mayPlace(protect, actor(player), block.getX(), block.getY(), block.getZ());
        } finally {
            count(start);
        }
    }

    private void count(long start) {
        nanos.addAndGet(System.nanoTime() - start);
        checks.incrementAndGet();
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onBreak(BlockBreakEvent event) {
        Block block = event.getBlock();
        if (!guards(event.getPlayer(), block)) {
            return;
        }
        if (!breakAllowed(event.getPlayer(), block)) {
            event.setCancelled(true);
            return;
        }
        placed.remove(key(block.getX(), block.getY(), block.getZ()));
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onPlace(BlockPlaceEvent event) {
        if (!guards(event.getPlayer(), event.getBlock())) {
            return;
        }
        List<BlockState> states = event instanceof BlockMultiPlaceEvent multi ? multi.getReplacedBlockStates()
                : List.of(event.getBlockReplacedState());
        for (BlockState state : states) {
            if (!placeAllowed(event.getPlayer(), state.getBlock())) {
                event.setCancelled(true);
                return;
            }
        }
        for (BlockState state : states) {
            placed.add(key(state.getX(), state.getY(), state.getZ()));
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onBucketEmpty(PlayerBucketEmptyEvent event) {
        Block block = event.getBlock();
        if (!guards(event.getPlayer(), block)) {
            return;
        }
        if (!placeAllowed(event.getPlayer(), block)) {
            event.setCancelled(true);
            return;
        }
        placed.add(key(block.getX(), block.getY(), block.getZ()));
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onBucketFill(PlayerBucketFillEvent event) {
        Block block = event.getBlock();
        if (guards(event.getPlayer(), block) && !breakAllowed(event.getPlayer(), block)) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onEntityExplode(EntityExplodeEvent event) {
        if (context.isGameWorld(event.getEntity().getWorld())) {
            filter(event.blockList());
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onBlockExplode(BlockExplodeEvent event) {
        if (context.isGameWorld(event.getBlock().getWorld())) {
            filter(event.blockList());
        }
    }

    private void filter(List<Block> blocks) {
        long start = System.nanoTime();
        blocks.removeIf(b -> !mayExplode(protect, b.getX(), b.getY(), b.getZ(), placed.contains(key(b.getX(), b.getY(), b.getZ()))));
        count(start);
    }

    @Override
    public void stateChanged(int from, int to) {
        // A round's placed blocks are its own: the list starts empty with each round.
        if (to == context.watch().round().playing() || to == context.watch().round().waiting()) {
            placed.clear();
        }
    }

    @Override
    public void disable() {
        long n = checks.get();
        if (n > 0) {
            context.log().info(context.file().name() + ": protect_blocks made " + n + " checks, " + (nanos.get() / n) + " ns each on average");
        }
    }

    /** How many checks were made and their total time (tests and the run's report). */
    long[] measured() {
        return new long[] {checks.get(), nanos.get()};
    }
}
