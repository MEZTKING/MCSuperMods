# msm:building {"id":"msm_sample_buildings:hut","origin":[6,0,4],"parts":1,"size":[12,11,9]}
# Places the building msm_sample_buildings:hut, its origin block where this function is run.
# Part 1 of 1; the rest follow one a tick, and a last step tidies up.
forceload add ~ ~
forceload add ~-6 ~-4 ~5 ~4
place template msm_sample_buildings:hut/piece_0_0_0 ~-6 ~ ~-4
summon minecraft:marker ~ ~ ~ {Tags:["msm.build","msm.build+msm_sample_buildings+hut+T0+S2"]}
schedule function msm_sample_buildings:build/hut/part_2 1t append
