# Putting Everform in the stores

App ID on both stores: `io.github.sunil2920.everform`. It can't change after the first upload.

## Words to paste
**Name:** Everform: Form Coach
**Short description (Google) / subtitle idea (Apple, 30 characters):** Your camera checks and corrects your exercise form. / Good form, every rep
**Category:** Health & Fitness. **Price:** free. **Privacy policy:** https://sunil-2920.github.io/plumbline/privacy.html

**Full description**

Are you doing it right? Now you'll know.

Everform watches how you move through your phone's camera. It checks your movement, builds you a daily plan, and corrects your form out loud while you exercise.

- Check: simple guided movements show what looks tight, uneven or limited.
- Plan: daily exercises chosen from your results, with streaks and rest days.
- Train: 16 exercises coached live. Only reps with good form count.
- Learn: a 3D person demonstrates all 35 exercises.

Your video never leaves your phone. No account needed.

Everform is not a medical device and does not diagnose, treat, cure or prevent any medical condition. Ask a healthcare professional for medical advice. Stop if anything hurts.

## Answers to the forms
- **Data collected:** none. **Data shared:** none. (The app has no server, adverts or tracking.)
- **Camera:** needed to follow joints. Processed on the device, never recorded.
- **Google's health apps form:** Activity and Fitness. Not a medical device.
- **Notes for the reviewer:** No sign-in. Open Train, Exercises, Squat, then "Coach me on camera". Stand 2 to 3 metres back so the whole body shows.

## Android
1. `npm run sign:android` makes `store/out/everform.aab` (for Google Play) and `store/out/everform.apk` (to install directly). The first run creates your upload key at `~/everform-upload.jks`. Back up that file and its password.
2. For every later version, raise `versionCode` and `versionName` in `android/app/build.gradle`.

## iPhone
1. `npm run phone`, then open `ios/App/App.xcodeproj` in Xcode.
2. Under App, Signing & Capabilities, choose your team.
3. Product, Archive, then Distribute App. Raise the build number for each upload.
