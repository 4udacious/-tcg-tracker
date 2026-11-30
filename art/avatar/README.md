# Avatar parts: the drawing template

Members build their avatar from parts: a face, eyes, hair, clothes, a hat and so on. Each part is drawn once, as a
transparent PNG on the same canvas over the same mannequin. The app stacks the parts in order and colours them, so
one drawing of a hoodie serves every colour of hoodie.

This folder holds what an artist needs:

| File | What it is |
|---|---|
| `template.svg`, `template.png` | The guide sheet: the canvas, the mannequin in the pose, the proportion lines, the eye positions, the round-picture crop, the light direction, the line colour and the grey ramp. Draw on a layer above it. |
| `layers.json` | Every file to deliver: its slot, part id, layers, what colours it, and where it stacks. The app reads the same list. |
| `README.md` | This spec. |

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

The mannequin on the template is that pose. Draw over it; don't move it.

## Proportions

The character is 6.5 heads tall, a teen-to-young-adult build, slim and athletic. One head is 188 px.

| y | Guide |
|---|---|
| 80 | Tallest hat or hair |
| 230 | Top of the skull |
| 330 | Eye line. The eyes are centred at x 482 and x 542, 60 px apart |
| 418 | Chin |
| 470 | Shoulders |
| 560 | Armpits |
| 700 | Waist |
| 800 | Crotch, and wrists |
| 880 | Fingertips |
| 1110 | Knees |
| 1395 | Ankles |
| 1450 | Ground (the soles) |

The centre line is x 512. Face, eyes, brows and mouth are symmetrical about it unless a part says otherwise (the wink,
the smirk, a side part).

## The round picture

Most places show a circle cropped from the square at **x 292–732, y 140–580**: the head, the neck and the top of the
shoulders. It is shown as small as 32 px across, so the face has to read at that size.

- Keep the eyes clear and dark enough to read when small.
- Don't put a part's only interesting detail below y 580. A pin, for example, sits at the top of the chest (around
  x 560, y 600) so its top edge shows.

## The style

The owner's direction: **as close as possible to Takao Unno's character designs.** That is clean, flat-shaded,
late-90s and 2000s handheld-RPG character art: sporty, readable, a little realistic in proportion, not chibi and not
glossy modern anime. Concretely:

- **Lines:**
  - One colour, `#2A2230` (a dark plum), never pure black.
  - About 6 px for outer edges and 3 px for inner details: creases, seams, the nose, fingers. That keeps them
    visible in a 32 px circle.
  - Even width. A slight taper at the ends is fine; brush texture isn't.
- **Shading:**
  - Flat colour plus **one** hard-edged cel shadow.
  - The light comes from the upper left, so shadows fall to the lower right: under the chin, under the hair on
    the forehead, down the right side of each limb, inside folds.
  - Highlights are small and sharp, and only where they help: a band on the hair, a glint on a lens, a cap's peak.
  - No gradients, no airbrush, no texture.
- **Face:**
  - Eyes medium-small, not huge.
  - A dark, slightly thick upper lash line; a large dark iris with one or two white shines; little or no lower lash.
  - The nose is a small line or a small shadow.
  - The mouth is small and simple.
  - Ears are visible unless hair covers them.
- **Hair:**
  - Defined, slightly angular clumps with pointed tips.
  - Volume over the skull: hair sits above the head line, not painted onto it.
- **Clothes:**
  - Sporty, everyday, with clear construction: zips, seams, cuffs, ribbing, pockets, drawstrings.
  - Folds are few and drawn with a line plus the cel shadow.
- **Hands:** four fingers and a thumb, relaxed, drawn simply.
- **Not allowed:**
  - Brands, logos, text other than what a part asks for (the crown's "10"), Poké Balls or any franchise mark.
  - Any existing character's face, hair, outfit or colours.

  Every part is an original design in this style.

## How colour works

Most parts come in whatever colour the member picks. Those parts are drawn in **greys**, and the app swaps the greys
for the chosen colour.

| Grey | Becomes |
|---|---|
| `#E0E0E0`, highlight | a lighter tint of the colour |
| `#A0A0A0`, base | the colour itself |
| `#606060`, shadow | a darker shade of the colour |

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
pressed hair, with the brim or lower edge at about y 280, just above the brows.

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
| top | jacket (open, over a tee), varsity (body; sleeves and ribbing in fill2; a round chest patch), sweater (one chest band in fill2) | fill, fill2, line |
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
   `sneakers`, hat `cap`. Once the look is agreed, the rest follows it.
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
- Fills contain only the three greys (and their anti-aliased edges), nothing else.
- Every file is 1024 × 1536, and every name matches `layers.json`.
- Look at the bust crop at 32 px and 96 px across: the face should still read.

## Using an image generator

Generators don't produce layered, aligned parts, so their output is a starting point to trace over, not a file to
deliver.

- Use `template.png` as the pose or control image (pose, line-art or depth guidance), so the figure lands on the
  mannequin.
- **Describe the style; don't name an artist.** For example: clean even dark-plum outlines, flat colours, single
  hard cel shadow, light from the upper left, medium-small eyes with a dark upper lash line, angular hair clumps,
  sporty clothes, front view, standing, plain white background.
- Then redraw it as the layers above:
  - the line art on its own layer;
  - the fills in the grey ramp;
  - everything aligned to the template.

## How the app uses them (for developers)

A member's avatar is a small config saved on their profile: a part id per slot and a palette index per colour
(`lib/avatar/parts.ts`). The server builds the picture:

- **Stacking:** it takes each part's layers from `layers.json` in z order.
- **Colour:** each `fill` is swapped through its colour (the greys mapped to the highlight, base and shadow made
  from the palette colour, keeping alpha). `line` layers stay as drawn.
- **The picture:** it composites the result over the code-drawn background, crops the bust for round pictures, and
  caches it by config.

Until someone builds an avatar, their trainer sprite or Discord photo shows instead.
