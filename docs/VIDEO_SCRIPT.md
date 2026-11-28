# Video script and production plan (60 seconds)

Pitch video for Track 3 (Best Use of Conversational GPT Live). Product scenes are **real recordings**; AI and code are used only for the rest. Do not call Spatial view "AR": it has no camera feed or anchoring.

## Pitch

1. Problem: studying is flat notes you forget.
2. Idea: memory works better in places. Each subject is a building, each concept a room.
3. Proof: you drive it by voice and can interrupt the tutor mid-explanation (GPT-Live).
4. Vision: simple concepts become rooms; complex ones (an atom) float in **Spatial view**, where the phone's gyroscope lets you look around them.

## Script

| Scene | Time | Image | Voice (EN) |
|---|---|---|---|
| 1. Hook | 0-7 s | Flat grey notes, cut to colourful floating islands | "We study in flat notes... and forget them. What if knowledge was a place you could go back to?" |
| 2. Idea | 7-14 s | World view with one building per subject; camera enters one | "Memory Palace. Every subject is a building. Every concept is a room." |
| 3. Voice demo | 14-34 s | Phone screen, LIVE badge visible. Baskets, apples, `3 x 4 = 12` | Learner: "Take me to Mathematics." / "Let's learn multiplication." / tutor explains live / learner interrupts: "Wait, show me only two baskets." Scene rebuilds as `2 x 4 = 8`. Caption: "Real-time. Interruptible." |
| 4. It stays with you | 34-40 s | Mathematics building gains a room and a fountain | Learner: "Save this as a new room." / "Go back to the world." VO: "Every lesson becomes a room. Your knowledge grows into a place." |
| 5. Spatial view | 40-54 s | External camera, hand holding the phone; atom floats, view orbits as the phone turns | Learner: "Show me an atom." VO: "Simple ideas become rooms. Complex ones become something you can walk around. Turn your phone, and step inside an atom." |
| 6. Close | 54-60 s | Logo over the island world | "Memory Palace. Step inside your knowledge. Built on GPT-Live." |

## Production plan

| Piece | Method |
|---|---|
| Scenes 1 and 6, captions, titles | Code (Remotion) |
| Scene 2 | Real screen capture of the world view |
| Scenes 3 and 4 | Real GPT-Live session, screen recording, real audio |
| Scene 5 | Real device, external camera; needs the atom room |
| Voice-over (scenes 1, 2, 4, 5, 6) | TTS, voice `marin` |
| Music | Instrumental, 60 s, royalty-free or generated |
| Optional filler shot for the hook | AI video, generic footage only, never the app UI |

Remotion keeps text, timing and captions in the repo and re-renders with one command; recorded clips enter as `<OffthreadVideo>`. Target: 1920x1080, 30 fps, MP4 H.264, plus a no-music version.

### Order of work

1. Decide whether to build the atom room (nucleus, 2-3 orbiting electrons, labels). If not, scene 5 uses the gravity room in Spatial view and the atom is shown as a labelled "next" concept.
2. Generate voice-over from the script.
3. Record: scenes 3-4 in one GPT-Live session (several takes, mind the per-session cost); scene 2 on desktop; scene 5 on a real phone after testing the gyroscope.
4. Build the Remotion project (`video/`), one `Sequence` per scene.
5. Mix: duck music under voice, keep the real audio of scene 3.
6. Render, review as a team, adjust timing, export.

### Ownership

- Samuel: atom room; check scenes 2 and 5 look smooth.
- Andres: stable GPT-Live session for scenes 3-4.
- Zihao: Remotion project, captions, TTS, editing.

### Risks

- Live session fails on camera: retake. If no clean take exists, say the clip is a recorded session; never swap in the mock silently.
- Gyroscope untested on hardware: test before editing anything.
- No atom in time: use the gravity room as plan B.
- Robotic TTS: try two voices.

### Honesty rules for the video

- Show the LIVE badge for about 2 seconds; say "live" only for real GPT-Live audio.
- No promise of word-level sync between speech and visuals.
- Say "students" and "learners", not "children" (Sites policy, 13+).
