# Gesture evaluation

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

One live four-sign check returned a bilingual suggestion that passed validation for review in 1,100 ms using 912 tokens. One request cannot establish typical latency, fluency or translation accuracy.

Groq returns wording only. The server checks each language against the same possible reading before assigning evidence to individual sign occurrences. The browser rechecks the mapping. The validator can reject unfamiliar but valid wording. If generation fails, Gesture shows the original signs with editing and manual retry.

## Scope of testing

Automated checks cover grounding, bilingual contradictions, editing, approval and audio fallback. Desktop camera checks use simulated input. Archived landmark replay bypasses camera extraction. Physical mobile tracking has been inconsistent, so mobile use is limited to learning PSL. False positives remain possible even with an open palm.

## Reproduce the checks

From the repository root, use Node.js 24, npm and installed desktop Chrome. The browser scripts below use simulated inputs or intercept provider requests. Leave both provider keys unset.

```sh
npm ci
npm test
npm run build
```

Start `npm run dev` on port 5180 and `npm run preview` on port 4180 in separate terminals. Run these checks in a third terminal.

```sh
node scripts/desktop-golden.mjs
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
node scripts/hands.mjs --desktop
```

Generated fixtures and browser captures stay under the ignored `.validation/` directory. These checks require no live provider requests.

## Deployment and remaining validation

The composition endpoint accepts up to 20 known sign IDs. The completion budget rises to 5,120 tokens for 13–20 signs. Coordinated predicates use a single request. For other sequences, at most one eligible correction shares the 11-second provider deadline and requires remaining quota. Cloud speech requires approved Urdu wording and is limited to 260 characters. The [deployment configuration](netlify.toml) restricts camera access to the site, disables microphone access and prevents API response caching.

Before wider use, verify hosted permissions, function routing and rate limits. Evaluate natural signing with Deaf PSL users across devices, lighting conditions and signing speeds. Test screen readers, physical mobile devices, comprehension and Urdu pronunciation. Independent use, communication time saved and inclusion outcomes remain unmeasured.
