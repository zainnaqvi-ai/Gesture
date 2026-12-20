# Gesture V1.0.2 evaluation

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

One two-sign sequence (Water → Excuse me) was submitted to Groq GPT-OSS 120B with medium reasoning and a 4,096-token completion limit. The server received one bilingual suggestion. Server and browser checks accepted it for review.

| Measurement | Single live request |
| --- | --- |
| Provider request | 779 ms, normal completion |
| Token usage | 528 input + 196 completion = 724 total |
| Reasoning | 148 tokens included in completion |
| Additional requests | Zero repairs and zero speech requests |

The wording preserved the attention cue and proposed asking for water. Both original occurrences were accounted for, with no unresolved signs. Excuse me → Help and the reversed cases were tested with mocks only. This one result cannot establish average latency, fluency or translation accuracy.

Groq returns wording only. The server checks each language against the same possible reading before assigning evidence to individual sign occurrences. The browser rechecks the mapping. The validator can reject unfamiliar but valid wording. If generation fails, Gesture shows the original signs with editing and manual retry.

## Software and browser checks

All **97 automated tests** passed. Coverage includes subject and negation changes, request questions, unsupported possession, duplicate suggestions, altered evidence, bilingual contradictions, incomplete responses and the 20-sign input limit.

Chrome checks used synthetic camera input and mocked provider responses. They covered consent, camera shutdown, editing, stale replies, selection without another generation call, manual retry, approval before speech, independent text and audio languages, full screen and simulated voice failure.

### Local performance observations

Chrome used a generated 640 × 480 stream, software WebGL and the real tracker. Short samples lasted 2.4 seconds. The longer measurements used two 10-second windows. Decorative rendering stops during recognition.

| Measurement | Static fallback | Default |
| --- | ---: | ---: |
| Median consent to ready, three runs | 11.55 s | 9.53 s |
| Median preview rate, short samples | 27.8 FPS | 28.3 FPS |
| Median tracking rate, short samples | 17.9 FPS | 15.4 FPS |
| Mean preview rate, longer windows | 28.95 FPS | 28.5 FPS |
| Mean tracking rate, longer windows | 17.6 FPS | 17.1 FPS |

Startup time and frame pacing varied. Preview FPS measures visible camera updates. Tracking FPS measures landmark processing. Neither measures recognition accuracy.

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

The composition endpoint accepts up to 20 known sign IDs. The completion budget rises to 5,120 tokens for 13–20 signs. At most one eligible correction shares the 11-second provider deadline and requires remaining quota. Cloud speech requires approved Urdu wording and is limited to 260 characters. The [deployment configuration](netlify.toml) restricts camera access to the site, disables microphone access and prevents API response caching.

Before wider use, verify hosted permissions, function routing and rate limits. Evaluate natural signing with Deaf PSL users across devices, lighting conditions and signing speeds. Test screen readers, physical mobile devices, comprehension and Urdu pronunciation. Independent use, communication time saved and inclusion outcomes remain unmeasured.
