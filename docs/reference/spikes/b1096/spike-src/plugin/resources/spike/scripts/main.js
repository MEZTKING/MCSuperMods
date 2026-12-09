// B1096 throwaway script (ES5, as the content jar's transpiled scripts are).
var names = ["player.join", "player.leave", "player.respawn", "entity.death", "player.chat", "player.changeDimension",
  "item.crafted", "item.picked_up", "player.ate", "player.slept", "player.woke", "player.advancement", "server.started",
  "world.explosion", "block.interact", "block.break", "block.place", "item.use", "entity.hurt", "entity.interact"];
names.forEach(function (n) {
  msm.events.on(n, function (e) { msm.log.info("saw " + n + " " + e.fields); });
});
var ticks = 0;
msm.events.on("player.tick", function (e) {
  // A rule on player_every (interval 1 s) with a counter condition and a give, as the compiler writes one.
  ticks++;
  var store = msm.storage.get("clicks");
  var clicks = store === undefined ? 0 : Number(store);
  if (ticks % 20 === 0 && clicks >= 0) {
    msm.storage.set("clicks", String(clicks + 1));
    e.player.give("minecraft:bread", 1);
  }
});
msm.events.on("command", function (e) {
  if (e.word === "order") {
    // Order by scoreboard sequence numbers: Paper's console log of say lines is not in run order.
    msm.world.runCommand("scoreboard players add #seq b1096 1");
    msm.world.runCommand("scoreboard players operation #S1 b1096 = #seq b1096");
    var before = msm.world.blockAt(0, 100, 0);
    var ran = msm.world.runCommand("setblock 0 100 0 minecraft:stone");
    // PR4: does an API read right after a dispatched command see its effect?
    msm.log.info("order api read: before=" + before + " afterSetblock=" + msm.world.blockAt(0, 100, 0) + " dispatchReturned=" + ran);
    msm.players().forEach(function (p) { p.sendMessage("S2 script sendMessage"); });
    msm.world.runCommand("scoreboard players add #seq b1096 1");
    msm.world.runCommand("scoreboard players operation #S3 b1096 = #seq b1096");
    msm.log.info("order handler end");
  } else if (e.word === "wait" && e.source !== undefined) {
    var p = e.source;
    msm.log.info("wait start " + p.name);
    msm.schedule(60, function () { msm.log.info("wait done " + p.name + " online=" + p.isOnline()); });
  } else if (e.word === "text" && e.source !== undefined) {
    e.source.sendMessage("plain §6text");
    e.source.sendMessage('{"text":"json ","color":"gold","extra":[{"translate":"block.minecraft.stone"},{"text":" bold","bold":true}]}');
    e.source.showTitle('{"translate":"item.minecraft.diamond","color":"aqua"}');
  } else {
    msm.log.info("command " + e.word);
  }
});
msm.log.info("main.js loaded");
