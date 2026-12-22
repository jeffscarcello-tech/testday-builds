# Tests

Build first (`node source/build.mjs`), then run each file with `node`.
Needs: playwright, and miniflare 4 (set MINIFLARE to its folder if it is not installed here).
All data is made up.

| File | What it checks |
|---|---|
| unit.test.mjs | Clock sync, gate detector on drawn frames (30/60 fps, bright/dim), error and decimals, jump maths, slow-mo file reader |
| browser/flows.mjs | Two phones: fake runner at a known time, wrong clocks, slow and dropped link, reloads, delete and redo, side-by-side check, nothing but numbers sent |
| browser/tour.mjs | Every screen and pop-up at phone and computer sizes, light and dark, notch and home bar |
| browser/a11y.mjs | Tap size, contrast, button names |
| browser/buttons.test.mjs | Every button does its job |
| browser/sheet.test.mjs | Pop-ups slide up, scroll inside, X always shows and does nothing else |
| browser/screens.mjs, layout.mjs, kit.mjs | Shared helpers |
| scene.mjs, harness.mjs | Fake camera scene; the real Workers run on this machine |

Not covered: a real iPhone camera, a real gym, real slow-motion files, two phones on real Wi-Fi.
