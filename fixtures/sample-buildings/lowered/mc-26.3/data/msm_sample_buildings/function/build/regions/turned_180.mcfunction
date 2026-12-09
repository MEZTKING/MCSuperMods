# Places the building msm_sample_buildings:regions turned half way round, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-15 ~-12 ~15 ~13
place template msm_sample_buildings:regions/piece_0_0_0 ~15 ~ ~13 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+regions+T180+S2"]}
schedule function msm_sample_buildings:build/regions/turned_180/part_2 1t append
