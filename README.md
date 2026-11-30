# EMBERHOLD — Last Lantern of the Ashen Vale

A survival game for the make.fun competition **best-survival-game-20261130-2200**
("Make the best survival game").

Rook the lantern-keeper is stranded in the Ashen Vale, a grey valley where
ember-pines smoulder and ash-wolves prowl after dark. By day Rook gathers
wood, stone, fibre and berries; by night the cold bites and the wolves come,
and only lantern light and fire hold them off. Survive five nights and see
the dawn of day six.

## How to play

- **WASD / arrows** — move, **Shift** — sprint (costs stamina)
- **E** (hold) — gather beside a tree, boulder or bramble
- **Q** — craft menu (torch, campfire, spear, shelter, cooked meal, bandage, pelt cloak)
- **F** — toggle the lantern, **Space** — spear thrust
- **1–4** — eat berries, eat a meal, use a bandage, toggle the lantern
- **G** — feed the campfire wood, **P** — pause, **M** — mute
- Click the craft recipes and inventory slots with the mouse.

Health, hunger and warmth drain on screen. Hunger falls steadily; warmth
falls at night and near the cold hollows, and rises beside a campfire or
inside the lantern's glow. Wolves will not enter lit ground — light is both
the defence and the resource the day is spent building.

## Run it

```
node serve.ts        # then open http://localhost:8080
```

No build step, no network request: `game/` is plain static files.

## Screenshots

Four staged scenes, taken from the game's own code in a headless browser
(see `shots.json`): midday gathering, dusk crafting at the campfire, night
with wolves circling the lantern light, and dawn of day four at the
finished camp.

## Licence

MIT — see `LICENSE`.
