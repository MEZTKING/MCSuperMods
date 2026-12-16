package dev.mcsupermods.runtime.registry.mob;

import com.google.common.collect.ImmutableSet;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.function.Predicate;
import net.minecraft.core.Holder;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.ai.village.poi.PoiType;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.trading.MerchantOffers;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2, ADR 0098, ADR 0158 D8 and A7): vanilla's data-driven trades, the trade sets that
 * {@code msm:trader} levels and a {@code villager_profession}'s levels name. 1.21.11: there is no {@code trade_set}
 * registry (a villager's trades are vanilla's own table, checked with {@code javap}, 2026-12-16), so the feature is left
 * out at load: a mob with {@code msm:trader} registers without trading (one warning each), and a profession registers
 * with no trades (one warning each when it names trade sets).
 */
public final class TradeSets {
    private TradeSets() {}

    private static final String LEFT_OUT = "data-driven trades (trade sets) are not on this older version of Minecraft";

    /** Why data-driven trades are left out on this version. */
    public static Optional<String> leftOut() {
        return Optional.of(LEFT_OUT + "; the mob does not trade");
    }

    /** Never called here ({@link #leftOut} keeps every mob from trading); draws nothing. */
    public static boolean draw(ServerLevel server, Entity self, Identifier id, MerchantOffers out) {
        return false;
    }

    /**
     * A villager profession with no trades; {@code leftOut} hears that its trade sets are not kept ({@code MsmProfessions}
     * passes one that records only the sets the definition names, not the defaults).
     */
    public static VillagerProfession profession(Component name, Predicate<Holder<PoiType>> heldJobSite,
            Predicate<Holder<PoiType>> acquirableJobSite, ImmutableSet<Item> requestedItems, ImmutableSet<Block> secondaryPoi,
            SoundEvent workSound, List<Identifier> tradeSets, Consumer<String> leftOut) {
        if (!tradeSets.isEmpty()) {
            leftOut.accept("trade sets: " + LEFT_OUT + "; villagers with this job do not trade");
        }
        return new VillagerProfession(name, heldJobSite, acquirableJobSite, requestedItems, secondaryPoi, workSound);
    }
}
