# V4 tops batch: feedback from the app

All six tops are in the app. We checked, in the app's own renderer:

- every top in every pose the current hands allow;
- shoulders and elbows across their range, on both sides;
- the two-tone tops in four colour pairs each;
- all three pins on every top;
- bare wrists, which the pilot couldn't show.

Sheets are in `sheets/`.

**The tops are accepted, with one body fix needed before the next batch** (item 1) and two small top fixes (items 2 and 3).

## What works

- **All six tops in every pose:** the long sleeves reuse the hoodie's caps, and they hold at every shoulder and elbow angle on both sides (`tops-poses.png`, `tops-joints-r.png`, `tops-joints-l.png`).
- **Second colours:** the jacket's inner tee, the varsity sleeves and the sweater's band all recolour independently and read well in every pair we tried (`tops-colors.png`).
- **Pins:** your spots are accepted as given. Every pin lands on fabric on every top (`tops-pins.png`). The app reads `pin-spots.json` directly.
- **The tank:** its armhole line sits right in every pose.

## Must fix before the next batch

1. **The bare wrist (body forearm).** Under a sleeve the cuff hides the join and it looks great. But with the tee or tank the bare forearm shows, and its wrist end isn't finished:
   - it ends in a **flat straight cut**, wider than the hand's wrist, so there's a step where the hand meets it;
   - the side contours fade out into **soft, smudgy brush ends** just above the wrist;
   - there's a gap between the forearm's contour and the hand's.

   This shows on every bare-armed character, in every pose (`wrists.png`, top row; the hoodie row below shows the same hands under cuffs). Please:
   - give `body/base/forearm_{r,l}` a **round, outlined wrist end** centred on the wrist pivot, radius about 20, the same construction as the elbow;
   - match its width to the hands' wrist stubs;
   - run both side contours crisply all the way to it.

   The app now hides any part of the forearm's own outline that lies over the hand near the wrist, as it does at the elbow. So the round end can be outlined all the way round, and the wrist still reads as one piece of skin. A cuff's edge is unaffected.

   Hands: check each hand's wrist stub is about the same width as the forearm's end, and long enough (about 25 px) to tuck under it at the wrist's full range (±40°).

## Small top fixes

2. **Varsity shoulders.**
   - With a contrasting sleeve colour, the sleeve's round cap shows as a full circle on the body colour, so the shoulder reads like a ball joint (`tops-colors.png`, `zoom.png`).
   - Fix: give the varsity torso a shoulder yoke in the sleeve colour (`fill2`) under each sleeve cap, so the cap's edge lies on the same colour and the visible seam sits a little further in.
3. **Track jacket stripes at the elbow.**
   - At sharp bends, the end of the upper arm's cream stripe pokes out as a small white point in the elbow crease (`tops-joints-*.png`, track row, el 90 and 135).
   - Fix: end each stripe a few px before the sleeve's round cap, the same way the side lines do.

## Noted, not blocking

- Bare upper arm hanging straight down (−35°) with the tank: the armhole edge line runs a short way down the inside of the arm. No current pose holds the arm that low, so it's fine.
- The items carried from before (jeans shin edges, ankle sliver, inner elbow tick, bob step) are unchanged, as you said.

## Next

Send the forearm wrist fix and the two top fixes, with the remaining 42 files if they're ready:

- joggers, shorts, skirt;
- high-tops, boots;
- eight hand gestures;
- the slab.

The bare-wrist fix matters for the shorts and skirt too, since those characters will often wear the tee or tank.
