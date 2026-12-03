# V4 pilot: feedback from the app

The pilot is now running in the app's own renderer: the server's pictures and the studio's canvas. Every joint has been swept across its full range, and the round picture checked at 192, 96 and 32 px. The construction works: the pivots, the stacking, the hand sprites and their wrist data all line up, and every pose lands where it should.

**Before producing the other 98 layers, please do one more round on the pilot's pieces** (body, hoodie, jeans, sneakers) with the joint fixes below. Joint construction is the part every outfit copies, so it's worth getting right once.

Sheets referred to are in `sheets/`. They show the joints at 2× and use a plain background.

## What works

- **Wrists:** the cuff covers the wrist at every angle, and hand and cuff widths match (`j-wrist.png`).
- **Neck and waist:** the head turns ±12° and the torso leans ±8° with no gaps (`j-neck-waist.png`).
- **Hands:** all four read well and sit right at the wrist. The `drawn_for` and wrist numbers are correct.
- **Ankle pivots:** the move to y 1315 is accepted.
- **The poses:** all seven poses your hands allow render cleanly at full size (`poses-full.png`).

## A change on our side that makes joints easier

At the shoulder, elbow, hip and knee, **the app now hides any part of the front piece's outline that lies over the piece behind it, within its joint cap.** So:

- **Outline every joint cap all the way round** with the normal contour line. Don't try to leave gaps or soft creases.
- **The app keeps only the part of that circle that's on the outside of the limb.** It shows as one continuous outer contour at any angle, and never as a line across the arm or leg.

## Joint fixes (must do before the rest)

1. **Outline the round ends.**
   - The pieces' round ends have no outline at all. The upper arm's at the shoulder, the forearm's at the elbow, and the thigh's at the knee are flat colour.
   - So the silhouette breaks at every angle: the elbow is an unlined blob, and the shoulder top has no contour.
   - Fix: give each cap the full contour circle (see above).
   - Sheets: `j-elbow.png`, `j-shoulder.png`, `j-knee.png`.
2. **End each piece's side lines where its round end starts.**
   - Today the side outlines run right through the joint to the pivot.
   - So at a bend they cross over the other piece: an X at the inside of the elbow at ±45°, and lines across the upper arm at ±135°.
   - Fix: stop each side line where it meets the cap circle.
   - Sheet: `j-elbow.png`.
3. **The hip piece needs round ends, not a square bottom.**
   - The jeans' and the body's `pelvis` pieces end in a straight horizontal cut below the crotch. It shows as a seam line across both thighs even standing still.
   - When the legs move, its corners stick out like a box (thigh −10°) or leave a straight edge (thigh +20°).
   - Fix: shape the pelvis piece's lower edge as two round caps centred on the hip pivots (467, 830) and (567, 830), radius about 42, plus the crotch between them. Round the thigh tops underneath to match.
   - Sheet: `j-hips.png`.
4. **Knees.**
   - The thigh's round end at the knee is wider than the leg, so it bulges out on both sides even at 0°.
   - At 20° a hole opens on the inner side of the knee.
   - Fix: make the cap about the leg's width (radius about 34), outlined, and run the shin's top end at least 34 px above the knee pivot under it.
   - Sheet: `j-knee.png`.
5. **Ankles.**
   - Turning the foot ±10° opens a gap between the jeans hem and the shoe.
   - Fix: the body's shin piece (skin) has to continue at least 40 px below the ankle pivot, down into the shoe, so something always fills under the hem.
   - Sheet: `j-knee.png` (ankle cells).
6. **Armpits.**
   - With the arm raised (40° to 150°), a small wedge of skin shows in the armpit.
   - Fix: the hoodie's torso piece has to cover the armpit and the side of the chest completely, up under where the sleeve cap sits.
   - Sheet: `j-shoulder.png`.

## Also

- **Sleeves:** agreed, they can look less rigid. A slight taper toward the cuff and a fold or two in the middle of each piece are good. Keep the area near the joints free of folds.
- **The master mannequin:** agreed, a fitted undergarment version is the right reference for the remaining clothes.
- **The round picture:**
  - We retuned three poses so the raised hand sits inside the round picture: `wave`, `fist_pump` and `rock` now bring the hand up beside the head. The updated `poses.json` is in this package.
  - At 96 px the hands read. At 32 px a raised hand is a few pixels, which is expected.
  - Sheet: `crops.png`.
- **The pin on the V4 hoodie** now lands on the end of a drawstring. Keep pins clear of the drawstrings, at about x 575, y 585.

## Still open from V3.2

These are the parts V4 keeps, so they're worth fixing in the same round:

- **Bob:**
  - a crescent of background still shows above each ear (`z-longhair.png`, right cell);
  - the back hair has a square notch at the bottom left.
- **Long hair:** rectangular seams still show at the sides below the ears: a horizontal line at about y 387 and vertical edges. They're hard to see on dark hair and obvious on light hair (`z-longhair.png`).
- **Side part and curly, under hats:** the edges are still soft and stair-stepped (`z-edges.png`).

Fixed and confirmed:
- the gaps above the ears on long hair;
- the afro and buns cut off on the left;
- buns under hats;
- the face layers stopping under the jaw;
- pins on the tank.

## Next

Send the revised pilot pieces (same files, same paths). We'll run the same sweeps. Once the joints pass, the remaining tops, bottoms, shoes, hands and the slab can follow the same construction.
