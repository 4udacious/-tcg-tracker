# Avatar parts

Members build their avatar from drawn parts: a face, eyes, hair, clothes, a hat and so on. Each part is a
transparent 1024 × 1536 PNG drawn over the same mannequin, so the parts stack without moving. The app stacks them in
order and recolours the grey ones in the member's colours.

The parts in the app are the artist's **V3.1** delivery: 73 parts, 158 files.

## Where things are

| | |
|---|---|
| `public/avatar/parts/{slot}/{id}/{layer}.png` | The parts the app draws from. |
| `lib/avatar/layers.json` | The manifest: every file, what colours it, and the stacking order. The app reads it. |
| `lib/avatar/parts.ts` | The catalogue: slots, part ids and names, palettes, which parts are earned or bought. |
| `lib/avatar/compose.ts` | Which layers a character uses, recolouring, backgrounds. Shared by the server and the studio. |
| `art/avatar/SPEC-v3.md` | The drawing spec: canvas, pose, proportions, style, colour, stack, file names, every part. |
| `art/avatar/SPEC-v3.1.md` | V3.1's changes to it: the cape's clasp layer, and the long hair and ponytail under a hat. |
| `art/avatar/registration.json` | Where the mannequin sits: landmarks, eye centres, the round-picture crop. |
| `art/avatar/template.svg`, `template.png` | The guide sheet to draw over. |
| `art/avatar/reference/` | The approved style and mannequin. |
| `art/avatar/QA-REPORT-v3.1.md` | The artist's checks, and what they left open. |
| `art/avatar/v4/` | The brief sent to the artist for V3.2 (fixes) and V4 (body and clothes cut at the joints, so members can pose), with V5 (a three-quarter view) planned: `BRIEF-v4.md`, the proposed skeleton (`rig.json`), launch poses (`poses.json`), hand gestures and the slab (`hands.json`), and the full V4 file list (`files-v4.json`). |

## Adding or redrawing a part

1. **Draw it.** Follow the spec, on the template, and export full-canvas PNGs to `public/avatar/parts/`.
2. **List the files.** Add the part's files to `lib/avatar/layers.json` and its id to `PARTS` in `lib/avatar/parts.ts`.
   If it's earned or bought, also add it to `avatar_items` in a migration.
3. **Clear the caches.** Bump `ART_VERSION` in `lib/avatar/compose.ts`, so browsers and the server drop pictures
   made from the old files.

## How the app draws one

- **The character:** a config on the member's profile (`profiles.avatar`): a part id per slot, and a palette index
  per colour.
- **The layers:** `layersFor()` turns the config into a list of layers, in the manifest's order, with two choices:
  - under a covering hat (every hat but the headband), the hair's `front_hat_*` layers and, where they exist, its
    `back_hat_*` ones;
  - the cape hangs behind, and its clasp (`front_line`) goes over the top.
- **Colour:** each `fill` layer is drawn in the grey ramp (`#606060` shadow, `#A0A0A0` base, `#E0E0E0` highlight).
  Those greys are mapped onto a shadow, base and highlight made from the chosen colour. `line` layers stay as drawn.
- **Pictures:** `/api/avatar/<member>.webp` stacks them with sharp on the server. The studio
  (`/profile/avatar`) stacks them on a canvas as you pick.
