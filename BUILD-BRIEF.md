# TestDayPulse: build brief (becomes BUILD-BRIEF.md in the repo)

## Context
A phone web app for gym classes, volleyball camps and hockey dryland: camera sprint gates, a slow-motion jump test, other fitness tests, groups, boards and PDF report cards. Good enough for camps and progress tracking, not official results. Stage 1 proves the timing accuracy and then stops for your yes.

## Decided
- Name **TestDayPulse**. Logo idea **Gate beam** (two posts, heartbeat line between them). I'll draw numbered versions for you to pick.
- Two recent iPhones. Wi-Fi or cell signal where you test.
- Names and results stay on the coach's phone. Other phones see numbers and times only.
- The app sends report cards when you press Send, from a shotpulse.app address, replies to you.

## Defaults I chose (tell me to change any)
- No sign-in. Backup to a file. Metric units. 2 tries (3 as a setting).
- Problem reports go to support@shotpulse.app.
- Look: CrankPulse layout and shapes, track orange-red accent, lane-line pattern, big stopwatch number, green flash when a run counts.
- The public repo says "the coach", never your name.

## Reuse (read only; nothing in the old apps changes)
| What | From | Change |
|---|---|---|
| Layout, colour variables, top bar, tabs, cards, buttons, pop-ups, toast, banner, text size | CrankPulse `source/index.html` | New colours, light + dark |
| Build script, offline worker, update check, site loader, updater | CrankPulse `build.mjs`, `sw.js`, `workers/` | New names and storage keys |
| Report a problem, backup, Help | CrankPulse `js/help.js`, `js/app.js` | New text |
| Avatars | CrankPulse `js/avatar.js` | Sport clothes, no bikes or helmets |
| Screen tests | CrankPulse `tour`, `a11y`, `buttons`, `sheet`, `swipe` | This app's screens |
| Tap timing (arm, start, stop) | StackPulse `source/index.html` | Used for coach-tap and typed tests |
| QR code, offline queue, multi-phone tests, PDF writer, roster import screens | RosterPulse `qr.js`, `sync.js`, `multi.py`, `pdf.js` | Numbers and times only leave the phone |
| Friends boards, trophies | StackPulse `players.js`, `meta.js` | Local boards, coach can turn off |
| **New** | | Camera gate detector, clock sync, run room, slow-motion reader and frame stepper, jump maths, beep test, report card email |

## Stages (each: build, test, test site, then the next)
1. **Accuracy test page** (below). Stop for your yes.
2. **Sprint gates**: full app shell (version, updates, report, backup, text size, offline Help), 2-minute picture setup, roster import, queue, tries, best result, start by gate / random beep / coach tap, delete and redo.
3. **Jump test** (mark take-off and landing frame by frame, app suggests both), broad jump, shuttle run, beep test, custom tests.
4. **Boards** (test, group, most improved, can be off), avatars, progress, trophies.
5. **PDF report cards** and email.
6. **Splits** with a third phone.

## Stage 1: the two-phone test page
**What you get:** join by code or QR, pick Start or Finish, camera with a line to aim, a list of runs with time ± likely error, delete and redo, plus two checks.
- **Clock sync:** many quick messages, keep the fastest round trips, re-check every few seconds for drift. Direct phone-to-phone link when the Wi-Fi allows it, otherwise through the server. Each phone times its own crossing.
- **Frame timing:** use the camera's own capture time if Safari gives it (the page reports whether it does), and estimate the crossing between frames.
- **Detector:** narrow strip, needs a torso-sized change (ignores a lone arm or foot), corrects for brightness changes, discounts shadows. A person close behind the runner can still fool one camera; the run can be deleted in one tap.
- **Decimals:** two only when the error is 0.03 s or less, otherwise one.
- **Side-by-side check:** both phones next to each other watch the same hand swipes. The true difference is zero, so this measures the real error, including camera delay. No stopwatch needed.
- **Slow-motion check:** choose the same clip three ways (Photos, Photos with original kept, Files after "Export Unmodified Original"). The page reads the file and shows real frames per second and frame count. Full rate fails: I tell you and use the route that works (likely Files), or 60 fps normal video as the fallback.
- **Jump maths:** 9.81 × t² ÷ 8, tested: 0.50 s ≈ 30.7 cm, 0.60 s ≈ 44.1 cm.
- You get short picture steps, about 10 minutes to run.

**My expectation, not yet measured:** about ±0.02 to ±0.04 s at 60 frames a second in good light; worse in a dim gym or through the server. **Proposed pass:** 95% of side-by-side swipes within 0.05 s. I report the real numbers either way.

For jumps, one frame of error on each mark is about ±0.5 cm at 240 fps and about ±2 cm at 60 fps (for a 30 cm jump).

## Testing before you see anything
- Fake camera video with a runner crossing at an exact known time: 30 and 60 fps, bright and dim, plus arms, shadows, a walker behind and light changes.
- Two separate browsers: wrong clocks, slow and dropped link, reload mid-run. Check no video ever leaves the phone.
- Layout, every button, notch, 375 / 393 / 430 px both ways and 1280 px, both themes, largest text; screenshots looked at by me.
- Later stages add the 30-athlete run from start to finish.
- Not possible here: a real iPhone camera, a real gym, real slow-motion files. Your test covers those.

## What I'd create for Stage 1 (needs your yes)
| Thing | Name |
|---|---|
| Test site (Cloudflare Worker, with a live-link "room") | `testdaypulsetest` at testdaypulsetest.shotpulse.app |
| Database | `testdaypulsetest` |
| Auto-updater Worker (5-minute check) | `testdaypulse-updater` at testdaypulse-updater.shotpulse.app |
| GitHub | your existing `testday-builds`; I push to `main` as well as the work branch, so the updater can install |

- No new cost on your current Cloudflare plan. No domain bought.
- Neither address contains your name.
- You add one webhook on GitHub; I'll give you the taps and link.
- **Later, asked again first:** live site `testdaypulse` at testdaypulse.shotpulse.app with its database, and a send-only email key (stage 5).

## Files (in testday-builds)
`BUILD-BRIEF.md`, `STATUS.md`, `README.md`, `source/` (`index.html`, `js/`, `build.mjs`, `sw.js`, `version.json`, `workers/loader.js`, `workers/updater.js`, `tests/`), `test/app.json` + `test/build.txt`.

## Done for Stage 1 when
All tests pass, the test site shows the new build, you've run the side-by-side and slow-motion checks, I've reported the real accuracy and whether it's enough to carry on, and STATUS.md and README.md are written.
