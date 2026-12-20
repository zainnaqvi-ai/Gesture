# Gesture V1 · Evaluation and limitations

## Recognition

The 40-output temporal kernel ridge classifier uses six time bins of hand shape, movement and presence. Laptop data trained the initial model. Mobile data informed model selection and rejection thresholds before the final laptop-plus-mobile fit. The webcam subset was held out by device. Signer IDs were unavailable, so this split cannot establish accuracy for unfamiliar signers.

| Archived webcam input | Correct | Rejected | Incorrectly accepted |
| --- | ---: | ---: | ---: |
| 716 supported examples across 36 labels | 620 | 94 | 2 |
| 493 unsupported examples | — | 482 | 11 |

Supported accuracy including abstentions was 86.6%. The unsupported acceptance rate was 2.2%. Help, Need, Doctor and Hungry have no webcam examples in this split. Mobile phone matched 3/20, Bring and You each 5/20. Downsampling to 20 frames reduced correct matches to 595. Signing speed, lighting, occlusion and pauses matter. Artificially reflected samples cannot validate real left-handed signers.

Earlier Python and browser ONNX top labels matched on 1,209/1,209 clips with a maximum absolute score difference of 0.00001024. V1 regenerated the filtered webcam inputs byte-for-byte from the V2 archive and matched all 1,209 baseline decisions, including label, reason and score. The [replay test](scripts/hands.mjs) checks the complete decision digest.

## Contextual composition checks

Five additional mocked tests cover compatible fragments, reordered subjects and objects, repeated greetings, unrelated nouns, negation and bounded sequences. All 79 tests passed. Every grouped suggestion retains occurrence references. Unrelated objects stay in a list without an invented request. A shortened greeting requires an alternative preserving repetition. An inferred request for help requires confirmation. Browser checks verified that changing interpretations used no further provider requests and editing retained the original signs.

The original live results below predate this refinement. The revised prompt has only been tested with mocks. A missing server key still triggers a labelled dictionary fallback.

## Original V1 composition evidence

A desktop demonstration reported unexpected dictionary wording. It had no correlated diagnostic record. Two equivalent failure types were reproduced using mocked provider output. The old validator rejected legitimate need paraphrases without a greeting and a contracted coordinated predicate. It correctly rejected invented urgency.

The request now asks for independent bilingual grammar grounded in retrieved meaning. The repair prompt uses sanitized reason codes. The validator binds subject, predicate and object to the evidence, allows supported coordination and checks each candidate separately. The browser verifies the result before review. Ambiguous attachments require confirmation. The signer can edit the sequence and must approve before playback.

Mocked coverage includes 1, 2, 3, 5, 10 and 20 signs, repeated and unrelated clauses, negation, cross-language mismatches, incorrect references, unsupported intent, malformed responses and provider failures. Both reproduced false rejections now pass. Conservative grounding can still reject unfamiliar phrasing.

| Release check with synthetic sign IDs | Request / response bytes | Tokens | Result |
| --- | ---: | ---: | --- |
| Five-sign coordination | 3,400 / 1,269 | 938 | Passed |
| Specific greeting plus need | 3,354 / 1,210 | 924 | Passed |
| Ambiguous noun attachment | 3,696 / 1,962 | 1,170 | Passed |

Three genuine Groq primary requests passed the server, client and approved-wording checks on first response. Total usage was 3,032 tokens, zero repairs and zero ElevenLabs requests. Speech tests used mocks. These samples do not establish universal translation fidelity or resolve the exact cause of the unrecorded incident.

## Browser and performance

Human visual approval and desktop use were reported. Automated Chrome checks used synthetic camera input and provider mocks. The standalone release passed a clean install, TypeScript and production build, 74 tests, default and refreshed hand rendering, pointer response, unavailable graphics, stable fallback, keyboard focus, Skip and reduced motion. All 48 theme, language, text-size and viewport combinations passed the background and scrolling checks. The earlier transparent root could expose a light edge. The release uses opaque backing and confines pointer motion to the illustration. The poster and fallback use the same geometry as the WebGL worker.

The browser checks also covered candidate selection, sign editing, late replies, approval reset, language switching, full screen and simulated cloud speech failure. Real webcam accuracy, physical mobile scrolling, screen readers and hosted permissions remain unverified.

| Local camera check | Stable fallback | Default |
| --- | ---: | ---: |
| Consent to ready, three runs in ms | 11,553 / 8,446 / 18,923 | 3,596 / 9,533 / 12,610 |
| Median ready, ms | 11,553 | 9,533 |
| Median preview FPS over short samples | 27.8 | 28.3 |
| Median tracking FPS over short samples | 17.9 | 15.4 |
| Mean preview FPS, two 10 s windows | 28.95 | 28.5 |
| Mean tracking FPS, two 10 s windows | 17.6 | 17.1 |

Chrome used a generated 640×480 stream, software WebGL and the real tracker. Four runs preceded an interruption and the remaining pair followed it. The 2.4 s samples varied, prompting the longer tracking check. No decorative scene remained during tracking. In the longer check one default run used the high rendering tier before capture. The default met the readiness target of no more than 10% slower than fallback. Cold initialization and first-use frame pacing remain variable. These numbers are local observations, not speed guarantees.

## Reproduction

Use Node 24 and installed Chrome. Run `npm ci`, `npm test` and `npm run build`. Run `npm run dev` on port 5180 and `npm run preview` on 4180 in separate terminals. Provider calls in these browser scripts are mocked.

```sh
node scripts/refresh.mjs
node scripts/edges-c2.mjs
npm run layout
node scripts/message-ui.mjs --choices
node scripts/smoke.mjs --flow-only --speech-outage
node scripts/camera-c2.mjs
```

For the optional archived replay, download `PakistanSignLanguageDatasetV2.zip` from the [source dataset](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset). With Python 3 and the development server running, use the following commands from the repository root. Generated clips remain local and ignored.

```sh
python scripts/fixtures.py PakistanSignLanguageDatasetV2.zip
node scripts/hands.mjs
```

## Operations

The composition endpoint accepts up to 20 known IDs in a bounded JSON request. One repair shares the 11-second provider deadline. Speech requires approved, validated Urdu and limits cloud playback to 260 characters. Each warm function instance coalesces matching in-flight requests and applies provider cooldowns. Functions use no-store responses. The static configuration restricts the camera to the site, disables microphone access and limits resource origins. Public endpoints still require usage monitoring. Check HTTPS, function configuration, abuse limits and browser permissions on the actual host before field use.
