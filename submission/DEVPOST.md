# Devpost fields: Friday Bags (GenHacks 2026)

**Title:** Friday Bags

**Tagline:** Split donated food fairly across weekend bags, around allergies, and see exactly what to ask donors for.

**Track:** Healthcare & Environmental

**Built with:** javascript, html, css, node.js, github-pages, playwright, ffmpeg, kokoro-tts, claude-code

**Links:** https://aayush10shah-tech.github.io/friday-bags/ · https://github.com/aayush10shah-tech/friday-bags

**Video:** https://youtu.be/WCGKcELfiI0

## Description (Markdown)

## Inspiration
Many schools send food home on Fridays with students who may not have enough to eat over the weekend. Volunteers pack it from whatever was donated, and the shelf never matches the bags. There are 26 oatmeals, 9 tuna pouches and 30 bags. One student can't have milk. Another has no stove.

## What it does
You enter what's on the shelf, how many bags you need, and which bag numbers have limits. Friday Bags then:

- decides what goes in each bag, so nobody is short when a swap could have fixed it
- keeps every bag clear of the allergens ticked for it, and of food that needs a stove or can opener
- uses the oldest food first
- gives a bag that was short last week first pick this week when there's a tie
- writes the donation request: "8 snacks of any sort, and 3 with no pork, egg, peanut, milk or wheat"
- prints a card for each bag and a sheet for the shelf

It uses bag numbers, not names, and nothing is uploaded.

## How we built it
Plain HTML, CSS and JavaScript with no libraries. The solver treats packing as a flow problem. Bags take turns asking for one item. If nothing suitable is left, it looks for a chain of swaps between other bags (an augmenting path) that makes no other bag smaller. The sets of requests that can be granted together form a matroid, so taking turns like this gives the fairest possible split. A second pass swaps in food that expires sooner.

The tests compare the split with every possible packing on 600 small cases, and check the use-by order on 600 more. A separate audit re-checks every plan without using the solver's code. If it finds a problem, the app says not to pack.

## Challenges we ran into
- The first request list was correct but unhelpful. It asked for 11 snacks free of five allergens when only three of the short bags had limits. Now it asks for 8 of any sort and 3 careful ones.
- "Collect these and every bag is full" had a hole. If a donor brings more of something a bag already has, that bag still can't take it. The message now lists what's on the shelf and asks for something different.
- A misspelled allergen in a spreadsheet must never be skipped, so one bad row stops the whole import and names the row.

## Accomplishments that we're proud of
The split isn't just reasonable. On every small case we could check completely, it was the fairest one possible.

## What we learned
Fairness needs a definition before it can be tested. Ours is: no bag can get more unless a bag with the same or less loses one.

## What's next
No real packing group has used it yet, so that comes first. After that, balancing nutrition as well as item counts. It only knows what someone ticks, so volunteers still have to read every label.

## Built during the event; what we did not write
All of the app was written during GenHacks (from Dec 23, 2026). Reused from earlier projects: the GitHub Pages workflow and the demo-video capture and narration scripts. The app uses no libraries. Demo narration: Kokoro TTS (local). The sample week is made up. The "no stove, no can opener" limits follow [advice from Mississippi State University Extension](https://extension.msstate.edu/publications/happyhealthy-fact-sheet-backpack-food-programs).

## AI statement
This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and tests, and draft the write-up and demo video, which has a synthetic voice. The app itself uses no AI.
