# msm:building {"id":"msm_sample_buildings:shed","origin":[4,0,4],"parts":1,"size":[9,7,8]}
# Places the building msm_sample_buildings:shed, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-4 ~-4 ~4 ~3
place template msm_sample_buildings:shed/piece_0_0_0 ~-4 ~ ~-4
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+shed+T0+S2"]}
schedule function msm_sample_buildings:build/shed/part_2 1t append
