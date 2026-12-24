# Everform
(First called Plumbline. The repository, web address and saved-data keys keep that name.)

A guided movement check that runs in the browser on a laptop or phone. MediaPipe tracks the body on the device; no video is uploaded.

- `npm run dev` then open http://localhost:5199
- `npm run dev:phone` then open the https "Network" address on a phone on the same Wi-Fi and accept the self-signed certificate warning
- `npm test` checks the measurements against simulated bodies with known angles
- Add `?sim=stiff` or `?sim=healthy` to the address to try the app without a camera

| Where | What |
|---|---|
| `src/analysis/checks.ts` | The movements, and how each is measured |
| `src/analysis/findings.ts` | Cut-offs (`LIMITS`) and what they might mean. **Needs physiotherapist review** |
| `src/analysis/exercises.ts` | Exercise content. **Needs physiotherapist review** |
| `src/analysis/runner.ts` | Positioning, countdown, and rejecting bad tracking |
| `src/pose/` | Tracker, smoothing, drawing. Swap the tracker by writing another `PoseSource` |

## How the app is organised
`src/ui/App.tsx` maps addresses (`#/today`, `#/check`, `#/train`, `#/exercises`, `#/progress`, `#/exercise/ID`) to pages, so back and refresh work. `Shell.tsx` is the four-tab frame, and `Landing.tsx` is the front page (`#/about`), shown first to new visitors.
The safety questions come right before the first movement after each page load. Exercises already in the daily plan skip them.

## Known limits
Not clinically validated. Cut-offs are provisional. Tested against drawn figures, not yet against real people measured by a physiotherapist.
Shoulder rotation is the least proven check: the tracker could not place the test figure's arm when it pointed at the camera. Neck side bend read about 30% low, and arms-out about 15 degrees low.
Inward knee drift is under-read, by about half on one leg. Lunge depth was close on three of four trials and 20 degrees off on the fourth.
The tracker reads a back as a front, so the behind-the-back check cannot confirm the person turned around.
Side-on, walking cannot tell which leg takes the shorter step.

## Form coach
`src/coach/coach.ts` holds the 10 exercises the camera can judge: the camera view, how a repetition or hold is measured, the faults, the spoken cues and what the camera cannot see. Every other exercise shows steps and, for held stretches, a timer.
A fault must last 0.3 s before it counts, the same cue repeats at most every 12 s, and a fault seen in only one repetition is corrected live but not reported.
Limits were set from the real tracker on a drawn figure, not on people. Heel lift in a squat was dropped because good and bad form read almost the same. In knee-to-wall about half the lifted-heel repetitions were caught.

## Publishing
`npm run deploy` builds the app and replaces the `gh-pages` branch, which GitHub Pages serves.

## Workouts
Six exercises (squat, push-up, plank, Romanian deadlift, overhead press, biceps curl) run through the same coach with sets, a rest timer and a weight log. `src/workout/` holds the exercise content and the log, which stays in the browser's localStorage.
Limits come from the real tracker on a drawn figure with drawn dumbbells, not from people, barbells, racks or benches. Rounded backs, heels lifting, knees caving in from the side and an arching back in the press cannot be judged. Content needs review by a qualified trainer or physiotherapist.

## What counts
Only good repetitions count, and a hold's timer only runs while the form is good. A repetition with any fault in `src/coach/coach.ts` is named and not counted, unless the fault is `soft` (lowering too fast is only a reminder). Limits leave a margin above what good form reads with the real tracker, so nobody needs exact angles. `coach.test.ts` plays every exercise against every other movement and checks that none of them count.

## Trying to cheat the coach
`src/coach/attack.ts` holds people doing each exercise wrongly (lying down in a plank, kneeling in a squat, only moving the arms in a push-up), filmed from four camera positions with real perspective. `attack.test.ts` checks that none of it counts, and that normal differences in good form still do. When someone finds a new way to fool the coach, add it there first.
Known gaps: from the side the app cannot tell which leg is in front, and a shrug in the neck stretch has only been tested on simulated points, not with the real tracker.

## The 3D person
`src/figure/` draws the demonstrations with plain WebGL and no extra library. `shape.ts` models the body once from simple solids, `pose.ts` bends it using the 3D points from `src/sim/body.ts`, `scene.ts` holds each exercise's angle, props, muscles and usual mistake, and `render.ts` draws it. All figures share one WebGL picture. Browsers without WebGL get the stick figure.
Exercises the camera coaches are drawn from the same simulated body that tests the coach. The other 19 are posed by hand in `demos.ts`: say where the hips, hands and feet go, and the elbows and knees follow. Tests check that bones keep their length, nothing sinks through the floor and no movement jumps. The poses still need a physiotherapist's review.

## Phones
The tracker works on a 640-pixel upright copy of each camera picture. When a device needs over 45 ms a picture, the screen shows that same picture, so the lines stay on the body. The panel shows the speed and offers mode B, which runs the tracker on the main processor instead of the graphics chip.

## Mistake reports
After every set, "That was wrong" writes a plain-text report (`src/coach/feedback.ts`): what the person says went wrong, the counts, what the app said and when, tracking speed and device. It holds no pictures or body positions. The app sends nothing itself: the person shares or copies the text.

## The daily plan
`src/plan/daily.ts` holds the rules. A report's plan, or a general starter, becomes the daily plan. Exercises marked "3 days a week" fall on days 1, 3 and 5 of each week; the rest are daily. Any 2 exercises, or a logged workout, make a day count. Rest days never break a streak, and one missed day in seven is forgiven. Anything that hurts is left out until the person puts it back. Everything stays in the browser.

## Phone apps
`android/` and `ios/` wrap the same app with Capacitor. `npm run phone` rebuilds it into both. `store/README.md` covers signing and the two stores. Android's web view has no speech, sharing or screen lock, so `PhonePlugin.java` supplies them; `src/ui/native.ts` is the page's side of it.
