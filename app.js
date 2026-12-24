"use strict";
(function () {
  const KEY = "friday-bags-v1";
  const GROUPS = ["Breakfast", "Main", "Fruit & veg", "Snack", "Drink"];
  const NOUN = { Breakfast: "breakfast item", Main: "main", "Fruit & veg": "fruit or veg item", Snack: "snack", Drink: "drink" };
  const TAGS = ["milk", "egg", "peanut", "tree nut", "wheat", "soy", "fish", "shellfish", "sesame", "pork", "meat", "needs stove", "needs can opener"];
  const $ = (id) => document.getElementById(id);

  // ---------- small helpers ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== "list") el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.filter((x) => x !== null && x !== undefined));
    return el;
  }
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const listWords = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1];
  const newId = () => Math.random().toString(36).slice(2, 10);
  function iso(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function addDays(isoDay, n) {
    const [y, m, d] = isoDay.split("-").map(Number);
    return iso(new Date(y, m - 1, d + n));
  }
  function nextFriday() {
    const d = new Date();
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    return iso(d);
  }
  function ranges(nums) {
    const out = [];
    for (let i = 0; i < nums.length; i++) {
      let j = i;
      while (nums[j + 1] === nums[j] + 1) j++;
      out.push(j > i + 1 ? `${nums[i]}–${nums[j]}` : nums.slice(i, j + 1).join(", "));
      i = j;
    }
    return out.join(", ");
  }

  // ---------- data ----------
  function blank() {
    return {
      sample: false, packDate: nextFriday(), bagCount: 0, limits: [], items: [], maxSame: 1, owed: {}, last: null,
      menu: { Breakfast: 2, Main: 2, "Fruit & veg": 2, Snack: 2, Drink: 1 },
    };
  }
  function sample() {
    const s = blank();
    const day = (n) => addDays(s.packDate, n);
    const f = (name, group, qty, tags, n) => ({ id: newId(), name, group, qty, tags, useBy: n === null ? "" : day(n) });
    s.sample = true;
    s.bagCount = 30;
    s.limits = [
      { no: 4, avoid: ["peanut", "tree nut"] }, { no: 9, avoid: ["milk"] }, { no: 13, avoid: ["wheat"] },
      { no: 17, avoid: ["needs stove", "needs can opener"] }, { no: 21, avoid: ["pork"] },
      { no: 26, avoid: ["egg", "peanut"] }, { no: 28, avoid: ["milk", "wheat"] },
    ];
    s.items = [
      f("Oatmeal packets", "Breakfast", 26, [], 120), f("Mini cereal boxes", "Breakfast", 18, ["wheat"], 45),
      f("Granola bars", "Breakfast", 12, ["peanut", "milk", "soy"], 9), f("Pancake cups", "Breakfast", 6, ["wheat", "milk", "egg"], 30),
      f("Mac and cheese cups", "Main", 20, ["milk", "wheat"], 60), f("Canned chili", "Main", 11, ["meat", "needs can opener"], 300),
      f("Tuna pouches", "Main", 9, ["fish"], 200), f("Ramen", "Main", 14, ["wheat", "soy", "needs stove"], 90),
      f("Beans and rice bowls", "Main", 8, [], 21), f("Vienna sausages", "Main", 5, ["pork", "meat"], 150),
      f("Applesauce cups", "Fruit & veg", 30, [], 40), f("Mandarin cups", "Fruit & veg", 19, [], 75),
      f("Raisin boxes", "Fruit & veg", 14, [], 12), f("Canned corn", "Fruit & veg", 10, ["needs can opener"], 400),
      f("Peanut butter crackers", "Snack", 16, ["peanut", "wheat", "soy"], 25), f("Popcorn bags", "Snack", 13, ["milk"], 18),
      f("Rice cakes", "Snack", 9, [], 33), f("Pretzels", "Snack", 11, ["wheat"], 50), f("Trail mix", "Snack", 4, ["tree nut", "peanut"], 1),
      f("Shelf-stable milk", "Drink", 17, ["milk"], 14), f("Juice boxes", "Drink", 15, [], 80),
    ];
    s.owed = { 9: 1, 28: 2 };
    return s;
  }
  function clean(s) {
    const b = blank();
    const out = Object.assign(b, s);
    out.items = (Array.isArray(s.items) ? s.items : []).map((it) => ({
      id: String(it.id || newId()), name: String(it.name || ""), group: GROUPS.includes(it.group) ? it.group : GROUPS[0],
      qty: Math.max(0, Math.floor(Number(it.qty) || 0)), tags: TAGS.filter((t) => (it.tags || []).includes(t)),
      useBy: /^\d{4}-\d\d-\d\d$/.test(it.useBy) ? it.useBy : "",
    }));
    return out;
  }
  let state;
  try { state = clean(JSON.parse(localStorage.getItem(KEY)) || sample()); } catch (e) { state = sample(); }
  if (state.sample && state.packDate < iso(new Date())) state = sample(); // keep the demo dates fresh
  let picked = 1;
  let view = null; // latest solved plan

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private window: keep working unsaved */ }
  }
  function touch() { save(); renderPlan(); }

  // ---------- setup side ----------
  function tagPicker(chosen, emptyText, label, onChange) {
    const summary = h("summary", {});
    const say = () => { summary.textContent = chosen().length ? chosen().join(", ") : emptyText; summary.setAttribute("aria-label", `${label}: ${summary.textContent}`); };
    say();
    return h("details", { class: "tags" }, summary, h("div", { class: "panel" }, ...TAGS.map((t) =>
      h("label", {}, h("input", {
        type: "checkbox", checked: chosen().includes(t),
        onchange: (e) => { onChange(TAGS.filter((x) => x === t ? e.target.checked : chosen().includes(x))); say(); touch(); },
      }), t))));
  }

  function renderShelf() {
    const rows = state.items.map((it) => {
      const li = h("li", {},
        h("input", { class: "name", value: it.name, placeholder: "Food name", "aria-label": "Food name", oninput: (e) => { it.name = e.target.value; touch(); } }),
        h("select", { class: "group", "aria-label": `Food group for ${it.name || "new food"}`, onchange: (e) => { it.group = e.target.value; touch(); } },
          ...GROUPS.map((g) => h("option", { value: g, selected: g === it.group }, g))),
        h("input", { class: "qty", type: "number", min: 0, value: it.qty, "aria-label": `How many ${it.name || "of new food"}`,
          oninput: (e) => { it.qty = Math.max(0, Math.floor(Number(e.target.value) || 0)); touch(); } }),
        tagPicker(() => it.tags, "Contains…", `${it.name || "New food"} contains`, (t) => { it.tags = t; }),
        h("input", { class: "date", type: "date", value: it.useBy, "aria-label": `Use by date for ${it.name || "new food"}`,
          onchange: (e) => { it.useBy = e.target.value; markStale(); touch(); } }),
        h("button", { class: "x", type: "button", "aria-label": `Remove ${it.name || "new food"}`,
          onclick: () => { state.items = state.items.filter((x) => x !== it); renderShelf(); touch(); } }, "✕"));
      li.dataset.id = it.id;
      return li;
    });
    $("shelf").replaceChildren(rows.length
      ? h("ul", { class: "rows food" }, h("li", { class: "colhead", "aria-hidden": "true" }, ...["Food", "Group", "How many", "Contains", "Use by", ""].map((t) => h("span", {}, t))), ...rows)
      : h("p", { class: "hint" }, "Nothing here yet. Add the first food, or open a CSV with the columns name, group, quantity, contains, use by."));
    markStale();
  }
  function markStale() {
    const cut = addDays(state.packDate, 2);
    document.querySelectorAll("#shelf li[data-id]").forEach((li) => {
      const it = state.items.find((x) => x.id === li.dataset.id);
      li.classList.toggle("stale", !!(it && it.useBy && it.useBy < cut));
    });
  }

  function renderLimits() {
    state.limits.sort((a, b) => a.no - b.no);
    $("limits").replaceChildren(state.limits.length ? h("ul", { class: "rows limit" }, ...state.limits.map((lim) =>
      h("li", {},
        h("label", { class: "field" }, "Bag", h("input", { type: "number", min: 1, max: 300, value: lim.no,
          onchange: (e) => {
            const no = Math.floor(Number(e.target.value));
            if (no >= 1 && !state.limits.some((x) => x !== lim && x.no === no)) lim.no = no;
            renderLimits(); touch();
          } })),
        tagPicker(() => lim.avoid, "Can’t have…", `Bag ${lim.no} can’t have`, (t) => { lim.avoid = t; }),
        h("button", { class: "x", type: "button", "aria-label": `Remove limits from bag ${lim.no}`,
          onclick: () => { state.limits = state.limits.filter((x) => x !== lim); renderLimits(); touch(); } }, "✕"))))
      : h("p", { class: "hint" }, "None yet. Add one for each student with an allergy, a diet, or no stove at home."));
  }

  function renderSetup() {
    $("packDate").value = state.packDate;
    $("bagCount").value = state.bagCount;
    $("allowTwo").checked = state.maxSame === 2;
    $("sampleNote").hidden = !state.sample;
    $("menu").replaceChildren(...GROUPS.map((g) => h("label", {}, g, h("input", { type: "number", min: 0, max: 9, value: state.menu[g],
      oninput: (e) => { state.menu[g] = Math.min(9, Math.max(0, Math.floor(Number(e.target.value) || 0))); touch(); } }))));
    renderShelf();
    renderLimits();
  }

  // ---------- plan ----------
  function compute() {
    const cut = addDays(state.packDate, 2);
    const usable = state.items.filter((it) => it.qty > 0 && !(it.useBy && it.useBy < cut));
    const skipped = state.items.filter((it) => it.qty > 0 && it.useBy && it.useBy < cut);
    const bags = [];
    for (let no = 1; no <= state.bagCount; no++) {
      const lim = state.limits.find((l) => l.no === no);
      bags.push({ id: no, avoid: lim ? lim.avoid : [], owed: state.owed[no] || 0 });
    }
    const opts = { maxSame: state.maxSame };
    const plan = FridaySolver.solve(usable, bags, state.menu, opts);
    return { plan, bags, skipped, asks: FridaySolver.askList(plan, bags, opts), problems: FridaySolver.audit(plan, usable, bags, state.menu, opts) };
  }

  function askLine(a) {
    const foods = a.without.filter((t) => !t.startsWith("needs "));
    const tools = a.without.filter((t) => t.startsWith("needs ")).map((t) => t.replace("needs ", ""));
    let s = plural(a.need, NOUN[a.group]);
    if (!a.without.length) s += " of any sort";
    if (a.kinds > 1) s += `, split evenly between ${a.kinds} different foods`;
    if (foods.length) s += `, with no ${listWords(foods)}`;
    if (tools.length) s += `, that can be eaten without a ${listWords(tools)}`;
    return s;
  }

  function renderPlan() {
    view = compute();
    const { plan, bags, skipped, asks, problems } = view;
    const size = GROUPS.reduce((s, g) => s + state.menu[g], 0);
    const full = plan.short.filter((n) => n === 0).length;
    const missing = plan.short.reduce((a, b) => a + b, 0);

    $("headline").textContent = !bags.length ? "Add the number of bags to see a plan."
      : !size ? "Choose what goes in each bag to see a plan."
      : !missing ? `All ${plural(bags.length, "bag")} can be full.`
      : `${full} of ${plural(bags.length, "bag")} can be full. ${plural(missing, "item")} missing.`;
    $("safety").className = "safety" + (problems.length ? " bad" : "");
    $("safety").textContent = !bags.length || !size ? "" : problems.length ? "Don’t pack this. " + problems[0]
      : "Double-checked: no bag has a food it can’t have, going by the boxes you ticked, and nothing is used twice.";

    if (picked > bags.length) picked = 1;
    $("bagGrid").replaceChildren(...(size ? bags : []).map((bag, b) => h("button", {
      type: "button", class: "bag" + (plan.short[b] ? " short" : ""), "aria-pressed": String(bag.id === picked),
      "aria-label": `Bag ${bag.id}, ${plan.total[b]} of ${size} items${bag.avoid.length ? ", has limits" : ""}`,
      onclick: () => {
        picked = bag.id;
        document.querySelectorAll(".bag").forEach((el, i) => el.setAttribute("aria-pressed", String(i === b)));
        renderDetail();
      },
    }, h("b", {}, String(bag.id), bag.avoid.length ? h("i", { title: "Has limits" }, "!") : null),
      ...GROUPS.filter((g) => state.menu[g]).map((g) => h("span", { class: "pips" },
        ...Array.from({ length: state.menu[g] }, (_, i) => h("span", { class: i < plan.groups[g].got[b] ? "" : "miss" }))))))); 
    renderDetail();

    $("ask").hidden = !asks.length;
    $("ask").replaceChildren(...(asks.length ? [
      h("h3", { style: "margin-top:0" }, "Ask for exactly this"),
      h("ul", {}, ...asks.map((a) => h("li", {}, askLine(a)))),
      h("p", {}, "Collect these, in foods that aren’t already on your shelf, and every bag is full."),
      h("button", { type: "button", onclick: copyAsk }, "Copy as a message"),
    ] : []));
    $("skipped").replaceChildren(...(skipped.length ? [h("p", { class: "hint" },
      `Left out because the date passes before Sunday night: ${skipped.map((i) => i.name || "unnamed food").join(", ")}.`)] : []));

    const owed = Object.entries(state.owed).filter(([no, n]) => n > 0 && no <= state.bagCount).map(([no]) => Number(no));
    $("owedNote").textContent = owed.length ? `Short in past weeks, so first in line now: bag ${ranges(owed.sort((a, b) => a - b))}.` : "";
    $("undo").hidden = !state.last;
    $("finish").disabled = !plan.total.some((n) => n > 0) || problems.length > 0;
  }

  function renderDetail() {
    const { plan, bags } = view;
    const b = bags.findIndex((x) => x.id === picked);
    if (b < 0 || !plan.contents.length || !Object.keys(plan.groups).length) return $("bagDetail").replaceChildren();
    const lines = plan.contents[b].map((c) => h("li", {}, c.n > 1 ? `${c.name || "Unnamed food"} ×${c.n}` : c.name || "Unnamed food"));
    GROUPS.forEach((g) => {
      const miss = plan.groups[g] ? plan.groups[g].slots - plan.groups[g].got[b] : 0;
      if (miss) lines.push(h("li", { class: "missing" }, `Missing ${plural(miss, NOUN[g])}`));
    });
    $("bagDetail").replaceChildren(h("strong", {}, `Bag ${bags[b].id}`),
      bags[b].avoid.length ? ` can’t have: ${bags[b].avoid.join(", ")}` : " has no limits", h("ul", {}, ...lines));
  }

  async function copyAsk(e) {
    const btn = e.currentTarget;
    const short = new Set(view.asks.map((a) => a.group));
    const already = state.items.filter((i) => i.qty > 0 && i.name && short.has(i.group)).map((i) => i.name);
    const text = `We’re packing weekend food bags for ${state.packDate} and we’re short. Can you help with any of these?\n` +
      view.asks.map((a) => `• ${askLine(a)}`).join("\n") + "\nUnopened, shelf-stable, single-serving please." +
      (already.length ? `\nWe already have these, so please pick something different: ${already.join(", ")}.` : "");
    try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; }
    catch (err) { window.prompt("Copy this message:", text); }
    setTimeout(() => { btn.textContent = "Copy as a message"; }, 2000);
  }

  // ---------- printing ----------
  function printCards() {
    const { plan, bags } = view;
    $("print").replaceChildren(h("div", { class: "cards" }, ...bags.map((bag, b) => h("article", {}, h("h2", {}, String(bag.id)),
      h("ul", {}, ...plan.contents[b].map((c) => h("li", {}, c.n > 1 ? `${c.name} ×${c.n}` : c.name)))))));
    window.print();
  }
  function printPull() {
    const { plan, bags } = view;
    const rows = [];
    GROUPS.forEach((g) => state.items.filter((it) => it.group === g && plan.used[it.id]).forEach((it) => {
      const by = {};
      bags.forEach((bag, b) => plan.contents[b].forEach((c) => { if (c.id === it.id) (by[c.n] = by[c.n] || []).push(bag.id); }));
      const where = Object.keys(by).sort().map((n) => (n > 1 ? `${n} each: ` : "") + ranges(by[n])).join("; ");
      rows.push(h("tr", {}, h("td", {}, it.name), h("td", {}, String(plan.used[it.id])), h("td", {}, where)));
    }));
    $("print").replaceChildren(h("h2", {}, `Shelf sheet for ${state.packDate}`), h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Food"), h("th", {}, "Take"), h("th", {}, "Put one in bags"))), h("tbody", {}, ...rows)));
    window.print();
  }

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = [[]];
    let cell = "", quoted = false;
    text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { rows[rows.length - 1].push(cell); cell = ""; }
      else if (c === "\n") { rows[rows.length - 1].push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
      else cell += c;
    }
    rows[rows.length - 1].push(cell.replace(/\r$/, ""));
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  async function importCSV(file) {
    const rows = parseCSV(await file.text());
    const head = (rows.shift() || []).map((x) => x.trim().toLowerCase());
    const col = (...names) => head.findIndex((x) => names.includes(x));
    const c = { name: col("name", "food", "item"), group: col("group", "food group"), qty: col("quantity", "qty", "how many"), tags: col("contains", "allergens"), date: col("use by", "useby", "expires") };
    if (c.name < 0 || c.group < 0 || c.qty < 0) return alert("That file needs a first row with the columns name, group and quantity. Contains and use by are optional. Your shelf hasn’t changed.");
    const odd = [];
    const items = rows.map((r, n) => {
      const get = (k) => (c[k] < 0 ? "" : (r[c[k]] || "").trim());
      const group = GROUPS.find((g) => g.toLowerCase() === get("group").toLowerCase());
      const words = get("tags").toLowerCase().split(/[;|,]/).map((t) => t.trim()).filter(Boolean);
      const qty = Number(get("qty")), date = get("date");
      const bad = [];
      if (!group) bad.push(`food group “${get("group")}”`);
      if (!/^\d+$/.test(get("qty"))) bad.push(`quantity “${get("qty")}”`);
      words.filter((w) => !TAGS.includes(w)).forEach((w) => bad.push(`“${w}” under contains`));
      if (date && !/^\d{4}-\d\d-\d\d$/.test(date)) bad.push(`date “${date}” (use 2027-01-31 style)`);
      if (bad.length) odd.push(`Row ${n + 2}: ${bad.join(", ")}`);
      return { id: newId(), name: get("name"), group, qty, tags: words, useBy: date };
    });
    // An unread allergen is dangerous, so nothing loads until every row is understood.
    if (odd.length) return alert("Some rows weren’t understood, so your shelf hasn’t changed.\n\n" + odd.slice(0, 8).join("\n") + (odd.length > 8 ? `\n…and ${odd.length - 8} more` : ""));
    state.items = clean({ items }).items;
    renderShelf(); touch();
  }
  function exportCSV() {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const text = ["name,group,quantity,contains,use by", ...state.items.map((i) => [i.name, i.group, i.qty, i.tags.join("; "), i.useBy].map(q).join(","))].join("\r\n");
    const a = h("a", { href: URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv" })), download: "friday-bags-shelf.csv" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- wiring ----------
  $("addItem").onclick = () => {
    state.items.push({ id: newId(), name: "", group: GROUPS[0], qty: 0, tags: [], useBy: "" });
    renderShelf(); save();
    $("shelf").querySelector("li:last-child input").focus();
  };
  $("addLimit").onclick = () => {
    let no = 1;
    while (state.limits.some((l) => l.no === no)) no++;
    state.limits.push({ no, avoid: [] });
    renderLimits(); touch();
  };
  $("packDate").onchange = (e) => { if (e.target.value) { state.packDate = e.target.value; markStale(); touch(); } };
  $("bagCount").oninput = (e) => { state.bagCount = Math.min(300, Math.max(0, Math.floor(Number(e.target.value) || 0))); touch(); };
  $("allowTwo").onchange = (e) => { state.maxSame = e.target.checked ? 2 : 1; touch(); };
  $("startOwn").onclick = () => { state = blank(); save(); renderSetup(); renderPlan(); $("addItem").focus(); };
  $("importBtn").onclick = () => $("importFile").click();
  $("importFile").onchange = (e) => { if (e.target.files[0]) importCSV(e.target.files[0]); e.target.value = ""; };
  $("exportBtn").onclick = exportCSV;
  $("printCards").onclick = printCards;
  $("printPull").onclick = printPull;
  $("finish").onclick = () => {
    const { plan, bags } = view;
    state.last = JSON.stringify({ items: state.items, owed: state.owed, packDate: state.packDate });
    state.items = state.items.map((it) => ({ ...it, qty: it.qty - (plan.used[it.id] || 0) }));
    const owed = {};
    bags.forEach((bag, b) => { owed[bag.id] = (state.owed[bag.id] || 0) + plan.short[b]; });
    const least = Math.min(...Object.values(owed)); // only the gap between bags matters
    Object.keys(owed).forEach((k) => { owed[k] -= least; });
    state.owed = owed;
    state.packDate = addDays(state.packDate, 7);
    save(); renderSetup(); renderPlan();
  };
  $("undo").onclick = () => { Object.assign(state, JSON.parse(state.last), { last: null }); save(); renderSetup(); renderPlan(); };
  document.addEventListener("click", (e) => {
    document.querySelectorAll("details.tags[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    document.querySelectorAll("details.tags[open]").forEach((d) => { d.open = false; d.querySelector("summary").focus(); });
  });

  renderSetup();
  renderPlan();
})();
