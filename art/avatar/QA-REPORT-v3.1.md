# V3.1 revision — integration candidate

## Scope
This patch responds to the supplied V3.1 visual review. The 73 part IDs, 1024 × 1536 registration, tint keys, and avatar crop are retained. The manifest now lists 158 PNG files (153 original paths plus 5 new paths). The following filenames and render stage are proposed integration contracts; the app's updated source/file list was not provided. The new manifest uses the existing schema version and adds one stage.

## Art changes
- Champion’s cape: widened and raised its rear shoulder area using the existing raster art; isolated the two gold clasps and connecting band as a fixed-color front layer. The cape is visible outside the upper body on the hoodie and varsity jacket. Some overlap between the rear collar and bulky tops is possible.
- Buzz: rebuilt the scalp outline and clearly defined hairline, removed stray ear marks, added subtle short ink strokes, and normalized the tintable fill to #A0A0A0. The crown is slightly compressed for covering hats. The short hairline is a reconstructed raster drawing, not a newly generated concept illustration.
- Ponytail: separated and lowered the original tail behind the head for covering hats; removed the excess high tail from the hat-front variant. Normal high ponytail remains unchanged.
- Long hair: added a hat-specific rear variation with narrower upper hair and slightly wider lower lengths. Normal back unchanged.
- Beard: tapered the shared beard inward near the lower jaw and moved it 2 px upward; a compromise fit across face shapes, not separate face-specific assets.
- Clothing: re-rendered all 84 top/bottom/shoe combinations. Minor sleeve, collar, waist and ankle seams remain and are not claimed fixed in V3.1. A later garment-specific paintover or exact app screenshots would be useful.

## Technical QA
158/158 files match both manifest path lists; all are nonempty full-canvas RGBA PNGs with sRGB profiles, safe bounds and grayscale fill values in the supported ramp. Zero errors in these automated checks. Rendered 8 targeted revision examples, 27 revised hair/headwear combinations (3 × 9), and 84 clothing combinations (7 × 4 × 3). Visual inspection is not exhaustive. No live app integration was performed. The previous V3 QA reports are historical, not validation of this revision.

## Renderer migration (required)
The app must support the new files in its catalogue and select them at runtime; copying PNGs alone will not fix the reported issues. The revised manifest has `back_front` at z=75, between `top` and `acc`. When cape is selected, render `back/cape/line.png` behind body (z=10), and `back/cape/front_line.png` above top (z=75), before ordinary accessories and pins. Do not draw the front layer in the rear pass. For ponytail and long hair, when a covering hat is present (all hats except headband), use `back_hat_fill.png`, then `back_hat_line.png` at z=20 instead of `back_fill.png`, `back_line.png`. With no covering hat use the normal rear pair. For hair without optional rear variants fall back to its normal rear pair. Never draw both rear pairs simultaneously. Existing front hat selection remains in effect. Keep tint application exactly the same as the corresponding regular hair fill.

The manifest order and z metadata are updated; an actual app may use hard-coded slots in `lib/avatar/parts.ts` or other renderer code, which must be updated separately. Confirm names with the app developer before deployment. Do not treat the optional crop from V3 as applied; existing x252 y100 size520 is retained.

## New PNG paths
- `back/cape/front_line.png`
- `hair/long/back_hat_fill.png`
- `hair/long/back_hat_line.png`
- `hair/ponytail/back_hat_fill.png`
- `hair/ponytail/back_hat_line.png`

## Modified existing PNG paths
- `back/cape/line.png`
- `facial/beard/fill.png`
- `facial/beard/line.png`
- `hair/buzz/front_fill.png`
- `hair/buzz/front_hat_fill.png`
- `hair/buzz/front_hat_line.png`
- `hair/buzz/front_line.png`
- `hair/ponytail/front_hat_fill.png`
- `hair/ponytail/front_hat_line.png`
