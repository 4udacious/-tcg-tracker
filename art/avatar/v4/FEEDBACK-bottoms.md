# V4 bottoms batch and tops fixes: feedback from the app

We checked, in the app's own renderer:

- every bottom in every pose the current hands allow;
- hip tilt, thigh and knee sweeps for every bottom, **on both sides**;
- the ankle at −10°, 0° and +10°, plus a bent knee and `cheer`, for every bottom with every pair of shoes (12 combinations);
- bare wrists at −40°, 0° and +40° with two hands, on both sides;
- the varsity and track jacket again, on both sides;
- the two-tone tops in four colour pairs.

Sheets are in `sheets/`.

## Accepted

- **Bare wrists:** the round wrist end and the matched hand widths work. Bare and cuffed wrists read as one piece at every angle, on both sides (`wrists.png`, `tee-wrists.png`).
  - The faint ring visible in your local renders came from our side: the app was placing the wrist's hiding circle using the hand sprite's coordinates. That's fixed, and the round end now disappears into the hand as intended.
- **Varsity:** the shoulder yokes fix the "ball joint", in every colour pair (`tops-colors.png`, `vt.png`).
- **Track jacket:** the stripes now stop clear of the elbow, on both sides (`vt.png`).
- **Shorts:** they hold at every hip and knee angle on both sides, and bare knees bend cleanly.
- **Skirt:** it covers the hips at every tilt, and the legs swing cleanly underneath (`bottoms-legs-*.png`).
- **High-tops and boots:** they work with all four bottoms at every ankle angle. Trouser hems sit over them, and the bare-leg versions are clean (`feet-r.png`).

## Joggers: one cleanup pass needed

The construction holds, but the art carries leftovers from the V3 raster (`bottoms-poses.png`, `zoom.png`):

1. **Cream stripes beside the crotch.** The V3 joggers' cream background between the legs is baked into the line layers: `thigh_r_line.png` (x 482–494, y 862–948), `thigh_l_line.png` (x 538–548, y 862–954) and `pelvis_line.png` (x 495–537, y 844–854). It shows as two cream slits either side of the crotch in every pose. Remove those pixels; the line layers should only hold the outline and fixed details.
2. **Jagged contours.** The outer and inner leg outlines are stair-stepped all the way down, worse than the jeans. Please redraw them with clean anti-aliasing at full resolution.
3. **Smudges.** Soft, semi-transparent dark shading patches sit inside the knees and lower legs (thousands of semi-transparent pixels in each `shin_*_line.png`). They read as dirt once coloured. Flat colour with a crisp fold line or two, as on the other clothes.
4. **The knee bulge.** The bunched shape at the knee wobbles in and out at ±20°. A gentler taper through the knee would hold better.

## Small

- **Shorts hem at a hip tilt:** at a 6° tilt, a second dark line shows just under the hem on the lower side, where the thigh piece's hem and the pelvis piece's hem meet. Let one of the two own the hem line (`zoom.png`, "shorts hem").
- **Knee shading on the jeans:** the jeans also have a soft dark triangle inside each knee (`bottoms-legs-*.png`). It's the same kind of smudge as on the joggers, and minor.

Still open from before, not blocking: the jeans shin stair-steps, the ankle sliver, the inner elbow tick, the bob step, and the low-arm tank.

## Next

Send:

- the joggers cleanup and the shorts hem;
- the eight remaining hand gestures, using the same wrist construction as the fixed four;
- the slab.

That's 18 new files plus the fixes. Then all 15 launch poses can be checked together, and the set is complete.
