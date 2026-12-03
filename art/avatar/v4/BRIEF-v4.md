# Avatar parts: V3.2 fixes, then V4 with poses

Members will be able to pose their character: waving, cheering, hands on hips, pointing, rock on, showing off a graded slab, and more. To get there, the body and clothes are cut into pieces at the joints, like a paper doll on pins. A small skeleton rotates the pieces into each pose, so every piece of clothing works in every pose without being redrawn per pose. It stays 2D, in the same style.

There are two deliveries:

1. **V3.2:** fixes to the parts V4 keeps as they are: the head, hair, hats, glasses, accessories, pins and cape. They drop straight into the current app.
2. **V4:** the body, tops, bottoms and shoes, cut at the joints, plus 12 hand gestures and a slab to hold.

A third set, **V5**, comes later: the character turned three-quarters, for more dynamic poses. It gets its own brief, but V4 should be built with it in mind (see Looking ahead).

## In this package

| File | What it is |
|---|---|
| `BRIEF-v4.md` | This brief. |
| `rest-pose-guide.png` | The drawing pose, with every pivot and joint cap marked. |
| `poses.png` | The 15 launch poses as stick figures. |
| `rig.json` | The skeleton: bones, pivots, how far each turns. The pivots are proposals measured from V3.1. Move them to fit your drawing and send the file back with the final numbers. |
| `poses.json` | The launch poses as angles, so your reference renderer can pose your pieces. Approximate: the app's poses get tuned once the art is in. |
| `files-v4.json` | Every file V4 needs: its path, the bone it rides on, its stacking group, what colours it, and whether it's new, kept, or kept with a V3.2 fix. |
| `hands.json` | The 12 hand gestures and the slab, with fields for you to fill in. |
| `sheets/` | The V3.1 combination sheets the fixes below refer to. They use colours picked to show seams. |

Sides: **`_r` is the character's right, which is your left** as you look at the canvas; `_l` is their left. All coordinates are on the 1024 × 1536 canvas.

---

# Part 1: V3.2, fixes to the parts V4 keeps

These parts carry into V4 unchanged, so they're worth fixing once, now. Keep every path and the registration the same.

1. **Gaps above the ears (long, bob, afro, buns; check the ponytail too).**
   - The background shows through in a crescent between the front hair and the top of each ear, at about x 400–420 and 600–625, y 320–350.
   - The back layers only cover a strip at the nape: the afro's `back_fill` runs y 313–418 only.
   - Fix: make the back hair fill the whole head shape behind the ears.
   - Files: `hair/{long,bob,afro,buns}/back_*`, plus `back_hat_*` for long and ponytail.
   - Sheets: `z-ears.png`, `z-cutoff.png`.
2. **Afro and buns cut off on the left.** The left side ends in a straight vertical line.
   - `hair/afro/front_fill.png` stops at x 341 for 129 rows.
   - `hair/buns/front_fill.png` stops at x 337 for 76 rows.
   - Fix: redraw the left side round, matching the right.
   - Sheet: `z-cutoff.png`.
3. **Patch seams in the long hair and bob.** There are straight horizontal and vertical seams, and darker blocks behind the shoulders. They're hard to see on black hair and obvious on light hair.
   - Fix: the fills should be clean ramp greys, mostly #A0A0A0.
   - Files: `hair/long/back_fill.png`, `back_hat_fill.png`, `hair/bob/back_fill.png`.
   - Sheet: `z-ears.png`.
4. **Buns under hats.**
   - Part of the buns pokes out behind a cap.
   - Fix: add `hair/buns/back_hat_fill.png` and `back_hat_line.png`, as long hair and the ponytail have.
   - Sheet: `z-hairhat.png`.
5. **Soft, stair-stepped edges.** These look upscaled next to everything else:
   - the side part (`front_*` and `front_hat_*`);
   - the curly hair's `front_hat_*`.

   Redraw them at full size with clean anti-aliasing.
   - Sheet: `z-edges.png`.
6. **Afro shading.** Light afro hair shows blotchy darker patches on the left and bottom. Fix: clean ramp greys.
   - Sheet: `z-cutoff.png`.
7. **The face layers stop under the jaw.**
   - Today the face layers carry the neck down and end in a square-cornered block that sits on top of every collar.
   - Fix: end the face's skin just below the jaw (by about y 450) and leave the neck to the body.
   - Files: `face/{round,oval,square}/fill.png`, `line.png`.
   - This fixes the collars now. It's also what lets the head turn in V4.
8. **Pins.**
   - On the tank, a pin lands on the armhole edge, half on skin.
   - Fix: move all three pins about 25 px toward the centre (about x 540, y 600), so they sit on fabric on every top.
   - Files: `pin/*`.
   - Sheets: `z-neck-pin.png`, `acc-top.png`.
9. **Optional: the hoodie's hood holes**, only if V4 is more than a few weeks off. There are two rectangular holes on either side of the neck, at about x 425–465 and 560–600, y 395–410.
   - The hoodie is everyone's default top, so this one shows a lot.
   - It's redrawn in V4 anyway, so skip it if V4 is close.

Stubble running past the jaw is clipped to the face in code, so it needs no art.

The body, tops, bottoms and shoes aren't in V3.2. They're cut up and redrawn in V4, and their V3.1 problems are listed there as requirements.

---

# Part 2: V4, the pose rig

## How it works

- **Pieces:** every body part and piece of clothing that moves is drawn as separate pieces, one per bone: upper arm, forearm, thigh, shin and so on.
- **Placement:** each piece is drawn **in place on the full canvas, in the rest pose**, exactly as the V3 parts were drawn in place. It isn't drawn on its own little canvas.
- **Posing:** a pose is just a list of angles. The app turns each piece about its bone's pivot. A child bone follows its parent: turn the upper arm, and the forearm and hand go with it.
- **Joints:** where two pieces meet, round overlapping ends hide the join at every angle.
- **Hands:** hands are separate small sprites in several shapes (fist, open, pointing...), so a pose can choose its hand.
- **Colour:** unchanged. Tintable layers stay in the grey ramp, and the app recolours them.
- **What stays:** the head, hair, hats, glasses, accessories, pins and cape keep their V3.2 files. They ride on the head or torso bone as whole layers.

## The rest pose

This is the pose you draw every piece in (`rest-pose-guide.png`).

- **Head, torso, legs and feet:** exactly as V3.1. The head parts are kept, so this must not move.
- **Arms:** both arms straight, raised to **35° out from straight down**, palms facing the thighs. This opens up the armpits and the sides of the torso, which have to be drawn complete because they show when an arm lifts.
- **The figure in the guide:** its arms are the V3.1 arms rotated as a rough guide only. Please draw them properly, and make a V4 version of the master mannequin in this pose (`reference/master-mannequin-v4.png`) for future work.
- **The default pose:** the app's default `idle` pose rotates the arms back down, so a member who never picks a pose looks as they do in V3.

## The skeleton

The pivots are proposals measured from V3.1 (`rig.json`); adjust them to your drawing. Ranges are how far each bone turns from the rest pose, in degrees. Positive raises a limb outward. The two sides are mirrored, so the same numbers make a symmetric pose.

| Bone | Parent | Pivot | Carries | Range |
|---|---|---|---|---|
| `root` | none | 512, 830 | Pelvis: hips and crotch | −6 to 6: a hip tilt, for weight on one leg |
| `torso` | root | 512, 780 | Chest, waist, neck; the top's torso; accessories, pins, cape | −8 to 8 |
| `head` | torso | 512, 455 | Every head part, including the hair behind the head | −12 to 12 |
| `upperarm_r` / `_l` | torso | 416, 500 / 608, 500 | Upper arm and sleeve | −35 to 150 |
| `forearm_r` / `_l` | upperarm | 305, 659 / 719, 659 | Forearm, sleeve and cuff | any angle |
| `hand_r` / `_l` | forearm | 227, 770 / 797, 770 | A hand sprite (and the slab) | −40 to 40 |
| `thigh_r` / `_l` | root | 467, 830 / 567, 830 | Thigh; trouser or shorts leg | −10 to 20 |
| `shin_r` / `_l` | thigh | 406, 1076 / 606, 1076 | Shin and ankle; lower trouser leg | −20 to 20 |
| `foot_r` / `_l` | shin | 376, 1283 / 632, 1283 | The shoe | −10 to 10 |

The arm range runs from hanging straight down (−35) to overhead (150). The legs move only a little, for stance and weight shift. For weight on one leg, the pelvis tilts, the shoulders tilt the other way, and the app keeps the lower foot on the ground. This is a front-facing rig, so knees don't really bend toward the viewer.

## Joints

Rigid pieces open gaps and show hard edges at joints unless they're drawn for it. At every joint:

- **The front piece owns the joint.** Its end is a **round cap centred on the pivot**, with a radius of about half the limb's width there plus a few px. The guide's orange circles show the sizes.
  - Shoulder: about 34 px.
  - Elbow: about 26 px.
  - Wrist: about 20 px.
  - Hip: about 42 px.
  - Knee: about 34 px.
  - Ankle: about 26 px.
- **The back piece runs on underneath** at least one cap radius past the pivot, also rounded, so nothing opens up as the joint turns.
- **No outline inside the overlap.**
  - The back piece's line stops where the front piece covers it.
  - The front piece's cap can carry a short, light crease where it crosses the limb, but never a full hard circle across the arm.
  - The outer contour must read as one continuous line at every angle in the range.
- **Which piece is in front:**

  | Joint | In front | Behind |
  |---|---|---|
  | Shoulder | upper arm | torso |
  | Elbow | forearm | upper arm |
  | Wrist | sleeve cuff and forearm | hand |
  | Hip | pelvis | thigh |
  | Knee | thigh | shin |
  | Ankle | shoe | shin |
  | Neck | head | torso |

  At the ankle, trouser legs go over the shoe.
- **Clothing covers its body piece, cap included.** A sleeve's round end sits exactly over the arm's, so no skin peeks out at any angle.
- **No direction-specific creases at joints.** The elbow turns a full circle, so wrinkles drawn for one direction look wrong in the other. Keep folds on the middle of each piece.
- **Overlaps that aren't joints:**
  - The torso and pelvis overlap at least 40 px at the waist, so the torso can lean without a gap. A top's hem sits over the waistband.
  - The pelvis tilts up to 6° while the thighs turn the other way, so the thigh caps must stay hidden under the pelvis piece at every combination of the two ranges.
  - The torso's neck reaches up under the jaw to about y 400, so the head can turn ±12° without a gap.

## What gets cut

`files-v4.json` lists every file. In short:

| Part | Pieces |
|---|---|
| Body (`body/base/`) | `torso`, `pelvis`, `upperarm_r/_l`, `forearm_r/_l`, `thigh_r/_l`, `shin_r/_l`, each as `_fill` and `_line`. No bare feet: there are always shoes. |
| Tee | `torso` plus short sleeves on `upperarm_r/_l` |
| Hoodie, track jacket | `torso` (hood down, drawstrings), `upperarm`, `forearm` (cuffs) |
| Jacket | `torso` (`fill`, `fill2` inner tee, `line`), `upperarm`, `forearm` |
| Varsity | `torso` (body in `fill`, ribbing), sleeves in `fill2`, striped cuffs on the forearms in `fill` and `fill2` |
| Sweater | `torso` with the chest band in `fill2`; the band continues round each `upperarm`; `forearm` |
| Tank | `torso` only. Optional `over_line.png`: the armhole edges, drawn above the upper arms so the strap edge still shows where the arm joins. |
| Jeans, joggers | `pelvis` (the waist down to just below the crotch), `thigh_r/_l`, `shin_r/_l` (hems or cuffs) |
| Shorts | `pelvis`, `thigh_r/_l` |
| Skirt | `pelvis` only; the legs below are bare thighs and shins |
| Sneakers, high-tops | `foot_r/_l` (`fill`, `line`) |
| Boots | `foot_r/_l` (`line`, fixed colour) |

File names: `{slot}/{id}/{piece}_{layer}.png`, for example `top/hoodie/forearm_l_fill.png`, `bottom/jeans/shin_r_line.png`, `body/base/torso_fill.png`.

**Requirements carried over from the V3.1 review.** These parts are being redrawn anyway, so these are acceptance criteria, not a separate fix list:

- **Hoodie:**
  - no holes in the hood;
  - no soft airbrushed shading inside it;
  - nothing sticking out past the cuffs.
- **Jacket:**
  - the inner tee reaches below the waistband (about y 790), so no midriff shows;
  - clean ribbing edges;
  - a flat inside collar, not a blurry dark block.
- **Varsity:** clean collar stripes, not stair-stepped; a flat inside collar.
- **Sweater, tank, tee, hoodie:** no dark diagonal brush strokes across the body. They read as dirt once tinted.
- **Joggers:** no whitish fringe on the outer edges.
- **Sneakers:** a clean ankle opening that looks right on bare legs (shorts, skirt), with no notches or step where the leg meets the shoe.
- **Jeans (optional):** a slight break over the shoe instead of a hard straight hem.
- **Everything:**
  - fills in the ramp greys only;
  - crisp edges at full resolution;
  - no repair patches;
  - transparent pixels cleared.

## Hands

Hands are the one part drawn **as they look in their pose**, each on its own **400 × 400 canvas**. It's at the same pixel scale as the body, so a hand here is the size of a V3.1 hand.

- **Right hand only.** The app mirrors it for the left. If a mirrored hand looks wrong in a pose, tell us and we'll add a left version.
- **Record two things per shape in `hands.json`:**
  - the wrist pivot in the sprite;
  - the forearm direction you drew it for (degrees out from straight down, as in `rig.json`; the suggested angle is listed per shape).

  The app turns the sprite by the difference.
- **Each hand has a wrist stub** of about 25 px that tucks under the forearm and cuff.
- **Layers:** `hands/{shape}/fill.png` (skin, tinted) and `line.png`.

| Shape | Used in | Look |
|---|---|---|
| `relaxed` | idle | Fingers loosely curled, palm toward the thigh |
| `fist` | hips, show slab (left), think | A closed fist seen from the thumb side, that reads from any angle |
| `fist_front` | cheer, fist pump | A balled-up fist raised with the knuckles toward the viewer, thumb wrapped across the front |
| `point` | point | Index finger out along the arm, the others curled |
| `open` | wave | Open hand, palm toward the viewer, thumb out |
| `peace` | peace | Index and middle fingers up in a V, palm toward the viewer |
| `thumbs` | thumbs up | Fist with the thumb straight up when the forearm points across the body |
| `grip` | show slab | Holding the slab's lower edge, with the thumb in front and the fingers behind |
| `palm_up` | shrug | Open hand, palm up, fingers slightly spread |
| `ok` | ok | Thumb and index finger in a circle, the other three fingers up, palm toward the viewer |
| `rock` | rock | Index and little finger up; middle and ring fingers folded under the thumb; back of the hand toward the viewer |
| `finger_gun` | finger guns | Index finger out along the arm, thumb up, the others curled |

**Why fingers aren't rigged.** Finger control comes from these drawn gestures, not from finger bones:

- **Curling can't be faked.** In a front view, fingers curl toward the viewer. Turning flat finger pieces can only swing them sideways, so a fist built that way looks like a claw.
- **The outline is what reads.** A hand is about 25 px tall on a trainer card, so the gesture's outline matters more than the finger joints.
- **The wrist turns freely.** One `point` hand points in any direction across the picture, and one fist works at any angle.

Each new gesture later is one more sprite (2 files) in this same format, so the library can keep growing: counting fingers, a salute hand, a clap. Gestures that point *at* the viewer are left out for now, because the forearm would need to be foreshortened too (see Not in V4).

## The slab

The slab is a graded card case the character holds up in `show_slab`. **The app puts the member's own card from their showcase inside it.**

- **Canvas:** its own 400 × 560 sprite, upright, facing the viewer.
- **`props/slab/back.png`:** the case body behind the card.
- **`props/slab/front.png`:** the frame, the label strip at the top, and a light glass glare over the window (semi-transparent).
- **The window:** a card-shaped hole (63 × 88), left empty for the card.
- **In `hands.json`, record:**
  - the window's rectangle;
  - the slab's `grip_point` (where the hand holds it);
  - the `grip` hand's own `grip_point`.

  The app lines the two grip points up.
- **The label:** no logos or real grading-company marks. A plain label strip with a "10" or a star is fine.

## What stays as it is

The head parts (face, eyes, brows, mouth, cheeks, facial hair, hair, glasses, hats) ride on the head bone. The accessories, pins and cape ride on the torso bone. They're kept from V3.2, at the same registration.

Check them against the new arms:

- **Backpack and crossbody straps, scarf, headphones, chain, summit scarf:** these draw over the upper arms (see Stacking) and under the forearms. Nothing on them should reach past the shoulder pivot onto the arm itself.
- **The cape:** hangs behind everything, so raised arms simply come in front of it. Check its edges don't show oddly beside an arm raised overhead (`cheer`).
- **Long hair:** turns with the head, so its tips swing a little when the head tilts (±12°). Its front locks draw over the arms.

## Stacking

The app draws these groups back to front. A pose can move a group to the front (for example the right forearm and hand for `peace`, so the hand comes in front of the hair).

1. `back`: the cape
2. `hair_back`: hair behind the head
3. `acc_back`: the backpack itself
4. The bare body: each leg's shin then thigh, the pelvis, the torso (so no skin cap ever shows past clothes drawn to the same size)
5. Shoes
6. Bottoms: each leg's shin then thigh (hems over the shoes), then the pelvis
7. The top's torso
8. `upperarm_r`, `upperarm_l`: body upper arm, then the sleeve
9. `torso_over`:
   - accessories worn on the front;
   - the cape's clasp;
   - pins;
   - a top's `over_` piece.
10. `lowerarm_r`, `lowerarm_l`, each as:
   - the slab (back, card, front);
   - the hand;
   - body forearm;
   - sleeve forearm (the cuff covers the wrist).
11. `head`: face, cheeks, eyes, brows, mouth, facial hair, front hair, glasses, hat
12. `front`: whatever a pose moves here

## Launch poses

`poses.png` shows each one; `poses.json` has the angles.

| Pose | What it is | Hands |
|---|---|---|
| `idle` | The V3 look, arms relaxed at the sides | relaxed |
| `wave` | Right hand up, waving | open |
| `cheer` | Both fists up overhead, stance a little wider | fist_front |
| `hips` | Hands on hips | fist |
| `point` | Right arm straight out to the side, left hand on hip | point, fist |
| `fist_pump` | Right fist up beside the head | fist_front |
| `peace` | Peace sign beside the chin: the forearm folds straight up in front of the upper arm | peace |
| `thumbs_up` | Thumbs up across the chest | thumbs |
| `show_slab` | Holding up a slab with the member's card in it, left hand on hip | grip, fist |
| `shrug` | Both palms up | palm_up |
| `rock` | Right hand up, rock on | rock |
| `ok` | OK sign beside the chin | ok |
| `finger_guns` | Finger guns, both hands, pointing out and down | finger_gun |
| `lean` | Weight on the right leg: hips tilted, shoulders the other way, right hand on hip | fist, relaxed |
| `think` | Fist under the chin, other arm across the waist | fist, relaxed |

New poses later are only numbers, so they need no new art unless they need a new hand shape.

A pose may reach past the 1024-wide canvas (`point` does). The app draws posed figures on a wider stage, so there's nothing for you to do there.

## Checks before handing over

Your reference renderer can pose the pieces from `rig.json` and `poses.json`. For each piece, turn it about its bone's pivot, then about each parent's pivot in turn, up to `root`.

1. **Files:**
   - every path in `files-v4.json`, nothing extra;
   - full-canvas 1024 × 1536 (hands and the slab: their own canvas);
   - fills only in the ramp greys;
   - transparent pixels cleared;
   - inside the safe area in the rest pose.
2. **The rest pose matches V3.1** everywhere except the arms. The `idle` pose puts the arms back close to the V3.1 arms.
3. **Every launch pose, rendered with each of these:**
   - each top (with jeans and sneakers);
   - each bottom (with the tee);
   - each shoe;
   - long hair and a cap;
   - the backpack, the crossbody bag and the cape.
4. **The joint test.** Each bone at both ends of its range, plus the elbow every 45°, in the hoodie, tee, tank and varsity. At every angle:
   - no gap;
   - no doubled outline;
   - no hard line across a joint;
   - no skin peeking out from a sleeve.
5. **Return `rig.json` and `hands.json`** with the final pivots, wrist points, drawn-for angles, grip points and the slab window.
6. **The round picture** (x 252–772, y 100–620) still reads at 32 and 96 px.

## Order of work

1. **V3.2:** the fixes in Part 1. These go live straight away.
2. **The V4 style test.** We pose it in the app and agree the joints before anything else is cut. It covers:
   - the body pieces;
   - the hoodie, jeans and sneakers;
   - the `relaxed`, `open`, `fist` and `fist_front` hands;
   - posed in `idle`, `wave`, `cheer` and `hips`.
3. **The rest of V4:**
   - the other six tops;
   - joggers, shorts, skirt;
   - high-tops, boots;
   - the remaining hands;
   - the slab.
4. **V5, later:** the three-quarter view, with its own brief.

## Not in V4

These poses need limbs drawn foreshortened, pointing toward the viewer, or the body turned. Rotation can't make that, so leave them for now:

- a salute;
- arms folded across the chest;
- holding something out toward the viewer;
- stepping forward, a body turned to one side;
- sitting, kneeling, running.

Most of them come with V5.

## Looking ahead: V5, the three-quarter view

After V4, we plan a second set: the same character turned three-quarters, with the body angled about 30–40° toward your left. That opens up the more dynamic poses:

- stepping forward;
- the body turned;
- reaching toward the viewer;
- weight on one leg, with depth.

It gets its own brief later, and there's nothing to draw for it now. In outline, V5 will be:

- **The same character, turned:** at the same scale and height, on the same ground line. One direction is drawn and the app mirrors it for the other.
- **The same skeleton:** the same bones, names and angle conventions, with its own pivots. It adds a few pieces drawn foreshortened (an arm reaching toward the viewer, a leg stepping forward) that a pose can swap in.
- **Every part again in the turned view:** each head part, hair style, hat, pair of glasses, accessory and piece of clothing, cut the same way as V4.
- **Shared with V4:** the hand gestures and the slab, since they're independent sprites, plus new gestures as poses need them.

**While doing V4, please keep in mind:**

- **Record the construction:** proportions, head size, line weights and the ramp. V5 has to match V4 exactly in style and scale, so update the master mannequin and note anything you adjust.
- **Keep design details simple and clearly placed:** pockets, seams, stripes, patches and cuffs. The turned versions have to follow them.
- **Keep the naming:** part ids, segment names and the `fill` / `fill2` / `line` layers stay the same. V5 uses the same names in a parallel folder (exact paths come with its brief).
- **Hand gestures stand alone:** draw them so they don't depend on the body facing front. They're separate sprites, so they should work turned too.

## How the app uses it (for developers)

- **Saving a pose:** a member's character keeps its parts and colours, plus a pose id.
- **Drawing it:**
  - The app works out each bone's world rotation from the pose's angles.
  - It turns every piece on that bone about the bone's pivot.
  - It places the hand sprites at the wrists (mirrored for the left), the slab at the grip, and the member's showcase card in the slab's window.
  - It recolours the grey ramp as before.
  - It stacks the groups in the order above.
- **Where it happens:** the studio does this on a canvas as you pick a pose; the server does it for pictures.
- **The round picture:** keeps its crop, so a wave or peace sign shows up in it.
