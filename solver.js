/*
 * Friday Bags solver. No dependencies, no DOM. Runs in the browser and in Node.
 *
 * Inputs
 *   items: [{ id, name, group, qty, tags: [..], useBy: "YYYY-MM-DD" | "" }]
 *   bags:  [{ id, avoid: [..], owed: number }]   owed = slots this bag has missed in past weeks
 *   menu:  { groupName: slotsPerBag }
 *   opts:  { maxSame: most copies of one item allowed in one bag }
 *
 * Each food group is its own problem, because an item sits in exactly one group
 * and a bag's slots are counted per group.
 *
 * Step 1, fair fill. Think of slots as tokens that must travel
 *   bag -> item it may contain -> one unit of stock.
 * Every bag asks for its 1st item, then every bag asks for its 2nd, and so on.
 * An ask is granted if an augmenting path exists, which may re-route items already
 * given to other bags but never lowers how many they hold. The sets of asks that can
 * be granted together form a matroid, so this greedy order gives the max-min fair
 * result: nobody can get more without a bag that has the same or less losing one.
 *
 * Step 2, use the oldest food. With every bag's count now fixed, swap in units of
 * leftover stock that expire sooner for used units that expire later, again along
 * re-routing paths. Counts never change.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FridaySolver = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NO_DATE = "9999-12-31";

  function allowed(bag, item) {
    return !item.tags.some((t) => bag.avoid.includes(t));
  }

  function solveGroup(items, bags, slots, maxSame, order) {
    const B = bags.length, I = items.length;
    const give = bags.map(() => new Array(I).fill(0)); // give[b][i] = copies
    const used = new Array(I).fill(0);
    const got = new Array(B).fill(0);
    const ok = bags.map((b) => items.map((it) => allowed(b, it)));

    // Breadth-first search over residual edges, starting from bags or items.
    // Returns the path to the first item accepted by isGoal, or null.
    function search(startBags, startItems, isGoal) {
      const fromBag = new Array(B).fill(null);  // item we came from, or -1 for a start
      const fromItem = new Array(I).fill(null); // bag we came from, or -1 for a start
      const queue = [];
      startBags.forEach((b) => { fromBag[b] = -1; queue.push([0, b]); });
      startItems.forEach((i) => { fromItem[i] = -1; queue.push([1, i]); });
      for (let q = 0; q < queue.length; q++) {
        const [kind, n] = queue[q];
        if (kind === 0) {
          for (let i = 0; i < I; i++) {
            if (fromItem[i] === null && ok[n][i] && give[n][i] < maxSame) {
              fromItem[i] = n;
              if (isGoal(i)) return trace(i, fromBag, fromItem);
              queue.push([1, i]);
            }
          }
        } else {
          for (let b = 0; b < B; b++) {
            if (fromBag[b] === null && give[b][n] > 0) {
              fromBag[b] = n;
              queue.push([0, b]);
            }
          }
        }
      }
      return null;
    }

    function trace(goal, fromBag, fromItem) {
      const steps = [];
      let i = goal;
      while (true) {
        const b = fromItem[i];
        if (b === -1) return { steps, start: i };
        steps.push([b, i, +1]);
        const prev = fromBag[b];
        if (prev === -1) return { steps, start: null };
        steps.push([b, prev, -1]);
        i = prev;
      }
    }

    function apply(path) {
      path.steps.forEach(([b, i, d]) => { give[b][i] += d; });
    }

    // Step 1
    const stuck = new Array(B).fill(false);
    for (let round = 0; round < slots; round++) {
      for (const b of order) {
        if (stuck[b]) continue;
        const path = search([b], [], (i) => used[i] < items[i].qty);
        if (!path) { stuck[b] = true; continue; } // once refused, always refused
        const goal = path.steps[0][1];
        apply(path);
        used[goal]++;
        got[b]++;
      }
    }

    // Step 2
    const date = items.map((it) => it.useBy || NO_DATE);
    const soonest = items.map((_, i) => i).sort((a, b) => (date[a] < date[b] ? -1 : date[a] > date[b] ? 1 : a - b));
    let changed = true;
    while (changed) {
      changed = false;
      for (const target of soonest) {
        while (used[target] < items[target].qty) {
          const donors = soonest.filter((i) => used[i] > 0 && date[i] > date[target]).reverse();
          let path = null;
          for (const d of donors) {
            path = search([], [d], (i) => i === target);
            if (path) { used[d]--; break; }
          }
          if (!path) break;
          apply(path);
          used[target]++;
          changed = true;
        }
      }
    }
    return { give, got, used };
  }

  function solve(items, bags, menu, opts) {
    const maxSame = Math.max(1, (opts && opts.maxSame) || 1);
    const total = bags.map(() => 0);
    const short = bags.map(() => 0);
    const contents = bags.map(() => []);
    const usedById = {};
    const groups = {};
    items.forEach((it) => { usedById[it.id] = 0; });

    for (const group of Object.keys(menu)) {
      const slots = menu[group];
      if (!slots) continue;
      const pool = items.filter((it) => it.group === group && it.qty > 0);
      // Ties go to whoever is furthest behind: past weeks first, then this bag so far.
      const order = bags.map((_, b) => b).sort((x, y) =>
        (bags[y].owed || 0) + short[y] - ((bags[x].owed || 0) + short[x]) || x - y);
      const r = solveGroup(pool, bags, slots, maxSame, order);
      groups[group] = { slots, got: r.got };
      bags.forEach((_, b) => {
        total[b] += r.got[b];
        short[b] += slots - r.got[b];
        pool.forEach((it, i) => {
          if (r.give[b][i]) contents[b].push({ id: it.id, name: it.name, group, n: r.give[b][i] });
        });
      });
      pool.forEach((it, i) => { usedById[it.id] = r.used[i]; });
    }
    return { contents, total, short, used: usedById, groups };
  }

  /*
   * What to ask donors for: at most two lines per food group that ran short.
   *   - food for the short bags with no limits, which can be anything
   *   - food for the short bags with limits, free of every tag any of them avoids
   * Each line can fill its own bags without touching the other, so collecting both,
   * in foods that are not already on the shelf, always closes the gap.
   */
  function askList(result, bags, opts) {
    const maxSame = Math.max(1, (opts && opts.maxSame) || 1);
    const asks = [];
    for (const [group, g] of Object.entries(result.groups)) {
      for (const limited of [false, true]) {
        let need = 0, worst = 0;
        const without = new Set();
        bags.forEach((bag, b) => {
          const miss = g.slots - g.got[b];
          if (miss <= 0 || bag.avoid.length > 0 !== limited) return;
          need += miss;
          worst = Math.max(worst, miss);
          bag.avoid.forEach((t) => without.add(t));
        });
        if (need) asks.push({ group, need, kinds: Math.ceil(worst / maxSame), without: [...without] });
      }
    }
    return asks;
  }

  /* Re-checks a finished plan from scratch, sharing no code with the solver above. */
  function audit(result, items, bags, menu, opts) {
    const maxSame = Math.max(1, (opts && opts.maxSame) || 1);
    const byId = new Map(items.map((it) => [it.id, it]));
    const problems = [];
    const taken = new Map();
    result.contents.forEach((list, b) => {
      const perGroup = {};
      for (const line of list) {
        const it = byId.get(line.id);
        if (!it) { problems.push(`Bag ${bags[b].id}: unknown item`); continue; }
        for (const tag of bags[b].avoid) {
          if (it.tags.indexOf(tag) !== -1) problems.push(`Bag ${bags[b].id}: ${it.name} has ${tag}`);
        }
        if (line.n > maxSame) problems.push(`Bag ${bags[b].id}: too many ${it.name}`);
        perGroup[it.group] = (perGroup[it.group] || 0) + line.n;
        taken.set(it.id, (taken.get(it.id) || 0) + line.n);
      }
      for (const grp in perGroup) {
        if (perGroup[grp] > (menu[grp] || 0)) problems.push(`Bag ${bags[b].id}: too many from ${grp}`);
      }
    });
    taken.forEach((n, id) => {
      if (n > byId.get(id).qty) problems.push(`${byId.get(id).name}: packed ${n}, only ${byId.get(id).qty} on the shelf`);
    });
    return problems;
  }

  return { solve, askList, audit, allowed };
});
