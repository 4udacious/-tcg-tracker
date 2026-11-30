# V4 revised pilot: feedback from the app

The revised pilot was checked in the app's own renderer:

- every joint swept across its full range, **on both sides** this time;
- the seven poses the four hands allow;
- the round picture at 192, 96 and 32 px.

**The joints pass. Please go ahead with the remaining layers** using this construction. Sheets are in `sheets/`.

## What's fixed

- **Shoulders and elbows:** round, outlined caps, with sides that end at the cap. One continuous contour at every angle, on both sides. The armpit wedge is gone (`j-shoulder-*.png`, `j-elbow-*.png`).
- **Hips:** the two round caps work. No box corners and no straight seam across the thighs at any tilt or leg angle (`j-hips-*.png`).
- **Knees:** no bulge and no hole at ±20° (`j-knee-*.png`).
- **Hair:**
  - long hair has no more seams on light colours;
  - the bob's ear crescent is filled;
  - side part and curly under hats are smoother.

  These go live now with the current parts.

## A change on our side

**The bare body is now drawn under everything worn.**

- The faint pale rings at the hips and knees came from our stacking. The skin thigh's cap sat above the jeans shin, and the skin pelvis's caps above the jeans thighs, at the same radius.
- The app now draws all the body pieces first, then shoes, then bottoms, then the top.
- So **a clothing cap can be the same size as the body cap under it.** It no longer has to be bigger.

The brief's per-leg order ("body shin, shoe, bottoms shin, body thigh, bottoms thigh") is replaced by this.

## Pins

- **Draw pins once, centred at (540, 600)**, as in V3.2. That's where they sit on every current top.
- The app moves them to each V4 top's spot. For the hoodie that's (575, 585), clear of the drawstrings, as you suggested.
- We've kept the V3.2 pin files, because the revised ones sat on the current tank's armhole edge.
- **For each new top, tell us its pin spot** (the pin's centre, on fabric, clear of drawstrings, zips, patches and armholes). We add it to the app.

## Small things to carry into the remaining art

- **Jeans shins:** the outer edges below the knee are stair-stepped (`j-knee-*.png`). Please keep shin and sleeve contours anti-aliased at full resolution.
- **Ankles:** turning the foot ±10° shows a thin cream sliver between the hem and the sneaker's collar. It only appears at the ankle's limits, so it isn't blocking.
- **Inner elbow at sharp bends:** the end of the forearm's side line leaves a short tick in the crease. It's acceptable; a slightly tapered end would make it softer.
- **Bob:** a small step remains on the outer left edge at about ear height. It's minor.

## Next

Produce the remaining 98 layers:

- the other six tops;
- joggers, shorts and the skirt;
- high-tops and boots;
- eight hand gestures;
- the slab.

Use the same construction, the same paths and `files-v4.json`. Include each new top's pin spot. We'll run the same sweeps on each item as it arrives. You can send items in batches.
