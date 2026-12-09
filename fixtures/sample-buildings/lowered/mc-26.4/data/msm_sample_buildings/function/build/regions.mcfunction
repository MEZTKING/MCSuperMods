# msm:building {"id":"msm_sample_buildings:regions","origin":[15,0,13],"parts":1,"size":[31,19,26]}
# Places the building msm_sample_buildings:regions, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-15 ~-13 ~15 ~12
place template msm_sample_buildings:regions/piece_0_0_0 ~-15 ~ ~-13
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+regions+T0+S2"]}
schedule function msm_sample_buildings:build/regions/part_2 1t append
