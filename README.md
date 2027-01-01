# TestDayPulse

A phone web app for gym classes, volleyball camps and hockey dryland: camera sprint gates, a jump test and fitness tests.
For camps and tracking progress, not official results. The plan and its stages are in BUILD-BRIEF.md.

## Recent changes
- Dec 31 2026, `tdp-20261231a` (0.2): **what's new**. Up to three plain lines above Update now, and once after updating.
- tdp-20261222a (0.1): stage 1, the two-phone accuracy test page. First site Worker (t1) and updater (u1).

## Where it runs
- Test site: testdaypulsetest.shotpulse.app (Worker `testdaypulsetest`, database `testdaypulsetest`, rooms in the `Room` Durable Object)
- Updater: testdaypulse-updater.shotpulse.app (Worker `testdaypulse-updater`, checks every 5 minutes, instant with a GitHub webhook on `/hook`)
- No live site yet. No added cost on the current Cloudflare plan.

## How it works (stage 1)
- Two phones join a room by code or QR, one as Start and one as Finish.
- `sync.js` matches the clocks from the fastest round trips; `detect.js` finds the body crossing a narrow strip;
  `timing.js` pairs the crossings and gives each time a likely error. Two decimals only when the error is 0.03 s or less.
- Phones talk directly when the Wi-Fi allows it, otherwise through the room. Only times and ids are sent. Video never leaves the phone.
- `mov.js` reads a video file's frame count on the phone (slow-motion check).
- No sign-in and no /admin page. The updater is the only install path.

## Build and test
- **What's new** (Dec 31 2026): every new version needs an entry at the top of `source/news.json`: none to three short, plain lines on what users can now do or what is fixed. Behind-the-scenes changes: leave the list empty (`"t": []`). The build stops when the entry is missing. The lines show above Update now, and once after updating (`source/whatsnew.js`); new people see nothing. No server part: the build adds the lines to the end of `sw.js`, and an older page reads them there. Test: `node source/tests/browser/whatsnew.test.mjs`; the other tests switch the list off. Nobody reads a list twice (Dec 31, Jeff's report): what was shown above Update now does not come again after the update (`<key>_told`), and an older build named by a server copy that lags is not offered as new (`WhatsNew.now`).
`node source/build.mjs` makes `dist/`. Copy `dist/app.json` and `dist/build.txt` to `test/`, change `source/version.json` for each release, push to `main`.
Tests are described in `source/tests/README.md`.
Worker code (`source/workers/`) is deployed through the Cloudflare connector, not through GitHub.
