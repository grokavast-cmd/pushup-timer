# Push-up Timer

A simple guided workout timer for a jumping-jacks warm-up followed by push-up sets. It lives as a plain webpage — open it in a browser on a laptop or phone, no install required. It can also be added to the home screen and works offline.

**Live site:** [https://grokavast-cmd.github.io/pushup-timer/](https://grokavast-cmd.github.io/pushup-timer/)

## The routine

1. **Warm-up:** 30 seconds of jumping jacks, 30 seconds rest, then the same again.
2. **Push-ups:** a number of sets at your current rep count, with 90 seconds of rest after every set except the last.
3. Jumping jacks and rests are timed, with a large countdown. Each push-up set is untimed: the screen shows `Set X of N` and how many reps to do, and you tap **Done** (or press Space / Enter) when you finish. That starts the rest timer.

When the last set is done, you get a completion screen with the total push-ups.

## The 300 rule

The target is **at least 300 push-ups**. You pick the reps per set; the app works out how many sets you need:

```
sets = ceil(300 / reps)
```

The total is always `sets × reps`, which is never under 300. A few examples:

| Reps | Sets | Total |
|------|------|-------|
| 22 (default) | 14 | 308 |
| 23 | 14 | 322 |
| 25 | 12 | 300 |
| 30 | 10 | 300 |

When the reps feel easy, tap **+1** or **+2**. The sets drop on their own so you still clear 300. Your rep count is saved in the browser (`localStorage`) and comes back the next time you open the page. There is no workout history.

## How to use

1. Open the live link above.
2. Check the reps (default 22) and adjust if you want.
3. Optionally turn on **Voice announcements** (“Jumping jacks”, “Rest”, “Set 5, go”, “Workout complete”).
4. Tap **Start workout**. Keep the tab in front if you can; the timer still stays accurate if the tab is in the background, because it uses timestamps rather than counting interval ticks.
5. During a countdown: **Pause** / **Resume**, or **Skip** to jump ahead. On a laptop, Space pauses a timer, and **S** skips.
6. During a push-up set: tap **Done** or press Space / Enter when you have finished the reps.

Estimated time on the home screen includes the warm-up, the 90-second rests, and a rough 2 seconds per push-up.

The screen is kept awake while a workout is running on browsers that support the Screen Wake Lock API.

During every countdown a full-strength red fills the screen and drains straight down like a bucket, so you can read progress from across the room. The empty area above stays dark; the big white digits stay sharp over both colours. Jumping jacks use a slightly brighter crimson; rests use a slightly deeper wine red. In the last three seconds the screen flashes once with each 3-2-1 beep (this flash is skipped if you have reduced-motion turned on). Push-up sets, which are not timed, stay a calm dark colour.

## Sounds

Short beeps count down 3, 2, 1 at the end of each timed phase. A different tone plays when a new phase starts. Voice is optional and uses the browser’s built-in speech synthesis.

## Files

This is a static site with no build step:

- `index.html` — structure
- `styles.css` — dark, large-number layout
- `app.js` — timer, progression, cues, and settings
- `sw.js` / `manifest.json` — optional offline / “Add to Home Screen” support

## License

Personal project, use as you like.
