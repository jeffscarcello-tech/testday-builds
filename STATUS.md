# TestDayPulse status
Last updated: 2026-12-22

## Stage
Stage 1 (accuracy test) is built. **Stopped until the coach's phone results and a yes for stage 2.**

## Installed
| Where | Worker | App build | Check |
|---|---|---|---|
| Test: testdaypulsetest.shotpulse.app | loader t1 | tdp-20261222a (0.1), seen installed | /api/health |
| Updater | u1, cron every 5 minutes | - | testdaypulse-updater.shotpulse.app |
| Live | none yet | - | - |

Next build: tdp-20261222b. Next label: 0.2.

## Done
Two-phone test page. Passed on this build with made-up data and a drawn runner: 336 logic checks, 40 two-phone,
572 screen, 30 tap and contrast, 22 button, 14 pop-up.
On the real test site: two computer browsers joined by code, matched clocks (within 3 ms) and linked directly. Updater /hook install worked.
Not tested: a real iPhone camera, a real gym, real slow-motion files, two phones on real Wi-Fi.
Real accuracy is not known yet.

## Waiting on the coach
1. Side-by-side check on two phones (20 passes), then paste "Copy result" in the chat. Proposed pass: 95% within 0.05 s.
2. Slow-motion check, all three ways.
3. Add the GitHub webhook (optional, makes installs instant).
4. Say yes or no to stage 2.

## Noted
- The shotpulse.app zone adds Cloudflare visitor counting (static.cloudflareinsights.com) to the page. It carries no names, times or video.

## Later
- Stage 2 brings the full app shell (text size, backup, searchable Help) and roster, queue, tries.
- Logo: draw numbered Gate beam versions.
- Ask before adding the site to the weekly app health check, and before a daily problem-report task.
- Other apps (CrankPulse, StackPulse, RosterPulse): only read. Nothing of them changed.
