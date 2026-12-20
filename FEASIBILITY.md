# Gesture V1.0.7 evaluation

Gesture is a supervised pilot for short, user-confirmed messages. The recognition benchmark, software regressions and live composition check measure different parts of the system.

## Recognition

The classifier uses six time bins of hand shape, motion and hand presence. Laptop data trained the initial model. Mobile data informed model selection and rejection thresholds before the final laptop-plus-mobile fit. The webcam subset was held out by device. Signer identifiers were unavailable, so the split cannot establish performance on unseen people.

| Archived webcam clips | Correctly classified | Rejected | Incorrectly accepted |
| --- | ---: | ---: | ---: |
| 716 supported clips across 36 labels | 620 | 94 | 2 |
| 493 unsupported clips | — | 482 | 11 |

Supported accuracy was **86.6%** (620/716), counting abstentions as misses. The unsupported acceptance rate was **2.2%** (11/493). Help, Need, Doctor and Hungry lack webcam examples in this split. Mobile phone matched 3 of 20 clips. Bring and You each matched 5 of 20. Downsampling to 20 frames reduced correct classifications to 595. Mirrored inputs test a transformation, so real left-handed signing still needs evaluation.

The [fixture extractor](scripts/fixtures.py) reads the V2 webcam subset, applies the exclusions in the script and retains complete 60-frame sequences with at least 30 nonempty frames. Each frame contains 126 values. The [browser replay](scripts/hands.mjs) checks a digest of all 1,209 classification decisions, including each label, reason and score. All decisions matched the baseline. This checks reproducibility on the same inputs.

## Bilingual composition

A polite attention cue can support a proposed request for a single item or for assistance, in either sign order. An object alone, competing objects, explicit subjects and negation prevent this inference. Both languages must agree on the role of the requested object and the speaker. Confirmation is required before the suggestion can be used.

In V1.0.3, one four-sign sequence (Hello → Need → Water → Hungry) was submitted to Groq GPT-OSS 120B with medium reasoning and a 4,096-token completion limit. The server received one bilingual suggestion. The server and the browser validation routine accepted it for review.

| Measurement | Single live request |
| --- | --- |
| Provider request | 1,100 ms, normal completion |
| Token usage | 481 input + 431 completion = 912 total |
| Reasoning | 383 tokens included in completion |
| Additional requests | Zero repairs and zero speech requests |

The wording preserved the greeting, need for water and hunger. All four occurrences were accounted for. The proposed first-person interpretation required signer approval. This single local provider check cannot establish average latency, fluency or translation accuracy.

Groq returns wording only. The server checks each language against the same possible reading before assigning evidence to individual sign occurrences. The browser rechecks the mapping. The validator can reject unfamiliar but valid wording. If generation fails, Gesture shows the original signs with editing and manual retry.

## Software and browser checks

All **105 automated tests** passed. Coverage includes subject and negation changes, request questions, unsupported possession, duplicate suggestions, altered evidence, bilingual contradictions, incomplete responses and the 20-sign input limit.

Chrome checks used synthetic camera input and mocked provider responses. They covered consent, camera shutdown, editing, stale replies, selection without another generation call, manual retry, approval before speech, independent text and audio languages, full screen and simulated voice failure.

### Local performance observations

The earlier visual comparison below predates the V1.0.3 startup changes. Chrome used a generated 640 × 480 stream, software WebGL and the real tracker. Short samples lasted 2.4 seconds. The longer measurements used two 10-second windows. Decorative rendering stops during recognition.

| Measurement | Static fallback | Default |
| --- | ---: | ---: |
| Median consent to ready, three runs | 11.55 s | 9.53 s |
| Median preview rate, short samples | 27.8 FPS | 28.3 FPS |
| Median tracking rate, short samples | 17.9 FPS | 15.4 FPS |
| Mean preview rate, longer windows | 28.95 FPS | 28.5 FPS |
| Mean tracking rate, longer windows | 17.6 FPS | 17.1 FPS |

Startup time and frame pacing varied. Preview FPS measures visible camera updates. Tracking FPS measures landmark processing. Neither measures recognition accuracy.

V1.0.3 prepares the model and a blank tracking worker during the signing transition when data saving is off. That release required one processed frame. V1.0.4 requires at least three successful frames spanning 120 ms and withdraws readiness on a stall. Cold starts still depend on network speed and WebGL initialization. In a local Chrome run with software WebGL and a synthetic stream, consent to the first processed frame took 37.56 s cold and 6.05 s after reload. The first blank WebGL frame alone took 34.04 s cold. The two largest model files were served from browser storage on reload. The 5 s cold and 2 s warm goals remain unverified across devices.

Mobile emulation in Chrome used a 720 × 960 canvas stream. Archived landmarks exercised the overlay and ONNX classifier with stalled video callbacks and rejected bitmap conversion. Blank frames exercised the real worker, compatibility path and recovery after a worker failure. These checks do not measure physical smartphone accuracy.

### S25 recording and V1.0.7

The supplied 135.27 s Galaxy S25 screen recording is private. At 115 s the device reports Holistic 640 at 1/26 and 6.5 FPS, legacy Hands GPU at 0/72, 0/79 and 0/82 despite 18–20.5 FPS, and legacy CPU at 30/34, 21/33 and 1/39. These windows contain different gestures and absences. V1.0.6 returned to Holistic after no setup passed. These observations establish a failing default and empty GPU results, but cannot identify a specific hardware fault. The preview measures about 342 × 256 within a portrait page. Track dimensions and sensor rotation cannot be recovered from a screen recording.

A local Chrome benchmark used 33 manually labelled positive and 12 absent timestamps from that same file. The script undoes preview mirroring and removes the UI outside the preview. The guide and compression remain. At a 640 px long edge, ranked by usable positives then throughput, the table shows raw detections / valid 21-point hand frames out of 33, false positives out of 12, throughput and median tracker latency. The last column gives valid positives for five separate variations in order — original screen resolution, 480 px, centered square at 480, brightness and contrast each increased 15% at 480, and mirrored at 480. Each graph was run in isolation. Rates include frame preparation and worker transfer after warm-up. Software WebGL, sequential samples and machine load limit comparisons.

| Tracker · confidence | Raw / valid | False | FPS | Median ms | Native / 480 / crop / light / mirror |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tasks GPU · 1 hand · 0.3 | 32/32 | 1 | 41.43 | 21.3 | 32 / 32 / 31 / 32 / 32 |
| Hands · complexity 1 · 0.3 | 32/32 | 1 | 27.54 | 34 | 32 / 32 / 32 / 31 / 32 |
| Tasks GPU · 1 hand · 0.5 | 32/32 | 1 | 26.88 | 33.3 | 32 / 32 / 31 / 32 / 32 |
| Tasks CPU · 1 hand · 0.5 | 32/32 | 1 | 22.1 | 39.8 | 32 / 32 / 31 / 32 / 32 |
| Tasks CPU · 1 hand · 0.3 | 32/32 | 1 | 21.96 | 38.9 | 32 / 32 / 31 / 32 / 32 |
| Hands · complexity 0 · 0.5 | 32/32 | 1 | 20.73 | 49.5 | 32 / 32 / 31 / 32 / 32 |
| Hands · complexity 1 · 0.5 | 32/32 | 1 | 19.23 | 54.3 | 32 / 32 / 32 / 31 / 32 |
| Hands · complexity 0 · 0.3 | 32/32 | 2 | 18.84 | 51.2 | 32 / 32 / 31 / 32 / 32 |
| Tasks GPU · 2 hands · 0.3 | 32/32 | 1 | 18.16 | 56.6 | 32 / 32 / 32 / 32 / 32 |
| Tasks GPU · 2 hands · 0.5 | 32/32 | 1 | 17.96 | 57.4 | 32 / 32 / 32 / 32 / 32 |
| Tasks CPU · 2 hands · 0.5 | 32/32 | 1 | 13.12 | 76.2 | 32 / 32 / 32 / 32 / 32 |
| Tasks CPU · 2 hands · 0.3 | 32/32 | 1 | 12.57 | 77.4 | 32 / 32 / 32 / 32 / 32 |
| Holistic · 0.4 | 31/31 | 1 | 7.61 | 136.7 | 31 / 31 / 31 / 32 / 31 |

Single-hand mode cannot cover nine two-hand classes. The legacy GPU path delivered no hands in three rounds on the phone. The default therefore uses the fastest eligible two-hand Tasks GPU configuration at 640, with a 0.3 tracker confidence setting. The classifier thresholds did not change. Full frames preserve both sides and never upscale in production. A missing hand at 111 s is blurred and partly off-screen. No camera-only benchmark proves sign recognition accuracy.

In a private checkout run `npm run build` then `node scripts/calibration.mjs "<path-to-original-mp4>"`. It verifies the input digest and exits unsuccessfully below 95% valid visible-hand frames or 15 processed FPS on the reference computer. Use `--matrix` for the comparison. Do not place the recording in public CI. The test fetches no personal footage over the network. Archived-set parity repacks previously extracted 4:3 landmarks through the unmirrored hand adapter and compares class, rejection reason and score. It cannot compare independent landmark extraction without the original videos.

### Previous mobile evaluations

V1.0.6 requests the front camera at 720 × 960 in portrait or 960 × 720 in landscape on compact coarse-pointer screens, capped at 1280 per axis. Desktop requests 1280 × 720. Track settings are checked once and preferred constraints reapplied if needed. Display mapping uses actual video dimensions. Rotation resets tracking. Hiding the tab stops capture and requires consent on return.

Eight four-second trials compare existing MediaPipe graphs. Every processed frame in a trial is expected to contain an open hand. Detection rate is usable landmark frames divided by processed frames. FPS counts completed frames per second. Jitter measures mean frame-to-frame displacement of corresponding points in normalized image coordinates, expressed as a percentage. First detection is timed from the start of the trial. Initialization is excluded. A configuration must achieve at least 95% detection, 15 FPS and first detection within one second. Highest detection rate wins, then lowest median inference time. Only the winning ID is stored. Sign classification thresholds are unchanged.

A local Chrome run used software WebGL and the same raised-hand fixture in a synthetic 720 × 960, 30 FPS stream. These are single runs on a computer. The fixture is stationary and is not a PSL accuracy benchmark.

| Worker request | Long edge | Confidence | Detections | FPS | Median ms | Jitter % | First ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Holistic GPU | 640 | 0.4 | 13/28 | 7.0 | 115.7 | 0.49 | 336 |
| Holistic GPU | 480 | 0.4 | 12/29 | 7.3 | 116.7 | 1.46 | 606 |
| Hands GPU | 640 | 0.4 | 54/54 | 13.5 | 50.2 | 0.03 | 116 |
| Hands GPU | 480 | 0.4 | 63/63 | 15.75 | 37.2 | 0.01 | 79 |
| Hands GPU | 480 | 0.3 | 59/59 | 14.75 | 49.6 | 0.01 | 86 |
| Hands CPU | 640 | 0.4 | 38/38 | 9.5 | 80.7 | 0.01 | 109 |
| Hands CPU | 480 | 0.4 | 38/38 | 9.5 | 80.5 | 0.01 | 132 |
| Hands CPU | 480 | 0.3 | 36/36 | 9.0 | 82.1 | 0.01 | 136 |

The winning setup also detected a hand on 178/178 frames of a ten-second local recording of the fixture. The classifier accepted one segment from the held pose. A detected hand does not establish intended meaning. The 280 ms loss grace period keeps the status and segment aligned without synthesizing coordinates. A completed sign remains in the message after hands leave the frame.

On the same 640 × 480 desktop synthetic source in local Chrome, three four-second windows produced 73/73 detections on V1.0.5 and 96/96 on V1.0.6. Median window FPS was 5.99 and 8.00 respectively. Software rendering and host load vary. Physical Galaxy S25 acceptance in Chrome and Samsung Internet remains unverified.

V1.0.5 gates sequence collection on the same processed-frame check as the camera UI. Desktop and mobile use one capture path. Video and landmarks share a contained, mirrored preview. Only unmirrored source pixels reach inference. Changes to intrinsic video size reset the overlay and segment. The live tracker processes one frame at a time at up to 32 FPS, with the longest input side capped at 640 px.

With `?debug=1`, read each tracker separately. **Seen / sent / skipped** measure distinct video callbacks and scheduling. **Light** compares sparse luminance summaries from the preview and the actual tracker input before inference. Flat samples have equal rounded min and max. Changes count differences between successive summaries. These are hints, not a pixel identity check. **Raw** counts frames with landmarks returned by MediaPipe before slot validation. The optional Hands tracker labels unmirrored input in reverse. Scores describe side classification only. Neither graph exposes pre-threshold palm scores. **Usable** counts frames with a populated anatomical slot after validation. **Live ONNX calls** count actual model runs, including partial decisions. Zero calls are expected without an eligible sequence. Asset rows show HTTP status, decoded bytes and duration when available. A question mark means unavailable.

The self-test drains pending work and sends three blank frames followed by six presentations of a [known hand](NOTICES.md#local-diagnostic-fixture) to the current tracker. It checks for a right wrist in the expected region. A separate 60-frame landmark example must produce the expected class through the normal ONNX path. Neither fixture enters the live sequence. Run `node scripts/diagnostics.mjs` against the local production preview to test both paths, injected failures and report isolation.

Offline Chrome replay of 64 evenly sampled, unmirrored preview frames returned usable landmarks on 43 with Holistic and 39 with Hands. The recording includes frames without hands and screen overlays. This cannot establish a phone detection rate or justify automatically selecting Hands. For physical testing on iOS Safari, Android Chrome and desktop Chrome, use front camera portrait and landscape where available. Test near and arm’s length, normal and throttled startup, and report processed FPS, usable frames divided by processed frames during a hand-only interval, time to first landmarks after raising a hand (target within one second), and both self-test results. Physical acceptance remains open.

The default Holistic tracker uses pose to locate hands. The optional Hands tracker detects palms independently. Its full landmark weights match the hand model inside Holistic. Unmirrored frames require swapping the Hands side labels. Only the fallback maps portrait x and depth into a virtual 4:3 frame for the classifier. The on-screen landmarks retain the original coordinates.

In Chrome, the unfiltered Learn PSL page fit 22 English and Urdu cases from 320 px to desktop, including landscape. The camera checks cover frame stalls, bitmap failure and timeout, worker failure, rotation, low-rate input, restart and shutdown.

An exploratory test sampled four PSL dictionary demonstrations at 15 FPS, centering each signer on a 480 × 640 canvas. Both trackers found hands in each video. Holistic accepted none of eight segments. The optional path recognized one Need segment. It rejected the other Need segment and both segments each for Hello, Water and Help as weak. The videos differ from training examples in framing and sign execution. These observations cannot estimate accuracy on phones. The archived regression checks do not test camera extraction.

An unlabeled moving palm produced a Hello prediction during slowed playback. False positives remain possible. Physical mobile recognition remains unverified. Test one hand at a time, then both, in portrait and landscape. Check that the diagnostic frame count rises, hand counts respond and the overlay follows the fingers. Review the final rejection reason before assuming a camera fault.

## Reproduce the checks

From the repository root, use Node.js 24, npm and installed desktop Chrome. The browser scripts below use simulated inputs or intercept provider requests. Leave both provider keys unset.

```sh
npm ci
npm test
npm run build
```

Start `npm run dev` on port 5180 and `npm run preview` on port 4180 in separate terminals. Run these checks in a third terminal.

```sh
node scripts/refresh.mjs
node scripts/learn.mjs
node scripts/mobile.mjs
node scripts/message-ui.mjs --choices
node scripts/message-ui.mjs --failures
node scripts/smoke.mjs --flow-only --speech-outage
```

For the optional recognition replay, download `PakistanSignLanguageDatasetV2.zip` from the [dataset repository](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset/tree/main). With Python 3 and the development server running, pass the archive path to the extractor.

```sh
python scripts/fixtures.py PakistanSignLanguageDatasetV2.zip
node scripts/hands.mjs
```

Generated fixtures and browser captures stay under the ignored `.validation/` directory. The live result above is reported separately. They require no live provider requests.

## Deployment and remaining validation

The composition endpoint accepts up to 20 known sign IDs. The completion budget rises to 5,120 tokens for 13–20 signs. Coordinated predicates use a single request. For other sequences, at most one eligible correction shares the 11-second provider deadline and requires remaining quota. Cloud speech requires approved Urdu wording and is limited to 260 characters. The [deployment configuration](netlify.toml) restricts camera access to the site, disables microphone access and prevents API response caching.

Before wider use, verify hosted permissions, function routing and rate limits. Evaluate natural signing with Deaf PSL users across devices, lighting conditions and signing speeds. Test screen readers, physical mobile devices, comprehension and Urdu pronunciation. Independent use, communication time saved and inclusion outcomes remain unmeasured.
