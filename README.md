# Gesture

Gesture helps Pakistan Sign Language (PSL) signers communicate short messages with people who do not know PSL. Sign one word at a time, review the recognized signs, then choose what to show or play aloud in English or Urdu.

**Sorry, sign recognition is currently available only on laptops and desktops. You can still explore PSL on mobile.**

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

### Supported vocabulary

Learn PSL includes all 40 entries. The classifier recognizes isolated signs. It cannot translate continuous conversation.

<details>
<summary>View all 40 signs in model order</summary>

Hello · Assalam-o-Alaikum · Help · Need · Water · Thank you · Goodbye · Excuse me · Good morning · Door · Fan · Tissue paper · Doctor · Bring · Well done · Don’t touch · We · Both · Umbrella · Bicycle · Mine · Hungry · Bed · Mobile phone · You · I have a complaint · Police car · Bridge · Sunglasses · Light bulb · Airplane · Bench · Have a good day · Absolutely · ATM · Shampoo · Shower · Also · Cupboard · Arrival

</details>

### How recognition works

On desktop, a browser worker runs MediaPipe Holistic on camera frames. Gesture groups hand landmarks into individual signs, then summarizes hand shape, movement and presence across six time intervals. ONNX Runtime Web scores the sequence locally. Confidence and quality checks can reject uncertain signs. Lower your hands between signs and remove any incorrect labels before composing.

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

## Generative AI Integration

### Groq — Contextual Language Generation

The server retrieves meanings and relationships from the PSL lexicon for the reviewed sign IDs. It preserves order and repetition while sharing definitions across occurrences. Groq runs GPT-OSS 120B with medium reasoning effort to propose up to three English and Urdu interpretations.

For example, **Water → Excuse me** may suggest “Excuse me, could I have some water?” or “معاف کیجیے، کیا مجھے پانی مل سکتا ہے؟” The request is an inference that needs signer confirmation. The server checks coverage, subjects, objects and negation in both languages before assigning evidence. The browser checks that mapping again. If verification fails, the signer can edit the original signs and retry.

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

Switching between suggestions does not call Groq again.

### ElevenLabs — Generative Speech Synthesis

When the signer approves a message and selects Urdu playback, the optional speech function sends the validated Urdu text to ElevenLabs. The Eleven v3 neural speech model generates audio using the Sarah voice.

If cloud speech is unavailable, Gesture looks for a local Pakistani Urdu voice, then another Urdu voice. English uses local voices with David or Zira as preferences where available. Bundled eSpeak NG clips can cover matching phrases. If no suitable audio exists, the text remains available.

## Engineering evaluation

| Check | Observed result |
| --- | --- |
| Vocabulary | 40 signs, with 36 represented in the archived webcam split |
| Supported webcam examples | 620/716 correct (86.6%), including rejections in the denominator |
| Unsupported webcam examples | 11/493 incorrectly accepted (2.2%) |
| Recognition regression | 1,209/1,209 decisions unchanged |
The archived split held out a device category. Signer identities were unavailable. These results do not measure live accuracy with new signers, mobile recognition or translation quality. See [evaluation methods and reproduction](FEASIBILITY.md).

## Getting started

Use Node.js 24, npm and a WebGL-capable browser. The trained classifier is included. Initial asset preparation downloads the pinned MediaPipe Hand Landmarker model and checks its SHA-256 digest.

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

### Deployment on Netlify

Use the repository root on `main`, Node.js 24, build command `npm run build`, publish directory `dist` and functions directory `netlify/functions`. Set keys for production Functions only. Keep them out of untrusted previews. Redeploy after changing values. The composition function logs status, timing, token counts and bounded error categories without message text or keys. Verify HTTPS camera access, both API routes and rate limits on the host. See [netlify.toml](netlify.toml).

## Privacy by Design and Responsible Use

**Camera and recognition.** Gesture never sends camera footage or landmarks to a server. Normal signing and automatic tracking checks do not record footage. Recording requires a separate action in diagnostics. Saving a clip creates a private file under your control. MediaPipe extracts hand landmarks locally, and ONNX Runtime Web classifies signs in your browser. The browser can cache public model files for faster repeat visits. Camera capture stops when you leave Signing, hide the tab or switch focus away from the browser window.

**Composition and speech.** When you select **Compose message**, Gesture sends the reviewed sign IDs to the server, which sends the sequence and relevant context to Groq. Optional cloud playback sends approved Urdu text to ElevenLabs. Requests for bundled audio clips can reveal phrase indices to the host.

Gesture covers a limited vocabulary. Use it under supervision and verify the message before sharing. Use a qualified interpreter for high-stakes communication. Real-world accuracy with new signers, accessibility with screen readers and hosted performance remain open evaluation tasks.

## Acknowledgements and licensing

Built for the Pak Angels Generative & Agentic AI Cohort 12 Midterm Hackathon. The classifier uses [SignSpeak V2 data](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset). Learning resources link to the [Pakistan Sign Language dictionary](https://psl.org.pk/dictionary). See [attribution and licensing notices](NOTICES.md) for the data, models, fonts, artwork, software and services. No separate open-source license is granted for Gesture’s original code or artwork.
