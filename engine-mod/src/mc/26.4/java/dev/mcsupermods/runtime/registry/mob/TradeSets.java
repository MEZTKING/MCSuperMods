package dev.mcsupermods.runtime.registry.mob;

import com.google.common.collect.ImmutableSet;
import it.unimi.dsi.fastutil.ints.Int2ObjectOpenHashMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.function.Predicate;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.util.RandomSource;
import net.minecraft.util.Unit;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.ai.village.poi.PoiType;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.trading.MerchantOffer;
import net.minecraft.world.item.trading.MerchantOffers;
import net.minecraft.world.item.trading.TradeSet;
import net.minecraft.world.item.trading.VillagerTrade;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.storage.loot.LootContext;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSets;
import net.minecraft.world.level.storage.loot.parameters.LootContextParams;

/**
 * Version seam (ADR 0038 D2, ADR 0098, ADR 0158 D8 and A7): vanilla's data-driven trades, the trade sets that
 * {@code msm:trader} levels and a {@code villager_profession}'s levels name. 26.x: the {@code trade_set} registry, drawn
 * with vanilla's rules in a {@code VILLAGER_TRADE} loot context (B469); a profession carries its five level trade sets.
 */
public final class TradeSets {
    private TradeSets() {}

    /** Why data-driven trades are left out on this version, or empty: 26.x has them. */
    public static Optional<String> leftOut() {
        return Optional.empty();
    }

    /** Adds one draw of the trade set {@code id} to {@code out}; false when no such set is loaded. */
    public static boolean draw(ServerLevel server, Entity self, Identifier id, MerchantOffers out) {
        ResourceKey<TradeSet> key = ResourceKey.create(Registries.TRADE_SET, id);
        Optional<TradeSet> set = server.registryAccess().lookupOrThrow(Registries.TRADE_SET).getOptional(key);
        if (set.isEmpty()) {
            return false;
        }
        drawOffers(server, self, set.get(), out, null);
        return true;
    }

    /**
     * Adds the offers of one draw from {@code set} to {@code out}, as a villager's: the set's number of trades, picked at
     * random (without repeats unless the set allows duplicates); a trade whose {@code getOffer} gives nothing (its
     * {@code merchant_predicate} or item filter refuses) is skipped and its id added to {@code dropped} when given.
     * Returns the number added.
     */
    public static int drawOffers(ServerLevel server, Entity self, TradeSet set, MerchantOffers out, List<String> dropped) {
        LootContext context = new LootContext.Builder(new LootParams.Builder(server)
                .withParameter(LootContextParams.ORIGIN, self.position())
                .withParameter(LootContextParams.THIS_ENTITY, self)
                .withParameter(LootContextParams.ADDITIONAL_COST_COMPONENT_ALLOWED, Unit.INSTANCE)
                .create(LootContextParamSets.VILLAGER_TRADE)).create(set.randomSequence());
        int wanted = set.calculateNumberOfTrades(context);
        List<Holder<VillagerTrade>> pool = new ArrayList<>();
        set.trades().forEach(pool::add);
        RandomSource random = context.getRandom();
        int added = 0;
        while (added < wanted && !pool.isEmpty()) {
            int i = random.nextInt(pool.size());
            Holder<VillagerTrade> trade = pool.get(i);
            MerchantOffer offer = trade.value().getOffer(context);
            if (offer == null || !set.allowDuplicates()) {
                pool.remove(i);
            }
            if (offer == null) {
                if (dropped != null) {
                    dropped.add(trade.unwrapKey().map(k -> k.identifier().toString()).orElse("(inline trade)"));
                }
                continue;
            }
            out.add(offer);
            added++;
        }
        return added;
    }

    /**
     * A villager profession whose level {@code n} (from 1) draws from {@code tradeSets.get(n - 1)}; {@code leftOut} hears
     * what this version cannot keep (nothing on 26.x).
     */
    public static VillagerProfession profession(Component name, Predicate<Holder<PoiType>> heldJobSite,
            Predicate<Holder<PoiType>> acquirableJobSite, ImmutableSet<Item> requestedItems, ImmutableSet<Block> secondaryPoi,
            SoundEvent workSound, List<Identifier> tradeSets, Consumer<String> leftOut) {
        Int2ObjectOpenHashMap<ResourceKey<TradeSet>> sets = new Int2ObjectOpenHashMap<>();
        for (int level = 1; level <= tradeSets.size(); level++) {
            sets.put(level, ResourceKey.create(Registries.TRADE_SET, tradeSets.get(level - 1)));
        }
        return new VillagerProfession(name, heldJobSite, acquirableJobSite, requestedItems, secondaryPoi, workSound, sets);
    }
}
