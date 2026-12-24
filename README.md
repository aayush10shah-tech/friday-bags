# Friday Bags

Many schools send bags of food home on Fridays with students who may not have enough to eat over the weekend. Volunteers, often student clubs, pack those bags from whatever was donated.

Friday Bags takes what's on the shelf and works out what goes in each bag. It splits food fairly, keeps each bag clear of foods that student can't have, uses the oldest food first, and tells you exactly what to ask donors for.

![The plan: 30 bags, what is missing and what to ask for](submission/screenshots/01-plan.png)

**Watch the demo (2:22): https://youtu.be/WCGKcELfiI0**

Built for GenHacks 2026.

## Run it

Use it at **https://aayush10shah-tech.github.io/friday-bags/**, or open `index.html` in a browser. There is nothing to install, no account and no server. It starts with a made-up sample week.

Run the tests with Node 20 or newer:

```
node --test
```

## What it does

- **Limits.** Mark bags by number, never by name: allergens, no pork, no meat, no stove, no can opener.
- **Fair split.** In each food group, no bag can get more unless a bag with the same or less loses one.
- **Fair over time.** A bag that was short in past weeks goes first when there's a tie.
- **Oldest first.** Food that expires sooner is used first, without making any bag smaller. Food that expires before Sunday night is left out.
- **Ask list.** A short list of what to collect. Bring those items, in foods not already on the shelf, and every bag is full.
- **Printing.** One card per bag, and a shelf sheet saying which bags each food goes in.
- **CSV.** Save the shelf or load it from a spreadsheet. If any row isn't understood, nothing loads, because a skipped allergen is dangerous.

## How the fair split works

`solver.js` handles each food group separately. Every bag asks for its first item, then every bag asks for its second, and so on. If a bag asks and nothing suitable is left, the solver looks for a chain of swaps: bag 3 gives its rice cakes to bag 13, and takes crackers instead. This is an augmenting path in a bipartite flow network. A swap never lowers how many items another bag has.

The sets of requests that can be granted together form a matroid, which is why this simple greedy order gives the best max-min split rather than just a decent one. A second pass uses the same kind of swap to replace later-dated food with sooner-dated food.

## How it's tested

- 600 small random cases are compared with every possible packing, to check the split is the fairest one.
- 600 more check that no packing with the same split uses older food.
- 300 larger cases go through an audit that shares no code with the solver. The same audit runs in the app each time the plan changes.
- 300 cases check that collecting the ask list fills every bag.

## Limits you should know about

- It only knows the boxes someone ticks. **Read every label.** It can't see "may contain" warnings or recipe changes.
- It balances the number of items, not calories or nutrition.
- Data lives in one browser on one device. Save a CSV as a backup.
- It hasn't been used by a real packing program yet.

## Credits

No libraries, fonts or images from anyone else. Made by Aayush Shah with the assistance of Claude Code, which proposed the idea, wrote the code and tests, and drafted the write-up and demo video. The app itself uses no AI. The video narration is a synthetic voice (Kokoro TTS).

The "no stove, no can opener" limits follow advice in Mississippi State University Extension's [backpack food program fact sheet](https://extension.msstate.edu/publications/happyhealthy-fact-sheet-backpack-food-programs).

MIT licence.
