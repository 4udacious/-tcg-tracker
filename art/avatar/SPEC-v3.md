# Avatar parts: the drawing template — approved raster mannequin revision v3

Members build their avatar from parts: a face, eyes, hair, clothes, a hat and so on. Each part is drawn once, as a
transparent PNG on the same canvas over the same mannequin. The app stacks the parts in order and colours them, so
one drawing of a hoodie serves every colour of hoodie.

This folder holds what an artist needs:

| File | What it is |
|---|---|
| `template.svg`, `template.png` | The guide sheet: the canvas, the mannequin in the pose, the proportion lines, the eye positions, the round-picture crop, the line colour and the compatible grey ramp. Draw on a layer above it. |
| `layers.json` | Every file to deliver: its slot, part id, layers, what colours it, and where it stacks. The app reads the same list. |
| `README.md` | This spec. |
| `reference/approved-style.png` | Approved dressed visual direction. |
| `reference/master-mannequin.png` | Authoritative registered raster mannequin; guide only, not an export-ready asset. |
| `reference/approved-mannequin-original.png` | Original approved mannequin image before registration. |
| `registration.json` | Master transform, approximate landmarks, eye centres and proposed bust crop. |

## The canvas

- **1024 × 1536 px**, PNG-32 (RGBA), sRGB.
- **Export the whole canvas**, never trimmed or cropped. A hat sits on the head because both files are the same size
  and drawn in the same place. The red registration marks in the corners are there to check that.
- **Transparent background.** Hide the template before exporting.
- **Stay inside the safe area** (40 px from each edge). Nothing reaches above y 80 (the tallest hat or hair) or below
  y 1450 (the ground).

## The pose

One pose for every part:

- Facing you, standing straight, weight on both feet.
- Arms relaxed and a little away from the body, palms facing in.
- Feet shoulder-width apart and turned slightly out.
- Head straight, looking at you.

The registered raster mannequin on the template is that pose. Draw over it; do not move it. Fitted tank, shorts and sneakers are guides only and must not be baked into the body layer.

## Proportions

The approved raster mannequin replaces the old 6.5-head vector mannequin. Its registered height is approximately 1265 px from skull to soles, about 5.2 heads tall. Retain its silhouette, pose, anatomy and natural asymmetry. All parts must fit the same registered raster, not an independently regenerated body.

| y | Guide (approximate) |
|---|---|
| 80 | maximum hair / hat |
| 186 | skull top |
| 331 | eye centres |
| 430 | chin |
| 466 | shoulders |
| 560 | armpits |
| 761 | waist / shirt hem |
| 827 | wrists |
| 866 | crotch |
| 921 | fingertips |
| 1076 | knees |
| 1283 | ankles |
| 1450 | ground / soles |

Centre line x 512. Default eye centres: (466, 331) and (555, 331). These are approximate guides; the master raster is authoritative. Alternative facial features must match its registration.

## The round picture

Proposed new crop: **x 252–772, y 100–620**, a 520 px square. This leaves room for the larger head and hats. Test at 32 and 96 px, including tall hair and hats. The application must adopt the new crop if it is hard-coded elsewhere.

## The style

The approved direction is flat, hand-drawn late-2000s handheld-RPG anime concept art. Use
`reference/approved-style.png` as the visual anchor for the drawing language, not as a pose or coordinate template.
The earlier hard cel-shaded/vector-like asset drafts are not the target. The final art should feel drawn by hand,
with natural silhouettes and expressive features, not assembled from geometric primitives.

- **Lines:** use `#2A2230` (dark plum) for the structural outlines, never pure black. Aim for approximately
  6 px outer contours and 3 px interior details; allow subtle natural taper and weight variation. Keep contours
  clean and smooth, not mechanically uniform, wobbly, sketchy, or textured. Avoid doubled outlines where parts meet.
- **Colour and shading:** predominantly solid, flat matte colour. No required cel-shadow pass. Use the base grey
  for almost all tintable surfaces; omit shadows and highlights by default. A small, quiet contact shadow or
  highlight is optional only where it clarifies overlap or construction (e.g. under a collar or cap brim).
  Use the existing grey ramp for those accents, never broad angular shadow blocks. No gradients baked into art,
  airbrush, glow, gloss, paper texture, noise or background effects. Eye whites and small eye shines are allowed.
- **Face:** natural anime face with a softly tapered jaw, small nose mark, simple expressive mouth, and readable
  vertically oval eyes with a dark upper lash and iris. Avoid tiny geometric eyes, excessively large chibi eyes,
  or photorealistic features. Keep centres at the specified coordinates. Ears remain visible unless hair covers them.
- **Hair:** organic, slightly angular overlapping locks with tapered tips, readable silhouettes and volume above
  the skull. Avoid rigid repeated spikes or individual strand noise. Use sparse interior lines and mostly flat fill.
- **Clothes:** sporty everyday garments with natural drape, clear seams, cuffs, pockets and fasteners. Use a few
  purposeful hand-drawn fold lines rather than shadow polygons or excessive stitching. Shoes have clear soles
  and construction, with simplified rounded forms and no branded details.
- **Hands:** four fingers and a thumb, simplified natural contours, relaxed in the template pose.
- **Original, unbranded artwork:** no logos, brand marks, franchise symbols, Poké Balls, lettering or branded
  silhouettes. Existing catalogue reward text (the crown's small generic "10") is allowed as a non-logo numeral;
  patches and pins must use plain shapes or original abstract motifs. Do not copy an existing character's face,
  hairstyle, outfit or exact palette. Reference artwork is for style only.

The registered raster mannequin is authoritative for pose and proportions. Use its hand-drawn contours as the starting point; do not replace them with geometric approximations. The approved raster is a visual guide, not a production layer: its baked clothes, shoes, facial features, texture and shading must be separated or reconstructed as independent layers.

## How colour works

Most parts come in whatever colour the member picks. Those parts are drawn in **greys**, and the app swaps the greys
for the chosen colour.

| Grey | Becomes |
|---|---|
| `#E0E0E0`, highlight | a lighter tint of the colour |
| `#A0A0A0`, base | the colour itself |
| `#606060`, shadow | a darker shade of the colour |

The ramp remains supported by the existing renderer; `#A0A0A0` is the default flat fill. The other two
values are optional accents, not required tones. A completely base-grey fill is valid.

So a tintable part is delivered as separate layers:

- **`fill`:** the part's tintable colour, drawn only in the three greys (anti-aliased edges between them are fine).
- **`fill2`:** a second tintable colour, for two-tone tops: the jacket's tee, the varsity sleeves, the sweater's band.
  Same greys.
- **`line`:** the line art, **plus anything that never changes colour**, in its real colours. For example: white
  soles and laces, eye whites and shines, the track jacket's white stripes, a gold zip.

Parts that are always the same colour (the crown, the summit scarf, the cape, the pins, the boots, the gold chain,
the mouths, the glasses) are drawn in full colour as a single `line` layer.

What colours each `fill`:

| Colour | Colours these |
|---|---|
| Skin | body, face |
| Hair colour | hair, brows, facial hair |
| Eye colour | the irises (the eyes' `fill`) |
| Top colour, second top colour | the top's `fill`, `fill2` |
| Bottom colour | the bottom |
| Shoe colour | the shoes |
| Hat colour | the hat |
| Accessory colour | the backpack, scarf, bag or headphones |

The two shop hair colours (holo and gold) are gradients the app paints into the hair's `fill`; nothing extra to draw.

## The stack

From the back to the front:

1. `back`: the cape
2. `hair_back`: hair that falls behind the head and shoulders (the hair's `back_*` layers)
3. `acc_back`: the backpack itself (the acc's `back_*` layers)
4. `body`: neck, arms, hands, legs, bare feet
5. `shoes`
6. `bottom`: trousers go over the tops of the shoes
7. `top`
8. `acc`: scarf, straps, bag, headphones, chain
9. `pin`
10. `face`: face shape, jaw, ears, nose
11. `cheeks`
12. `eyes`
13. `brows`
14. `mouth`
15. `facial`: stubble, mustache, beard
16. `hair`: the front hair (`front_*`, or `front_hat_*` under a hat)
17. `glasses`
18. `hat`

Within a part, `fill` and `fill2` go under its `line`.

### Hair under a hat

Every hair style (except bald) comes twice:

- **`front_*`:** the style as normal.
- **`front_hat_*`:** the same style as it looks under a hat. It's pressed flat on top, and anything on top of the head
  (buns, the top of an afro) is tucked away. What shows below the brim (bangs, sides, length) matches `front_*`.

Every hat uses `front_hat_*` except the headband, which sits over the normal hair. Hats are drawn to sit on the
pressed hair, with the brim or lower edge at about y 265–275, just above the brows (fit to the master).

## File names

```
public/avatar/parts/{slot}/{id}/{layer}.png
```

For example `public/avatar/parts/top/jacket/fill2.png` or `public/avatar/parts/hair/long/back_line.png`. The ids
match the app's catalogue (`lib/avatar/parts.ts`). `layers.json` lists all 153 files.

## The parts

73 parts. ★ is earned in the game; $ is bought with tokens. The rest are free.

| Slot | Parts | Layers |
|---|---|---|
| body | base | fill, line |
| face | round, oval, square | fill, line |
| eyes | round, sparkle, sleepy, sharp, wink | fill, line |
| eyes | happy (both closed) | line |
| brows | soft, thick, angled (determined), raised | fill |
| mouth | smile, grin, laugh, smirk, flat, tongue (cheeky), o (surprised) | line |
| cheeks | blush, freckles | line (soft, semi-transparent) |
| hair | short, spiky, sidepart, buzz, curly | front and front_hat (fill, line each) |
| hair | bob, long, ponytail, buns, afro | the same, plus back_fill, back_line |
| facial | stubble | fill (semi-transparent) |
| facial | mustache, beard | fill, line |
| hat | cap, capback, beanie, bucket, headband | fill, line |
| hat | party $ (fixed stripes and pom-pom), tophat $ (black, tinted band) | fill, line |
| hat | crown ★ (gold, a small "10" on the front) | line |
| glasses | round, square (clear lenses: faint, semi-transparent white), shades, stars $, hearts $ | line |
| top | tee, hoodie (hood down, drawstrings, front pocket), tank, track $ (fixed white stripes) | fill, line |
| top | jacket (open, over a tee), varsity (body; sleeves and ribbing in fill2; a plain, unbranded round chest patch), sweater (one chest band in fill2) | fill, fill2, line |
| bottom | jeans, joggers, shorts, skirt | fill, line |
| shoes | sneakers, hightops (fixed white soles and laces) | fill, line |
| shoes | boots $ (brown leather) | line |
| acc | backpack (the pack behind; the straps in front) | back_fill, back_line, fill, line |
| acc | scarf, crossbody, headphones $ (around the neck) | fill, line |
| acc | chain $, summit ★ (a red scarf) | line |
| pin | gym ★, elite ★, defender ★ | line |
| back | cape ★ (red, gold hem, from the shoulders to about y 1300) | line |

`layers.json` has each part's notes too.

## Order of work

1. **The style test:** the default character, first and alone. That's body, face `round`, eyes `round`, brows
   `soft`, mouth `smile`, cheeks `blush`, hair `short` (both versions), top `hoodie`, bottom `jeans`, shoes
   `sneakers`, hat `cap`. The new master mannequin is approved. First create a dressed concept on its exact pose, then extract and reconstruct the independent layers. The aligned modular default must still pass a visual comparison
   before bulk production. Export and composite the actual layers (not a separately generated illustration).
   Check the full figure and 32/96 px busts against the approved reference for facial character, contour quality,
   clothing drape and flatness. Reject a mechanically geometric or heavily shaded result.
2. The other free parts.
3. The earned and shop parts.

## Before handing over

- Open the template and stack a few full characters from your files, in the order above, with the template hidden.
  Try:
  - long hair and a cap;
  - an afro and a beanie;
  - the jacket, backpack and glasses together;
  - the cape and the varsity jacket.

  Check nothing floats, gaps or pokes through.
- Fills contain only the three permitted greys (and their anti-aliased edges), nothing else; base-only is valid
  and preferred. Inspect for unwanted shadow blocks, logos, lettering, glow, texture and nontransparent background.
- Compare the assembled assets with the approved style reference. Verify that the actual exported layers,
  not just a concept render, match its drawing language. Swap face shapes, eyes, hair, tops and shoes independently
  to check for gaps, exposed underlayers, doubled outlines, and incompatible seams.
- Every file is 1024 × 1536, and every name matches `layers.json`.
- Look at the bust crop at 32 px and 96 px across: the face should still read.

## Using an image generator

Generators do not reliably produce layered, aligned parts. Preserve the approved hand-drawn raster contours wherever practical using masks, segmentation and local cleanup; redraw only where separation or missing anatomy requires it. Do not use mechanically simplified vector replacements. The source render is not a production layer.

- Use `template.png` as the pose or control image (pose, line-art or depth guidance), so the figure lands on the
  mannequin.
- **Describe the style; don't name an artist.** For example: clean hand-drawn dark-plum contours with slight taper, matte solid colours, minimal or no shading,
  vertically oval anime eyes with a dark upper lash line, organic tapered hair locks, sporty unbranded clothes,
  front view, standing in the exact mannequin pose, isolated on transparent background. No logos, gradients,
  glow, texture or hard cel-shadow blocks. Use the approved reference for style only.
- Then isolate and clean the artwork into the layers above:
  - the line art on its own layer;
  - the fills primarily in base grey, with optional sparse ramp accents;
  - everything aligned to the template.

## How the app uses them (for developers)

A member's avatar is a small config saved on their profile: a part id per slot and a palette index per colour
(`lib/avatar/parts.ts`). The server builds the picture:

- **Stacking:** it takes each part's layers from `layers.json` in z order.
- **Colour:** each `fill` is swapped through its colour (the greys mapped to the highlight, base and shadow made
  from the palette colour, keeping alpha; a base-only fill works unchanged). `line` layers stay as drawn.
- **The picture:** it composites the result over the code-drawn background, crops the bust for round pictures, and
  caches it by config.

Until someone builds an avatar, their trainer sprite or Discord photo shows instead.
