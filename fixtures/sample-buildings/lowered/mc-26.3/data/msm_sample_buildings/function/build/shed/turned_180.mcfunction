# Places the building msm_sample_buildings:shed turned half way round, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-4 ~-3 ~4 ~4
place template msm_sample_buildings:shed/piece_0_0_0 ~4 ~ ~4 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+shed+T180+S2"]}
schedule function msm_sample_buildings:build/shed/turned_180/part_2 1t append
