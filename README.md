# Gesture V1.0.6

**Turn Pakistan Sign Language signs into messages you can review, read and play aloud in English or Urdu.**

Gesture covers 40 selected PSL signs. Mobile recognition is under supervised evaluation. The signer can correct the sequence, consider a suggested interpretation and decide what to share. This supervised pilot was built for the Pak Angels Generative & Agentic AI Cohort 12 Midterm Hackathon.

![Gesture welcome screen with the Start Signing button and an illustrated hand showing tracked landmarks](docs/gesture.png)

## Problem and purpose

At a reception desk, a signer and a staff member may have no shared language. Gesture gives the signer a way to express a short request and the listener a way to read or hear it. The Pakistan-first design supports the inclusion goal of [UN SDG 10, Target 10.2](https://sdgs.un.org/goals/goal10). Its impact on independent communication still needs evaluation with Deaf PSL signers.

## Key capabilities

| Task | What the signer controls |
| --- | --- |
| Learn and sign | Explore 40 entries with mirrored examples and dictionary links. Allow camera access, then sign one word at a time. |
| Review | Watch live hand tracking, remove mistakes and compose a sequence of up to 20 signs. |
| Interpret | Compare grounded suggestions, check which signs were left out and confirm the intended meaning. |
| Share | Choose English or Urdu independently for text and audio. Approve the message before playback. |
| Adjust the interface | Use keyboard navigation, right-to-left Urdu, larger text, high contrast, reduced motion or full-screen messages. |

### Testing a phone

Open [phone diagnostics](https://meetgesture.netlify.app/?diagnostics=1), choose **Start Signing** and grant camera access. On a compact touch device choose **Start calibration**. Keep an open palm at arm’s length during each of eight four-second rounds. Allow extra time for tracker initialization. Only a passing setup is saved, separately for each browser and app version. You can skip calibration or rerun it under **Settings → Calibrate camera**. Lower your hand before switching to live signing. Calibration frames cannot add signs.

Live signing also supports `?debug=1`. Hold a hand fully in frame at arm’s length, sign once and lower both hands. Repeat with hand-only tracking if needed. Diagnostics also offer **Try CPU tracking** after the switch. This requests CPU inference in the existing canvas compatibility path, which still needs a working graphics context.

Choose **Stop camera and run self-test** to end the capture and test the active tracker and classifier independently. The current unfinished sign is discarded. **Copy report** copies measurements without camera images, coordinates, device identifiers, signed words or message text. No report is sent automatically. See [evaluation](FEASIBILITY.md#mobile-candidate) for the fields and test limits.

To repeat the eight-round fixture test with Chrome and the local production preview running, run `node scripts/calibration.mjs`.

For private debugging, choose **Record 10 s test clip** in diagnostics. Choose **Save clip on this device** before leaving. No sound is captured. A saved file can contain faces and surroundings. Keep it out of source control. On a trusted computer with the same Gesture version, put a local copy in the ignored `.validation/` folder and run `node scripts/replay.mjs ".validation/<original filename>"` after installing dependencies and running `npm run assets`. The filename selects the tracker configuration. The script processes the recording in local Chrome and prints measurements. Playback speed, video compression and graphics drivers can change the results.

## System architecture

```mermaid
flowchart TD
  subgraph Browser
    Camera[Camera with permission] --> Hands[MediaPipe hand landmarks]
    Hands --> Model[Temporal features and local ONNX classifier]
    Model --> Review[Reject uncertain predictions and review signs]
  end
  Review -->|Compose with reviewed sign IDs| API[Netlify composition function]
  API -->|Validated suggestions| Confirm[Choose meaning and confirm inferences]
  API -->|Unavailable or unverified| Retry[Original signs with edit and retry]
  Retry --> Review
  Confirm -->|Edit| Review
  Confirm --> Text[English and Urdu text]
  Text --> Play[Approve and select Play]
  Play --> Local[Available device voices or matching local clips]
  Play -->|Optional approved Urdu| Voice[Netlify speech function and ElevenLabs]
```

## AI architecture

Recognition identifies individual signs. Generative AI supplies the grammar and conversational intent that isolated labels leave open. For example, **Water → Excuse me** can become **“Excuse me, could I have some water?”** and **“معاف کیجیے، کیا مجھے پانی مل سکتا ہے؟”**. The signer confirms the proposed request. Water on its own does not establish that intent.

```mermaid
flowchart TD
  IDs[Ordered sign occurrences] --> RAG[Retrieve unique PSL meanings and relevant relationships]
  RAG --> LLM[Groq GPT-OSS 120B with medium reasoning]
  LLM --> Words[Up to three bilingual suggestions]
  IDs --> Evidence[Server derives possible meanings for each occurrence]
  Words --> Check[Check both languages against the same meaning]
  Evidence --> Check
  Check -->|Valid| Map[Map explicit, inferred and unresolved signs]
  Map --> Choice[Remove duplicates and verify again in the browser]
  Choice --> Signer[Signer confirms or edits]
  Check -->|One eligible correction for unjoined clauses within quota| LLM
  Check -->|No valid suggestion| Help[Return to sign review]
```

Retrieval keeps each sign occurrence in order, including repetitions. Groq generates wording only. The server checks subjects, objects, negation and coverage before assigning evidence. An unrelated object can stay visible for clarification without becoming a claim of ownership. Switching suggestions uses no additional generation request.

## Technology stack

| Domain | Implementation |
| --- | --- |
| Interface | React, TypeScript, Vite, WebGL and Web Workers |
| Computer vision | MediaPipe Holistic and optional MediaPipe Hands |
| Machine learning | Temporal kernel ridge classifier with ONNX Runtime Web |
| Retrieval and generation | PSL lexicon, contextual rules and Groq structured JSON |
| Speech | Web Speech API, build-time eSpeak NG clips and optional ElevenLabs Sarah for Urdu |
| Hosting | Static Vite build and Netlify Functions |

## Engineering evaluation

| Check | Observed result |
| --- | --- |
| Vocabulary | 40 signs, with 36 represented in the archived webcam split |
| Supported webcam examples | 620/716 correct (86.6%), including rejections in the denominator |
| Unsupported webcam examples | 11/493 incorrectly accepted (2.2%) |
| Recognition regression | 1,209/1,209 decisions unchanged |
| Automated tests | 105 passed |
| V1.0.3 live four-sign composition | One candidate accepted for review, 912 total tokens, 1,100 ms |

The composition metrics describe a single request. The recognition split held out a device category. [Evaluation methods, limitations and reproduction](FEASIBILITY.md) explain what these checks establish.

## Getting started

Use Node.js 24, npm and a WebGL-capable browser. The trained model is included.

```sh
git clone https://github.com/zainnaqvi-ai/Gesture.git
cd Gesture
npm ci
npm test
npm run dev
```

Open [localhost:5180](http://127.0.0.1:5180/). To enable cloud features locally, copy [.env.example](.env.example) to `.env`, set the required values and restart the server. Keep keys out of Git and browser variables.

| Server variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Required for contextual composition. Without it, recognized signs remain editable. |
| `ELEVENLABS_API_KEY` | Optional Urdu speech. Local playback depends on an available voice or a matching clip. |

For a production build, run `npm run build`, then `npm run preview` and open [localhost:4180](http://127.0.0.1:4180/).

### Netlify

Use the repository root on `main`, Node.js 24, build command `npm run build`, publish directory `dist` and functions directory `netlify/functions`. Set keys for production Functions only. Keep them out of untrusted previews. Redeploy after changing values. The composition function logs status, timing, token counts and bounded error categories without message text or keys. Verify HTTPS camera access, both API routes and rate limits on the host. See [netlify.toml](netlify.toml).

## Privacy by Design and Responsible Use

**Camera and recognition.** Gesture never sends camera footage or landmarks to a server. Normal signing and calibration do not record footage. Recording requires a separate action in diagnostics. Saving a clip creates a private file under your control. MediaPipe extracts hand landmarks locally, and ONNX Runtime Web classifies signs in your browser. The browser can cache public model files for faster repeat visits. Camera capture stops when you leave Signing, hide the tab or switch focus away from the browser window.

**Composition and speech.** When you select **Compose message**, Gesture sends the reviewed sign IDs to the server, which sends the sequence and relevant context to Groq. Optional cloud playback sends approved Urdu text to ElevenLabs. Requests for bundled audio clips can reveal phrase indices to the host.

Gesture covers a limited vocabulary. Use it under supervision and verify the message before sharing. Use a qualified interpreter for high-stakes communication. Real-world accuracy with new signers, accessibility with screen readers and hosted performance remain open evaluation tasks.

## Acknowledgements and licensing

The classifier uses [SignSpeak V2 data](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset). Learning resources link to the [Pakistan Sign Language dictionary](https://psl.org.pk/dictionary). See [attribution and licensing notices](NOTICES.md) for the data, models, fonts, artwork, software and services. No separate open-source license is granted for Gesture’s original code or artwork.
