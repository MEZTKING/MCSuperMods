package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.loader.DefinitionException;
import dev.mcsupermods.runtime.loader.MsmSoundType;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockBehaviour;

/**
 * Version seam (ADR 0038 D2): gives block properties the sound of a {@code sound_type}.
 * 1.21.11 (ADR 0158): the name is the vanilla {@link SoundType} constant of the same name in lower case, from a table
 * of the version's 123 public static {@code SoundType} fields (the silent {@code empty} included; their names read with
 * {@code javap}, 2026-12-16), not from the fields' names at run time: the game is obfuscated on 1.21.11 outside the
 * development run. A name with no such constant (one 26.x added) is a load error that skips the block.
 */
final class BlockSounds {
    private BlockSounds() {}

    /** Every vanilla sound type by its lower-case name. */
    static final Map<String, SoundType> BY_NAME = byName();

    private static Map<String, SoundType> byName() {
        Map<String, SoundType> out = new TreeMap<>();
        out.put("empty", SoundType.EMPTY);
        out.put("wood", SoundType.WOOD);
        out.put("gravel", SoundType.GRAVEL);
        out.put("grass", SoundType.GRASS);
        out.put("lily_pad", SoundType.LILY_PAD);
        out.put("stone", SoundType.STONE);
        out.put("metal", SoundType.METAL);
        out.put("glass", SoundType.GLASS);
        out.put("wool", SoundType.WOOL);
        out.put("sand", SoundType.SAND);
        out.put("snow", SoundType.SNOW);
        out.put("powder_snow", SoundType.POWDER_SNOW);
        out.put("ladder", SoundType.LADDER);
        out.put("anvil", SoundType.ANVIL);
        out.put("slime_block", SoundType.SLIME_BLOCK);
        out.put("honey_block", SoundType.HONEY_BLOCK);
        out.put("wet_grass", SoundType.WET_GRASS);
        out.put("coral_block", SoundType.CORAL_BLOCK);
        out.put("bamboo", SoundType.BAMBOO);
        out.put("bamboo_sapling", SoundType.BAMBOO_SAPLING);
        out.put("scaffolding", SoundType.SCAFFOLDING);
        out.put("sweet_berry_bush", SoundType.SWEET_BERRY_BUSH);
        out.put("crop", SoundType.CROP);
        out.put("hard_crop", SoundType.HARD_CROP);
        out.put("vine", SoundType.VINE);
        out.put("nether_wart", SoundType.NETHER_WART);
        out.put("lantern", SoundType.LANTERN);
        out.put("stem", SoundType.STEM);
        out.put("nylium", SoundType.NYLIUM);
        out.put("fungus", SoundType.FUNGUS);
        out.put("roots", SoundType.ROOTS);
        out.put("shroomlight", SoundType.SHROOMLIGHT);
        out.put("weeping_vines", SoundType.WEEPING_VINES);
        out.put("twisting_vines", SoundType.TWISTING_VINES);
        out.put("soul_sand", SoundType.SOUL_SAND);
        out.put("soul_soil", SoundType.SOUL_SOIL);
        out.put("basalt", SoundType.BASALT);
        out.put("wart_block", SoundType.WART_BLOCK);
        out.put("netherrack", SoundType.NETHERRACK);
        out.put("nether_bricks", SoundType.NETHER_BRICKS);
        out.put("nether_sprouts", SoundType.NETHER_SPROUTS);
        out.put("nether_ore", SoundType.NETHER_ORE);
        out.put("bone_block", SoundType.BONE_BLOCK);
        out.put("netherite_block", SoundType.NETHERITE_BLOCK);
        out.put("ancient_debris", SoundType.ANCIENT_DEBRIS);
        out.put("lodestone", SoundType.LODESTONE);
        out.put("chain", SoundType.CHAIN);
        out.put("nether_gold_ore", SoundType.NETHER_GOLD_ORE);
        out.put("gilded_blackstone", SoundType.GILDED_BLACKSTONE);
        out.put("candle", SoundType.CANDLE);
        out.put("amethyst", SoundType.AMETHYST);
        out.put("amethyst_cluster", SoundType.AMETHYST_CLUSTER);
        out.put("small_amethyst_bud", SoundType.SMALL_AMETHYST_BUD);
        out.put("medium_amethyst_bud", SoundType.MEDIUM_AMETHYST_BUD);
        out.put("large_amethyst_bud", SoundType.LARGE_AMETHYST_BUD);
        out.put("tuff", SoundType.TUFF);
        out.put("tuff_bricks", SoundType.TUFF_BRICKS);
        out.put("polished_tuff", SoundType.POLISHED_TUFF);
        out.put("calcite", SoundType.CALCITE);
        out.put("dripstone_block", SoundType.DRIPSTONE_BLOCK);
        out.put("pointed_dripstone", SoundType.POINTED_DRIPSTONE);
        out.put("copper", SoundType.COPPER);
        out.put("copper_bulb", SoundType.COPPER_BULB);
        out.put("copper_grate", SoundType.COPPER_GRATE);
        out.put("copper_golem_statue", SoundType.COPPER_GOLEM_STATUE);
        out.put("cave_vines", SoundType.CAVE_VINES);
        out.put("spore_blossom", SoundType.SPORE_BLOSSOM);
        out.put("cactus_flower", SoundType.CACTUS_FLOWER);
        out.put("azalea", SoundType.AZALEA);
        out.put("flowering_azalea", SoundType.FLOWERING_AZALEA);
        out.put("moss_carpet", SoundType.MOSS_CARPET);
        out.put("pink_petals", SoundType.PINK_PETALS);
        out.put("leaf_litter", SoundType.LEAF_LITTER);
        out.put("moss", SoundType.MOSS);
        out.put("big_dripleaf", SoundType.BIG_DRIPLEAF);
        out.put("small_dripleaf", SoundType.SMALL_DRIPLEAF);
        out.put("rooted_dirt", SoundType.ROOTED_DIRT);
        out.put("hanging_roots", SoundType.HANGING_ROOTS);
        out.put("azalea_leaves", SoundType.AZALEA_LEAVES);
        out.put("sculk_sensor", SoundType.SCULK_SENSOR);
        out.put("sculk_catalyst", SoundType.SCULK_CATALYST);
        out.put("sculk", SoundType.SCULK);
        out.put("sculk_vein", SoundType.SCULK_VEIN);
        out.put("sculk_shrieker", SoundType.SCULK_SHRIEKER);
        out.put("glow_lichen", SoundType.GLOW_LICHEN);
        out.put("deepslate", SoundType.DEEPSLATE);
        out.put("deepslate_bricks", SoundType.DEEPSLATE_BRICKS);
        out.put("deepslate_tiles", SoundType.DEEPSLATE_TILES);
        out.put("polished_deepslate", SoundType.POLISHED_DEEPSLATE);
        out.put("froglight", SoundType.FROGLIGHT);
        out.put("frogspawn", SoundType.FROGSPAWN);
        out.put("mangrove_roots", SoundType.MANGROVE_ROOTS);
        out.put("muddy_mangrove_roots", SoundType.MUDDY_MANGROVE_ROOTS);
        out.put("mud", SoundType.MUD);
        out.put("mud_bricks", SoundType.MUD_BRICKS);
        out.put("packed_mud", SoundType.PACKED_MUD);
        out.put("hanging_sign", SoundType.HANGING_SIGN);
        out.put("nether_wood_hanging_sign", SoundType.NETHER_WOOD_HANGING_SIGN);
        out.put("bamboo_wood_hanging_sign", SoundType.BAMBOO_WOOD_HANGING_SIGN);
        out.put("bamboo_wood", SoundType.BAMBOO_WOOD);
        out.put("nether_wood", SoundType.NETHER_WOOD);
        out.put("cherry_wood", SoundType.CHERRY_WOOD);
        out.put("cherry_sapling", SoundType.CHERRY_SAPLING);
        out.put("cherry_leaves", SoundType.CHERRY_LEAVES);
        out.put("cherry_wood_hanging_sign", SoundType.CHERRY_WOOD_HANGING_SIGN);
        out.put("chiseled_bookshelf", SoundType.CHISELED_BOOKSHELF);
        out.put("shelf", SoundType.SHELF);
        out.put("suspicious_sand", SoundType.SUSPICIOUS_SAND);
        out.put("suspicious_gravel", SoundType.SUSPICIOUS_GRAVEL);
        out.put("decorated_pot", SoundType.DECORATED_POT);
        out.put("decorated_pot_cracked", SoundType.DECORATED_POT_CRACKED);
        out.put("trial_spawner", SoundType.TRIAL_SPAWNER);
        out.put("sponge", SoundType.SPONGE);
        out.put("wet_sponge", SoundType.WET_SPONGE);
        out.put("vault", SoundType.VAULT);
        out.put("creaking_heart", SoundType.CREAKING_HEART);
        out.put("heavy_core", SoundType.HEAVY_CORE);
        out.put("cobweb", SoundType.COBWEB);
        out.put("spawner", SoundType.SPAWNER);
        out.put("resin", SoundType.RESIN);
        out.put("resin_bricks", SoundType.RESIN_BRICKS);
        out.put("iron", SoundType.IRON);
        out.put("dried_ghast", SoundType.DRIED_GHAST);
        return Collections.unmodifiableMap(out);
    }

    static BlockBehaviour.Properties apply(BlockBehaviour.Properties properties, MsmSoundType type) throws DefinitionException {
        SoundType sound = find(type).orElseThrow(() -> new DefinitionException("sound_type \"" + type.serialName()
                + "\" is not a sound type of this Minecraft version (1.21.11); the block is skipped"));
        return properties.sound(sound);
    }

    /** The vanilla sound type of {@code type}, empty for a name 1.21.11 lacks. */
    static Optional<SoundType> find(MsmSoundType type) {
        return Optional.ofNullable(BY_NAME.get(type.serialName()));
    }

    /** The vanilla sound type of {@code type}, which {@link #apply} has already accepted. */
    static SoundType soundType(MsmSoundType type) {
        return find(type).orElseThrow(() -> new IllegalArgumentException("unknown sound_type " + type.serialName()));
    }
}
