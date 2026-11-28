<div align="center">

<img src="docs/media/title.jpg" alt="Memory Palace — step inside your knowledge" width="100%" />

# Memory Palace

**Step inside your knowledge.** A voice-first 3D learning world where every subject is an island, every concept is a room, and a **GPT-Live** tutor explains, navigates and builds the world while you talk.

`Track 3 — Best Use of Conversational GPT Live` · OpenAI Hackathon 2026

**[▶ Try it](#-try-it)** · **[🎬 Demo video](#-demo-video)** · **[How GPT-Live is used](#-how-gpt-live-is-used)**

</div>

---

## 💡 Why

We study in flat notes, and we forget them.

The *memory palace* (method of loci) is one of the oldest and best-studied memory techniques: you remember things better when you place them in places. Memory champions use it, and Sherlock Holmes made it famous. Building one in your head, though, is hard.

**Memory Palace builds it with you, out loud.** You talk to a tutor. It answers in real time, lets you interrupt, and turns each explanation into a place you can revisit. As you learn, your palace grows.

## ✨ What it is

| | |
|---|---|
| <img src="docs/media/hero.jpg" width="100%"/> | **A world of floating islands.** Each subject is a palace on its own island. Palaces grow visibly as you add and finish rooms. |
| <img src="docs/media/palace.jpg" width="100%"/> | **Voice navigation.** *"Take me to Mathematics."* The camera flies there while the tutor answers. The rooms (concepts) wait as glowing stepping stones. |
| <img src="docs/media/room.jpg" width="100%"/> | **Lessons that build themselves.** *"Let's learn multiplication."* The tutor puts baskets and apples in front of you as it speaks. Interrupt with *"Wait, show me only two baskets"* and it changes course mid-explanation. |
| <img src="docs/media/snowy.jpg" width="100%"/> | **Build your world by voice.** *"Create a snowy Biology island with a windmill."* *"Decorate it with trees and a fountain."* |

<div align="center">
<img src="docs/media/voice-builds-island.gif" alt="A real GPT-Live session creating a snowy island by voice" width="80%"/>
<br/><sub>Unedited capture of a real GPT-Live session: the island is created by voice.</sub>
</div>

### And on your phone: Live AR Classroom

<img src="docs/media/ar-phone.jpg" align="right" width="200"/>

Scan a QR code on your phone and the tutor builds the lesson **in your real room**, anchored in space (world tracking, 6DoF). In this example it is a neural network, layer by layer, and you can walk around it. A spectator mode mirrors the phone's AR view back to the laptop for presenting.

<br clear="right"/>

## 🗣 Just talk

Things you can say (the tutor understands free speech; these are only examples):

- *"Take me to Physics."* · *"Go back outside."* · *"Where did we learn about exponential growth?"*
- *"Explain the difference between lists and dictionaries."* · *"Why do objects fall?"* · *"What if there was no gravity?"*
- *"Show me another example."* · *"Wait, simpler please."*
- *"Save this as a new room."* · *"Create a volcanic History island."* · *"Give me a tour of my world."* · *"Make it night."*

## 🧠 How GPT-Live is used

GPT-Live is the core of the app, not a chatbot with speech added on top. The voice model `gpt-live-1.1` holds a full-duplex conversation: it listens while it speaks and you can barge in. It delegates every action to a backend model through **Responses delegation**, using **39 validated function tools**.

```mermaid
flowchart LR
  U((Learner<br/>voice)) <-- WebRTC audio --> L[GPT-Live<br/>gpt-live-1.1]
  L -- delegation --> D[gpt-5.6-terra<br/>+ 39 tools]
  D -- tool calls --> R{Tool router<br/>Zod-validated}
  R -- navigation / world --> S[(App state<br/>palaces · rooms)]
  R -- scene commands --> E[3D engine<br/>React Three Fiber]
  S --> E
  E -- "what is on screen" --> L
```

- **The model never writes code.** It calls typed tools such as `select_palace`, `create_room`, `build_model`, `spawn_model`, `build_diagram`, `launch`, `camera` and `customize_palace`. Every call is validated against shared Zod contracts. Errors come back as structured results (e.g. *not found, did you mean…*), so the model can recover.
- **Creative freedom without hardcoding:**
  - The tutor can compose new 3D models from parts and generators (helix, molecule, tree, grid, radial…).
  - It can search **1,105 CC0 models** (animals, people, space, vehicles…) and plot real functions.
  - It can draw arrows, connections and auto-laid-out diagrams, animate anything with keyframes, and run **real physics** (Rapier: gravity, launches, pendulums).
- **Spatial safety:**
  - Placement is relative ("left of", "on top of"), with collision avoidance against other objects, furniture and the guide.
  - Arrows and links are defined by endpoints, so they always point the right way.
- **Built for the voice:** the camera flies while the tutor is already answering. Interruptions cancel queued visuals. The tutor always gets a compact description of what is on screen.

## 🎬 Demo video

The pitch video is made from **real recordings**: an unscripted GPT-Live session driven by spoken prompts, plus the AR classroom on a phone. Ask the team for the file, or see the latest GitHub Release.

## 🚀 Try it

**Hosted:** deployment to ChatGPT Sites is in progress. The URL will be added here.

**Locally** (Node ≥ 20.19):

```bash
npm install
cp .env.example .env          # add OPENAI_API_KEY
npm run dev                   # http://localhost:5173  (API on :8787)
```

- Open `http://localhost:5173/?voice=live`, press **Start talking** and speak.
- Without a key, the app runs a clearly labelled **mock agent** that understands scripted phrases (for offline rehearsal only).
- AR classroom: open `http://localhost:5173/ar-classroom` and scan the QR code with a phone. Phones need HTTPS: set `VITE_DEV_HTTPS=1`.

## 🛠 Built with

React 19 · Vite 8 · React Three Fiber 9 · drei · three.js · postprocessing (N8AO, bloom, DOF) · Rapier physics · Fastify · Zod 4 · TypeScript 7 · Vitest. Uses OpenAI GPT-Live (`gpt-live-1.1`) with Responses delegation (`gpt-5.6-terra`) and 8th Wall SLAM for AR.

```
packages/shared        typed contracts (Zod): world, palaces, rooms, scene & navigation commands
packages/voice-agent   GPT-Live WebRTC adapter, tools, tutor prompts, offline mock
packages/scene-engine  the 3D world: islands, growing palaces, rooms, creative builder, physics
packages/ar-engine     AR scene state & tools (Live AR Classroom)
apps/web               app shell, navigation state, mobile UI, AR classroom pages
apps/server            GPT-Live session broker (API key stays on the server), rate limiting
```

## 👥 Team

| | |
|---|---|
| **Andrés** | AI & voice: GPT-Live integration, tutor behaviour, Live AR Classroom |
| **Samuel** | 3D engine: floating-island world, growing palaces, creative builder, physics, visuals |
| **Zihao** | Frontend & integration: app shell, navigation, mobile UX, persistence, reliability |

## 📌 Notes

- **Honesty:** the hosted app and the video use real GPT-Live. The offline mock is always labelled *MOCK AGENT*.
- **Audience:** built for students (13+). It is not aimed at young children.
- **Assets:**
  - All 3D models and HDRIs are CC0 (Kenney, KayKit, Quaternius, Poly Haven); see [`apps/web/public/assets/LICENSES.md`](apps/web/public/assets/LICENSES.md).
  - The 8th Wall engine is used under its XR Engine License (non-commercial).
- **Developer docs:** [architecture](docs/ARCHITECTURE.md), [API contracts](docs/API_CONTRACTS.md), [deployment](docs/DEPLOYMENT.md), [AR classroom](docs/experimental/LIVE_AR_CLASSROOM.md), plus per-developer guides in [`docs/`](docs/).
