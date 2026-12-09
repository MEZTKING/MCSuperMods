# msm:building {"id":"msm_sample_buildings:tower","origin":[2,0,2],"parts":1,"size":[5,9,5]}
# Places the building msm_sample_buildings:tower, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-2 ~-2 ~2 ~2
place template msm_sample_buildings:tower/piece_0_0_0 ~-2 ~ ~-2
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+tower+T0+S2"]}
schedule function msm_sample_buildings:build/tower/part_2 1t append
