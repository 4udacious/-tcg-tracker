# V3.1 specification addendum
This addendum supersedes V3 only where specified. Retain the approved flat hand-drawn aesthetic, 1024 × 1536 canvas, master registration, no logos, all 73 part IDs, and the existing tint scheme. The catalogue contains 158 required PNG files. The original V3 specification otherwise applies.

- `back/cape/line.png`: red, gold hem, shoulder-width-plus rear drape to approximately y1300, fixed color, z10.
- `back/cape/front_line.png`: fixed-color clasps/link above garment, z75 (`back_front` between `top` and `acc`).
- `hair/buzz/`: short cropped hair with neutral tintable gray and clear hairline, no stray ear contours; keep existing four files.
- `hair/ponytail/` and `hair/long/`: two optional runtime alternative rear layers each, `back_hat_fill.png` (hairColor) and `back_hat_line.png` (untinted), z20. Select this pair instead of normal back pair for covering hats, not headband. Do not stack the variants.
- Facial hair: fit all three face shapes, avoiding protruding jaw edges. Clothing swaps: no exposed seam gaps. These remain visual acceptance criteria; see QA report for residual deviations.

The new `layers.json` is the proposed file/stack contract. Runtime code must implement the new stage and rear selection; actual app validation is required. No crop or coordinate changes.
