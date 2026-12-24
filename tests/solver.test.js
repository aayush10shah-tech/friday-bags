"use strict";
// Run with: node --test
const test = require("node:test");
const assert = require("node:assert");
const { solve, askList, audit, allowed } = require("../solver.js");

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const TAGS = ["milk", "peanut", "wheat"];
const some = (r, p) => TAGS.filter(() => r() < p);

function randomCase(r, big) {
  const groups = big ? ["A", "B", "C"] : ["A"];
  const items = [];
  groups.forEach((g) => {
    const n = big ? int(r, 1, 8) : int(r, 1, 3);
    for (let i = 0; i < n; i++) {
      items.push({
        id: g + i, name: g + i, group: g, qty: int(r, 0, big ? 25 : 3), tags: some(r, 0.35),
        useBy: r() < 0.2 ? "" : `2027-01-0${int(r, 1, 4)}`,
      });
    }
  });
  const bags = [];
  const n = big ? int(r, 1, 40) : int(r, 1, 3);
  for (let b = 0; b < n; b++) bags.push({ id: b + 1, avoid: some(r, 0.3), owed: int(r, 0, 2) });
  const menu = {};
  groups.forEach((g) => { menu[g] = int(r, 1, big ? 3 : 2); });
  return { items, bags, menu, opts: { maxSame: int(r, 1, 2) } };
}

// Every possible way to fill the bags, for tiny one-group cases.
function everyPlan({ items, bags, menu, opts }, visit) {
  const left = items.map((i) => i.qty);
  const got = bags.map(() => 0);
  const used = items.map(() => 0);
  (function step(b, i) {
    if (b === bags.length) return visit(got, used);
    if (i === items.length) return step(b + 1, 0);
    const cap = allowed(bags[b], items[i]) ? Math.min(opts.maxSame, left[i], menu.A - got[b]) : 0;
    for (let n = 0; n <= cap; n++) {
      left[i] -= n; got[b] += n; used[i] += n;
      step(b, i + 1);
      left[i] += n; got[b] -= n; used[i] -= n;
    }
  })(0, 0);
}
const compare = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

test("matches brute force: fairest possible split", () => {
  const r = rng(1);
  for (let k = 0; k < 600; k++) {
    const c = randomCase(r, false);
    const mine = [...solve(c.items, c.bags, c.menu, c.opts).total].sort((a, b) => a - b);
    let best = null;
    everyPlan(c, (got) => {
      const v = [...got].sort((a, b) => a - b);
      if (!best || compare(v, best) > 0) best = v;
    });
    assert.deepStrictEqual(mine, best, JSON.stringify(c));
  }
});

test("matches brute force: uses the soonest dates possible for that split", () => {
  const r = rng(2);
  for (let k = 0; k < 600; k++) {
    const c = randomCase(r, false);
    const res = solve(c.items, c.bags, c.menu, c.opts);
    const dates = [...new Set(c.items.map((i) => i.useBy || "9999"))].sort();
    const profile = (used) => dates.map((d) =>
      c.items.reduce((s, it, i) => s + ((it.useBy || "9999") === d ? used[i] : 0), 0));
    let best = null;
    everyPlan(c, (got, used) => {
      if (compare(got, res.total) !== 0) return;
      const p = profile(used);
      if (!best || compare(p, best) > 0) best = p;
    });
    assert.deepStrictEqual(profile(c.items.map((i) => res.used[i.id])), best, JSON.stringify(c));
  }
});

test("large random plans pass the independent audit", () => {
  const r = rng(3);
  for (let k = 0; k < 300; k++) {
    const c = randomCase(r, true);
    const res = solve(c.items, c.bags, c.menu, c.opts);
    assert.deepStrictEqual(audit(res, c.items, c.bags, c.menu, c.opts), []);
  }
});

test("collecting the ask list always fills every bag", () => {
  const r = rng(4);
  let shortCases = 0;
  for (let k = 0; k < 300; k++) {
    const c = randomCase(r, true);
    const asks = askList(solve(c.items, c.bags, c.menu, c.opts), c.bags, c.opts);
    if (asks.length) shortCases++;
    const extra = [];
    asks.forEach((a) => {
      // Worst legal reading of the ask: exactly `kinds` kinds, split as evenly as possible.
      const tags = TAGS.filter((t) => !a.without.includes(t));
      for (let j = 0; j < a.kinds; j++) {
        const qty = Math.floor(a.need / a.kinds) + (j < a.need % a.kinds ? 1 : 0);
        extra.push({ id: "new" + a.group + a.without + j, name: "new", group: a.group, qty, tags, useBy: "" });
      }
    });
    const after = solve([...c.items, ...extra], c.bags, c.menu, c.opts);
    assert.ok(after.short.every((s) => s === 0), JSON.stringify({ c, asks, short: after.short }));
  }
  assert.ok(shortCases > 100);
});

test("a tie goes to the bag that was short before", () => {
  const items = [{ id: "a", name: "Oatmeal", group: "A", qty: 1, tags: [], useBy: "" }];
  const bags = [{ id: 1, avoid: [], owed: 0 }, { id: 2, avoid: [], owed: 1 }];
  assert.deepStrictEqual(solve(items, bags, { A: 1 }, {}).total, [0, 1]);
});

test("safe food is kept for the bag that has no other choice", () => {
  const items = [
    { id: "gf", name: "Rice cakes", group: "A", qty: 1, tags: [], useBy: "2027-01-01" },
    { id: "wh", name: "Crackers", group: "A", qty: 1, tags: ["wheat"], useBy: "2027-05-01" },
  ];
  const bags = [{ id: 1, avoid: [] }, { id: 2, avoid: ["wheat"] }];
  const r = solve(items, bags, { A: 1 }, {});
  assert.deepStrictEqual(r.contents.map((c) => c[0].id), ["wh", "gf"]);
});

test("the audit catches a bad plan", () => {
  const items = [{ id: "a", name: "Peanut bar", group: "A", qty: 1, tags: ["peanut"], useBy: "" }];
  const bags = [{ id: 1, avoid: ["peanut"] }];
  const bad = { contents: [[{ id: "a", n: 2 }]] };
  assert.strictEqual(audit(bad, items, bags, { A: 1 }, {}).length, 4);
});

test("empty inputs do not crash", () => {
  assert.deepStrictEqual(solve([], [], { A: 2 }, {}).contents, []);
  assert.deepStrictEqual(solve([], [{ id: 1, avoid: [] }], { A: 2 }, {}).short, [2]);
});
