# Gesture

**Your hands. Your voice.** · میرے اشارے، میری آواز

Gesture helps Pakistan Sign Language (PSL) signers share short messages with people who may not know PSL. Sign on camera, check the recognized signs and approve a message in English or Urdu before playing it aloud.

![Gesture welcome screen showing the hand and Start Signing control](docs/gesture.png)

## At a reception desk

A signer and a receptionist may have no shared language. The signer can use **Hello → Need → Help**, correct any misread signs and decide whether a first-person request expresses their intent. The receptionist can read the message in full screen or hear it spoken.

This Pakistan-first pilot for the Pak Angels Generative & Agentic AI Cohort 12 Midterm Hackathon addresses a barrier to social inclusion under [SDG 10, Target 10.2](https://sdgs.un.org/goals/goal10). Listener comprehension, time saved and independent use still need evaluation with Deaf PSL signers.

## Using Gesture

1. Open **Learn PSL** for 40 sign entries, mirrored landmark examples and dictionary video links.
2. Select **Start Signing** and allow camera access when prompted. Wait for the ready cue. Sign one word at a time, lowering both hands for roughly a second between signs.
3. Review up to 20 signs. Remove mistakes and repeat them. Select **Finish signing**, then **Compose message**.
4. Check each proposed meaning and any signs left out. Confirm only if the wording fits. Edit your signs or choose another suggestion without another API request. If composition fails, the original signs remain available for editing and manual retry.
5. Choose text and audio languages independently. Check both translations, select **Approve message** and then **Play**.

V1 uses a live camera and a limited vocabulary. It cannot interpret unrestricted PSL, replace a qualified interpreter or reliably handle urgent situations.

## Architecture

```mermaid
flowchart TD
  Camera[Camera with permission] --> Preview[Native browser preview]
  Camera --> MP[MediaPipe Holistic]
  MP --> Features[Segment signs and extract temporal features]
  Features --> Model[ONNX Runtime Web classifier]
  Model --> Review[Reject uncertain signs and review sequence]
  Review -->|Reviewed IDs| API[Netlify composition function]
  API --> RAG[Retrieve PSL meanings and evidence]
  RAG --> Groq[Groq GPT-OSS 120B]
  Groq --> Check[Validate bilingual candidates]
  Check -->|One bounded repair| Groq
  Check -->|Grounded| Choice[Choose or clarify meaning]
  API -->|Unavailable| Local[Original signs and retry]
  Check -->|No valid wording| Local
  Local --> Review
  Choice -->|Edit| Review
  Choice --> Approval[Review text and approve]
  Approval -->|Play| Device[Local voice or available clips]
  Approval -->|Urdu Play if configured| Sarah[ElevenLabs Sarah]
```

**Recognition.** React and TypeScript keep the preview separate from tracking. A worker handles one frame at a time where supported. Six temporal bins summarize shape, movement and hand presence. A kernel ridge classifier runs locally with calibrated rejection checks and single-hand normalization.

**Generation.** The server retrieves each relevant PSL meaning once and keeps the order of all sign occurrences. Groq GPT-OSS 120B uses medium reasoning and returns only bilingual wording. Gesture matches English and Urdu to the same supported meaning, checks subjects and negation, and records which signs are explicit, proposed or unresolved. The browser verifies this mapping again. One composition can offer up to three distinct suggestions. Inferred requests require confirmation. A failed check can receive one correction if time and quota allow.

**Access.** An original static hand appears first. Capable devices load the articulated WebGL2 hand in a worker with interactive lighting and landmarks. Decorative rendering stops as signing begins. Lighter rendering, reduced motion, high contrast, larger text, keyboard controls, skippable transitions and Urdu right-to-left layout are supported. Open `/?visual=c` for the stable fallback.

**Privacy and speech.** Video and landmarks stay in the browser. Leaving Signing, losing focus or switching off the camera stops capture. Compose sends reviewed IDs to the server and relevant context to Groq. English uses local device voices where available. Urdu Play can send approved Urdu to ElevenLabs for Sarah. Local Urdu prefers a Pakistani voice. Bundled clips cover known wording only. Clip requests can reveal phrase indices to the host. Pronunciation and availability vary.

## Evaluation

| Local check | Result |
| --- | --- |
| Supported archived webcam clips | 620 correct, 94 rejected and 2 wrong out of 716 |
| Unsupported webcam clips | 11 accepted out of 493 |
| Frozen recognition decisions | 1,209 of 1,209 unchanged |
| Unit and mocked regression tests | 90 passed |
| GPT-OSS 120B live check | One grounded suggestion from one request, 1,415 tokens |

The 86.6% recognition result covers 36 classes in a device-held-out archive. Signer identities were unavailable. Help, Need, Doctor and Hungry have no webcam examples in that evaluation. See [methodology and reproduction](FEASIBILITY.md).

## Run locally

Use Node.js 24, npm and a WebGL-enabled Chrome or Edge browser. The trained model is included.

```sh
npm ci
npm test
npm run dev
```

Open [Gesture locally](http://127.0.0.1:5180/). Camera access requires localhost or HTTPS. For cloud features, copy `.env.example` to a private `.env` if absent. Set `GROQ_API_KEY` for composition and `ELEVENLABS_API_KEY` for optional Urdu speech. Restart the server. Keep keys out of Git and client variables. Without a Groq key you can still review signs, but AI composition is unavailable. Without the optional speech key Gesture tries local playback.

## Netlify

Connect the GitHub repository to Netlify for continuous deployment from `main`. Use the repository root, Node.js 24, build command `npm run build`, publish directory `dist` and functions directory `netlify/functions`. See [netlify.toml](netlify.toml). Scope keys to production Functions only and keep them out of untrusted previews.

The functions declare `/api/compose` and `/api/speech` directly. Configured [per-IP limits](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/) are respectively 12 and 5 requests per minute. Keep provider caps enabled. Verify HTTPS permissions, headers, function routing and rate enforcement on the host.

## Next steps

Evaluate comprehension with Deaf PSL users, collect consented signer-separated test data, review Urdu phrasing and pronunciation with native speakers and test lower-powered phones before expanding vocabulary.

## Credits and licensing

The classifier and examples derive from [SignSpeak V2](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset). Demonstrations link to the [Pakistan Sign Language dictionary](https://psl.org.pk/dictionary). See [notices](NOTICES.md) for data, library, font, graphic and audio terms. No blanket open-source license is granted for the original application.
