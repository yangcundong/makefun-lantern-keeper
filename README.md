# The Lantern Keeper's Last Watch

A one-room escape game built for make.fun's **best-escape-room-game-20261221-1600** bounty ($100, top 50).

You are the lighthouse keeper's relief, locked in the study just before dawn.
One room in a single frame, three locks:

1. **The desk drawer** — a brass key hides where feet land first.
2. **The keypad wall safe** — its three digits are counted off the bookshelf
   (sea-glass, ember, brass spines), as the torn log page explains.
3. **The symbol dial** on the door chain — it needs the crank from the safe,
   and its order (moon, wave, star) is woven into the rug in plain sight.

Click objects to search them, use the inventory at bottom-left, press **H**
for a hint, **Esc** to close panels, **M** for sound. The safe keypad and
the dial rings also answer the keyboard (digits, and 1/2/3).

All art is drawn on a canvas and all sound is synthesised — no assets, no
network. Play it by serving `game/` statically, e.g. `node serve.ts` then
open http://localhost:8080.

Screenshots in `screenshots/` are real renders of the game in a browser
(title, the room, the keypad safe, the door dial).
