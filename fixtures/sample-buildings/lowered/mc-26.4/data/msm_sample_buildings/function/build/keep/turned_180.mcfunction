# Places the building msm_sample_buildings:keep turned half way round, its origin block where this function is run.
# Part 1 of 2; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-19 ~-11 ~-12 ~20
forceload add ~-11 ~-19 ~20 ~20
place template msm_sample_buildings:keep/piece_0_0_0 ~20 ~ ~20 180
place template msm_sample_buildings:keep/piece_0_0_1 ~20 ~ ~-12 180
place template msm_sample_buildings:keep/piece_1_0_0 ~-12 ~ ~20 180
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+keep+T180+S2"]}
schedule function msm_sample_buildings:build/keep/turned_180/part_2 1t append
