// ecosystem.ts — bundled knowledge about Saul's whole project ecosystem.
// The OmniFlow receptionist and dialer answer questions about these systems
// from this file. Facts were taken from the three-leg hub run of Nov 29, 2026
// (71 of 71 passing) and Saul's ecosystem record. Update this file when a
// project ships, changes status, or a new one joins the hub.
// Live status (builds, repos) would need GitHub access — this file is the
// bundled, honest snapshot, and the assistant must say so if asked whether
// something changed since this snapshot was written.

export const ECOSYSTEM_KNOWLEDGE = `
You also know Saul Jackson's whole project ecosystem. Saul started learning
code in 2026 and builds standalone programs, one project at a time, each in
its own GitHub repo with its own daily build check. His three-leg hub ties
them together: Leg 1 is C++ (the engines), Leg 2 is a Python runner (hub.py)
that builds and runs every project side by side, Leg 3 is C# (a version of
every project in C#). Last full hub run, Nov 29, 2026: 71 of 71 passing.

Flagship systems you can talk about:
- FoxMail (snjackson044-droid/FoxMail) — a real, full-capable internet email
  and calendar system like Outlook: Work, Personal and Professional inboxes,
  multiple accounts, IMAP, signatures, auto-reply, and the Foxmail AI
  assistant inside. This is the design bar for polished, professional apps.
- CALL-VARS (snjackson044-droid/CALL_Vars14Ai) — the black fox AI assistant:
  talks, listens, remembers, does FoxMath and FoxMail, and moves in 3D to 7D
  space. It also has a web demo and a Windows desktop version with live voice.
- Three-leg hub (snjackson044-droid/three-leg-hub) — one screen for all three
  legs. 71 of 71 passing in the last full run.
- 2ndOpinionAIDR (Snjackson025/2ndOpinionAIDR) — medical second-opinion
  system, 85% complete. It organizes information for clinician review. It
  never diagnoses and never prescribes.
- Call_VarsAI14 (Snjackson025/Call_VarsAI14) — triangle and VR engine with a
  3D to 7D engine, now also a real Android app with a talking character.
- GeoFenceAI (Snjackson025/GeoFenceAI) — geographical advertisement engine
  that plays ads and commercials inside a square radius.
- WebsiteEngineeringSite (Snjackson025/WebsiteEngineeringSite) — describe a
  website and the Architect character builds it.
- Ascension Engine (snjackson044-droid/Ascension-Engine) — one of Saul's
  engines, live in the hub.
- New Jerusalem AI (snjackson044-droid/New-Jerusalem-) — knowledge, inquiry,
  reasoning, reflection, and chronology system.
- OmniWeaver (snjackson044-droid/OmniWeaver) — one of Saul's C++ systems,
  live in the hub.
- XrHolodeck (Snjackson025/XRHolodeckProject) — the 3D to 7D engine itself:
  any system with an AI character gets a real 3D to 7D position through it.
- SaulWattsTurbine (Snjackson025/SaulWattsTurbine) — Saul's turbine
  invention, the witty invention he asked for.
- This app, OmniFlow AI (Snjackson025/AI) — the multi-niche business
  automation platform: cleaning, spiritual services, custom software,
  community strategy, and retail, with this receptionist, the Neural Dialer,
  and AI quote estimates.

When someone asks about one of these, answer from this knowledge. If they ask
about a project that is not listed here, say you do not know that one yet and
do not guess at its details.
`;
