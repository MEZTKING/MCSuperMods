package dev.mcsupermods.paper.games;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.bukkit.Chunk;
import org.bukkit.ChunkSnapshot;
import org.bukkit.World;
import org.bukkit.block.BlockState;
import org.bukkit.block.data.BlockData;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.world.ChunkLoadEvent;

/**
 * {@code fresh_world} (B780 P14, as built: see the note below): each round is played in a fresh copy of the game's world.
 *
 * <p>The game's data pack names its dimension in every command that places, teleports or resets something (its start
 * spots, floors, chests, lobby and border all run {@code in <dimension>}), and the round engine stays the data pack's. A
 * round played in a second world would have the data pack act in the first. So the copy is kept the other way round: when
 * a round's countdown starts (or the round starts with no countdown) the runtime takes a copy of every loaded chunk of the
 * game's world, and of each chunk that loads while the round lasts (its blocks, and its block entities with their
 * contents), keeps those chunks loaded, and when the round is over (the game back to waiting, or counting down the next
 * round) puts every block that differs back from the copy, puts the block entities back, removes what the round left
 * lying about (dropped items, arrows, experience, lit TNT, falling blocks, boats: any entity new since the copy that is
 * not a player and carries no tag; the data pack tags what it summons) and drops the copy. Blocks a command changed are
 * put back too: the copy is compared, not a list of events. A countdown that stops before a round is played puts nothing
 * back.
 *
 * <p>Limits: mobs killed in the round are not brought back; a chunk first generated during the round is fresh already and
 * is kept as it is; a server stopped during a round keeps the round's changes. The validator refuses the setting with
 * own islands, kept changes and a main lobby (ADR 0134 D5). Folia, whose regions replace the world calls this uses, is
 * refused by the runtime as a whole (D8).
 */
public final class FreshWorld implements Extra {
    private final GameContext context;
    private final Map<Long, Saved> saved = new HashMap<>();
    private World world;
    private boolean active;
    private boolean played;

    /** A chunk's copy: its blocks, its block entities and the entities it held. */
    record Saved(ChunkSnapshot blocks, List<BlockState> tiles, Set<UUID> entities) {}

    public FreshWorld(GameContext context) {
        this.context = context;
    }

    @Override
    public String setting() {
        return "fresh_world";
    }

    /** Whether a change of state from {@code from} to {@code to} starts a copy, ends a round, or neither. */
    enum Step {
        COPY, PUT_BACK, DROP, NONE
    }

    /** What the runtime does when the round's state goes from {@code from} to {@code to}. */
    static Step step(GameFile.Round round, boolean active, boolean played, int from, int to) {
        boolean wasUnderWay = from == round.playing() || from == round.ending();
        boolean nowBefore = to == round.waiting() || to == round.countdown();
        if (active && wasUnderWay && nowBefore) {
            return played ? Step.PUT_BACK : Step.DROP;
        }
        if (active && from == round.countdown() && to == round.waiting()) {
            return Step.DROP;
        }
        if (!active && from == round.waiting() && (to == round.countdown() || to == round.playing())) {
            return Step.COPY;
        }
        return Step.NONE;
    }

    @Override
    public void stateChanged(int from, int to) {
        GameFile.Round round = context.watch().round();
        if (to == round.playing()) {
            played = true;
        }
        switch (step(round, active, played, from, to)) {
            case COPY -> copy();
            case PUT_BACK -> {
                putBack();
                if (to == round.countdown()) {
                    copy();
                }
            }
            case DROP -> release();
            case NONE -> {}
        }
    }

    /** Copies every loaded chunk of the game's world. */
    void copy() {
        world = context.world();
        if (world == null) {
            context.log().warn(context.file().name() + ": fresh_world: the game's world " + context.file().dimension()
                    + " is not loaded, so this round is not copied");
            return;
        }
        long start = System.nanoTime();
        saved.clear();
        active = true;
        played = context.watch().playing();
        for (Chunk chunk : world.getLoadedChunks()) {
            save(chunk);
        }
        context.log().info(context.file().name() + ": fresh_world: copied " + saved.size() + " chunks for the round in "
                + (System.nanoTime() - start) / 1_000_000 + " ms");
    }

    private void save(Chunk chunk) {
        long key = chunk.getChunkKey();
        if (saved.containsKey(key)) {
            return;
        }
        Set<UUID> entities = new HashSet<>();
        for (Entity entity : chunk.getEntities()) {
            entities.add(entity.getUniqueId());
        }
        List<BlockState> tiles = new ArrayList<>(List.of(chunk.getTileEntities(true)));
        saved.put(key, new Saved(chunk.getChunkSnapshot(false, false, false), tiles, entities));
        chunk.addPluginChunkTicket(context.plugin());
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onChunkLoad(ChunkLoadEvent event) {
        if (active && event.getWorld().equals(world)) {
            save(event.getChunk());
        }
    }

    /** Puts every block of the copied chunks back as it was, then drops the copy. */
    void putBack() {
        if (world == null) {
            release();
            return;
        }
        long start = System.nanoTime();
        // No more copies while putting back: a block put back can load a neighbouring chunk (found on the server, B784).
        active = false;
        int min = world.getMinHeight();
        int max = world.getMaxHeight();
        int blocks = 0;
        int removed = 0;
        for (Saved copy : List.copyOf(saved.values())) {
            Chunk chunk = world.getChunkAt(copy.blocks().getX(), copy.blocks().getZ());
            ChunkSnapshot now = chunk.getChunkSnapshot(false, false, false);
            blocks += putBack(chunk, copy.blocks(), now, min, max);
            for (BlockState tile : copy.tiles()) {
                tile.update(true, false);
            }
            for (Entity entity : chunk.getEntities()) {
                if (isLeftOver(entity, copy.entities())) {
                    entity.remove();
                    removed++;
                }
            }
        }
        context.log().info(context.file().name() + ": fresh_world: put back " + blocks + " blocks in " + saved.size()
                + " chunks and removed " + removed + " things left lying about, in " + (System.nanoTime() - start) / 1_000_000 + " ms");
        release();
    }

    /** Puts back the blocks of one chunk that differ from its copy; returns how many. */
    private static int putBack(Chunk chunk, ChunkSnapshot copy, ChunkSnapshot now, int min, int max) {
        int count = 0;
        int sections = (max - min) >> 4;
        for (int s = 0; s < sections; s++) {
            if (copy.isSectionEmpty(s) && now.isSectionEmpty(s)) {
                continue;
            }
            int bottom = min + (s << 4);
            for (int y = bottom; y < bottom + 16; y++) {
                for (int x = 0; x < 16; x++) {
                    for (int z = 0; z < 16; z++) {
                        BlockData was = copy.getBlockData(x, y, z);
                        if (!was.equals(now.getBlockData(x, y, z))) {
                            chunk.getBlock(x, y, z).setBlockData(was, false);
                            count++;
                        }
                    }
                }
            }
        }
        return count;
    }

    /** Whether {@code entity} is something the round left lying about: new, not a player, carrying no tag. */
    static boolean isLeftOver(Entity entity, Set<UUID> before) {
        return !(entity instanceof Player) && !before.contains(entity.getUniqueId()) && entity.getScoreboardTags().isEmpty()
                && entity.getPassengers().stream().noneMatch(p -> p instanceof Player);
    }

    /** Lets the copied chunks go and forgets the copy. */
    void release() {
        if (world != null) {
            for (Saved copy : saved.values()) {
                world.removePluginChunkTicket(copy.blocks().getX(), copy.blocks().getZ(), context.plugin());
            }
        }
        saved.clear();
        active = false;
        played = false;
    }

    @Override
    public void disable() {
        release();
    }
}
