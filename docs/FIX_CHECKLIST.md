# Desktop restoration

- [x] Step 1 · 2026-12-20 · V1.0.4 at 1715e1a is the last pre-1.0.5 build. Untagged. Nearest tag is gesture-v1.0.3 at 2637581.
- [x] Step 2 · 2026-12-20 · Isolated 1715e1a engine, sequence, weights loader, worker and capture for non-touch desktop. The previous V1.0.7 rollback link was retired when Version B became permanent.
- [x] Step 3 · 2026-12-20 · Desktop canvas draws green for either hand. Tracking loss clears rejection feedback. Tracker controls and diagnostics require ?debug=1.
- [x] Step 4 · 2026-12-20 · 1,209/1,209 archived decisions matched. Two synchronized camera-preview replays matched on 490/490 rows, 10/10 finals and 17/17 windows. CI covers archive, overlay, hand loss and absent guides.
- [x] Step 5 · 2026-12-20 · Mirroring preserved the raw off-center camera position (first lesson x=447/640). One clip-wide translation centers all 40 animated lessons in each language. 22 layouts passed.
- [x] Step 6 · 2026-12-20 · Chrome 159, Edge 159 and Firefox 162 (fine-pointer preference) passed recorded-frame camera, real Holistic overlay, shutdown and ONNX Hello checks. No physical webcam run.
- [x] Step 7 · 2026-12-20 · [CI passed](https://github.com/zainnaqvi-ai/Gesture/actions/runs/50636937329) for 5c14f43. Netlify assets matched. [Desktop](https://meetgesture.netlify.app/) and [V1.0.7 signing rollback](https://meetgesture.netlify.app/?desktop=v107) loaded the expected workers before consent without opening the camera.

## Replay conditions

Two desktop screen recordings supplied camera crops at 10 fps (450 signing frames and 40 with no hands). These are not raw camera feeds. Separate wall clocks yielded 11/13 matching final labels even with identical pixels. The pinned Holistic wrapper ignores the second argument to send and timestamps images internally. Setting each worker's clock to the same media timestamp in the test only produced exact agreement including scores and rejection reasons. This measures parity, not signing accuracy.

## Desktop differences from 1715e1a to 2d091c1 (V1.0.7)

- `src/engine.ts` added configurable trackers, Tasks, recovery, telemetry and a still-palm veto.
- `public/tracker.js` moved options to incoming messages and added light, hand and cache measurements.
- `src/Capture.tsx` added calibration, presence gating, recovery and conditional drawing in place of unconditional landmark drawing.
- `src/Studio.tsx` switched warm-up and camera constraints to profiles and added diagnostics and calibration controls.
- `src/profile.mjs` introduced capability selection, camera reconciliation and geometry helpers.
- `src/tracking.mjs` introduced shared presence hysteresis and capture gating.
- `src/sequence.mjs` added an external visibility input and a still-palm detector.
- `src/style.css` added diagnostic controls, calibration spacing and mobile camera sizing.


## Local desktop recovery · 2026-12-20

- [x] Reproduced the shared route on a 1366×768 hybrid. Route by screen and pointer capabilities at entry. Desktop V1.0.1 and current Holistic returned identical landmarks on 678 synchronized frames across six clips.
- [x] Signing UI replay of saved tracker rows plus six labelled examples accepted 5/6 examples before and 6/6 after. All 1,209 archived decisions unchanged. Build and 115 tests passed.
- [ ] Physical webcam approval pending. Four dictionary videos were rejected on both pipelines. The old camera crop did not reproduce the recorded Doctor and Need pair. No accuracy claim.


## Historical desktop comparison

- [x] Recovered V1.0.1 (9e9e8ca) desktop signing, including blue/green landmarks, camera startup, Holistic worker, original loader, segmentation and feedback. Desktop now uses Version B directly. Both / and /?desktop=original loaded the same build, camera constraints, Holistic and ONNX assets. Desktop query switches are retired.
- [x] Two local builds agreed on 162 camera replay frames, 18 ONNX calls, six labelled examples, six unrelated movements and idle/frozen controls. 115 tests and 1,209 archived decisions passed.
- [x] User approved Version B on a physical webcam. Verified the default desktop URL loads its Holistic worker, ONNX runtime and original signing interface. Mobile routing checks passed.


## Wide touchscreen recovery · 2026-12-20

- [x] Reproduced mobileFeed on both prior defaults at 1536×864 with coarse input only. Screen or workspace widths of 1280 CSS pixels and above now use desktop at entry.
- [x] Fresh default matched the isolated f4dc493 desktop=original worktree. Identical rendered screenshots with labelled fixtures, 1360×567 card, 756 px video, original controls. Separate replay matched all 162 landmark rows and 18 ONNX calls.
- [ ] Physical confirmation on the new port remains pending.
