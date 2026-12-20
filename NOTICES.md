# Gesture attribution and redistribution

## Local diagnostic fixture

[President George W. Bush takes the Oath of Office](https://commons.wikimedia.org/wiki/File:President_George_W._Bush_takes_the_Oath_of_Office.jpg), Susan Sterner, White House Photo Office, January 20, 2005. Courtesy of the George W. Bush Presidential Library and Museum, [National Archives ID 7369368](https://catalog.archives.gov/id/7369368). U.S. federal government work, public domain in the United States. Only the optional local tracker test reads a region containing a raised hand. This is neither training data nor a PSL demonstration.

## Mobile hand tracking

Gesture uses [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.5.0 and Google's [Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) float16 revision 1. The build includes the package license and notice in `/runtime/notices.txt`. The package notice describes possible usage metrics. Gesture's content security policy restricts connections to the same origin and local blobs. No external telemetry endpoint is enabled.

## Data and models

- [Dynamic Word-Level Pakistan Sign Language Dataset](https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset), Mohib Ullah Khan Sherwani and the SignSpeak team. The dataset card specifies [Apache 2.0](models/Apache-2.0.txt). Gesture selected and processed the V2 landmark sequences, trained the 40-output classifier, calculated its calibration and hand guard, and repacked 40 examples as float32 for mirrored playback. The exported ONNX weights, associated JSON and example file are included. The full archive is obtained separately. [Evaluation and reproduction](FEASIBILITY.md) describe the benchmark subset.
- [Pakistan Sign Language dictionary](https://psl.org.pk/dictionary) by Family Educational Services Foundation provides external reference demonstrations. Gesture links to the pages. The videos remain with their publishers.
- Groq hosts [OpenAI GPT-OSS 120B](https://console.groq.com/docs/model/openai/gpt-oss-120b) for bilingual composition. Gesture calls the service through a server function. No GPT-OSS weights or provider credentials are distributed here.

## Application assets and libraries

- The hand mesh and static image were rendered from Gesture's procedural geometry. See [mesh generator](scripts/sculpt-hand.mjs) and [poster renderer](scripts/render-poster.mjs). The [README screenshot](docs/gesture.png) shows the Gesture interface.
- [MediaPipe Holistic](https://www.npmjs.com/package/@mediapipe/holistic) and [MediaPipe Hands](https://www.npmjs.com/package/@mediapipe/hands) by Google, Apache 2.0. The asset build marks the modified scripts, adapts WebGL context binding, reuses preloaded model data and excludes binary model data from JavaScript imports in workers.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) by Microsoft, [MIT](models/onnxruntime-LICENSE.txt). See also the project's [third-party notices](https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt).
- React, React DOM and Scheduler use MIT terms. Lucide React includes ISC and MIT notices. Geist, Manrope and Noto Nastaliq Urdu use the SIL Open Font License 1.1. See [Geist license](public/fonts/geist-OFL.txt). The build includes applicable package license texts in `dist/runtime/notices.txt`, linked through About.
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng) via [Echogarden](https://github.com/echogarden-project/espeak-ng-emscripten) is a GPL-licensed build tool. The build synthesizes clips from the application vocabulary. The browser receives the clips only. No provider audio is included.

## Service terms

Cloud features require authorized provider accounts. [ElevenLabs publication terms](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) restrict free-plan output to noncommercial use and require attribution in the title of shared recordings. Include **elevenlabs.io** in that title when applicable. Check the applicable plan before sharing audio.

Third-party terms remain with their respective works. This repository does not grant a separate open-source license for original Gesture code or artwork.
