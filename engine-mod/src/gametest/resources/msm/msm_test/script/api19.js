"use strict";
// Script API 1.9 (ADR 0142 D12, B1008): Entity.variant and setVariant, World.playBlockAnimation and Container.role,
// through two action handlers MsmScriptApi19GameTest runs. Each logs one line of results.
var msm = require("msm:runtime").msm;

function attempt(out, label, fn) {
    try {
        var result = fn();
        out.push(label + ":" + (result === undefined ? "undefined" : String(result)));
    } catch (err) {
        out.push(label + ":" + err.name);
    }
}

// e.entity: a msm_test:vm_golem (variants plain, horned, big, aiming, lost) or a pig.
msm.actions.define("msm_test:api19_variant", function (e) {
    var mob = e.entity;
    var out = [];
    attempt(out, "type", function () { return mob.type; });
    attempt(out, "before", function () { return mob.variant; });
    attempt(out, "big", function () { return mob.setVariant("big"); });
    attempt(out, "now", function () { return mob.variant; });
    attempt(out, "purple", function () { return mob.setVariant("purple"); });
    attempt(out, "still", function () { return mob.variant; });
    attempt(out, "random", function () { return mob.setVariant(); });
    attempt(out, "known", function () {
        var v = mob.variant;
        return v === undefined ? "none" : ["plain", "horned", "big", "aiming", "lost"].indexOf(v) >= 0;
    });
    attempt(out, "number", function () { return mob.setVariant(3); });
    msm.log.info("variant " + out.join(" "));
});

// e.pos: a display fan (a model, animation "wave"); then along x: a pedestal (items, no model), the display machine (an
// input and an output, no fuel), a furnace, a chest and a brewing stand.
msm.actions.define("msm_test:api19_blocks", function (e) {
    var w = e.world;
    var out = [];
    attempt(out, "fan", function () { return w.playBlockAnimation(e.pos, "wave"); });
    attempt(out, "pedestal", function () { return w.playBlockAnimation(e.pos.offset(1, 0, 0), "wave"); });
    attempt(out, "empty", function () { return w.playBlockAnimation(e.pos, ""); });
    attempt(out, "noname", function () { return w.playBlockAnimation(e.pos); });
    var labels = ["pedestal", "machine", "furnace", "chest", "brewing"];
    for (var i = 0; i < labels.length; i++) {
        var c = w.getContainer(e.pos.offset(i + 1, 0, 0));
        var roles = [];
        for (var s = 0; c !== undefined && s < c.size && s < 4; s++) {
            var r = c.role(s);
            roles.push(r === undefined ? "undefined" : r);
        }
        out.push(labels[i] + "=" + roles.join(","));
    }
    attempt(out, "range", function () { return w.getContainer(e.pos.offset(3, 0, 0)).role(3); });
    msm.log.info("blocks " + out.join(" "));
});
