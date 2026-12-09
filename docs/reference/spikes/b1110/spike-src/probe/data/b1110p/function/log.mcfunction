$data modify storage b1110p:log events append value {what:"$(what)",who:"-"}
execute store result storage b1110p:log events[-1].gt int 1 run time query gametime
execute store result storage b1110p:log events[-1].tick int 1 run scoreboard players get #tick b1110p.var
execute if entity @s[name=Pat] run data modify storage b1110p:log events[-1].who set value "Pat"
execute if entity @s[name=Sam] run data modify storage b1110p:log events[-1].who set value "Sam"
execute if entity @s run data modify storage b1110p:log events[-1].health set from entity @s Health
