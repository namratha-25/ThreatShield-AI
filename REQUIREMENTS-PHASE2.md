# Phase-2 Requirements Document

AI-Alchemists · HWA26-UHDW

- **Team:** AI-Alchemists (HWA26-UHDW)
- **Project:** ThreatShield-AI
- **Seat:** Team No. 145 · Seat 147 · Hall 4.2
- **Team size:** 5 members

## What you already have

Phase-1 idea (from the abstract): An AI cybersecurity platform for security, cybercrime investigation and public awareness.

## Your Phase-2 goal

Make ThreatShield focused: threat detection, investigation assistance and awareness.

## Requirements

| # | Requirement | Points | Checked in |
|---|---|---|---|
| R1 | Threat detection | 10 | MC-2 |
| R2 | Investigation assistant | 9 | MC-2 |
| R3 | Awareness module | 7 | MC-3 |
| R4 | Role-based access and protection of evidence | 7 | MC-3 |
| R5 | Telugu and Hindi support and accessible web app for citizens and police | 5 | MC-4 |
| NFR | Performance, automated tests and one-command setup | 4 | MC-4 |
| | **Total** | **42** | |

## R1: Threat detection (10 points, MC-2)

Detect malicious links, files and messages. It is the core of your Phase-2 build, checked in MC-2 against the four checks below.

Done when:

- URLs, files (by hash) and messages are scanned.
- The team's classifier reaches F1 ≥ 0.85 on a labelled set.
- Results are enriched with threat-intel data.
- A verdict with reasons appears in under 3 seconds.

Show in demo: Scan three types of items.

Suggested tools: scikit-learn, APIs.

## R2: Investigation assistant (9 points, MC-2)

Help investigators connect the dots. It must use a real method with a measured result, checked in MC-2 against the four checks below.

Done when:

- Cases are created with evidence uploads.
- Phones, UPI IDs and URLs are extracted with ≥ 85% accuracy on 20 sample texts.
- A link-analysis graph shows shared entities across cases.
- A case report exports to PDF.

Show in demo: Create a case and show its graph.

Suggested tools: spaCy, NetworkX.

## R3: Awareness module (7 points, MC-3)

Educate citizens. It must work end to end with real data or devices, checked in MC-3 against the four checks below.

Done when:

- Quizzes and scam simulations in Telugu and English.
- Scores and progress are tracked per user.
- Weekly alerts about new scams are pushed to subscribers.
- At least 20 quiz questions with explanations.

Show in demo: Take a quiz.

Suggested tools: React.

## R4: Role-based access and protection of evidence (7 points, MC-3)

Secure the system so that only the right people can see and change data. Add roles, validation, rate limiting and an audit trail suited to evidence.

Done when:

- Login with at least these roles: citizen, investigator, admin; each API/action checks the role and returns 403 for a wrong role.
- All inputs are validated and the main endpoints are rate-limited (return 429 when exceeded); errors never crash the app.
- Evidence are protected: passwords hashed, secrets only in .env, sensitive fields not exposed in API responses or logs.
- Critical actions are written to an audit log with user, time and action, viewable by the admin role.

Show in demo: Log in as two different roles and show what each can and cannot do; trigger the rate limit; show the audit log entry for a critical action.

Suggested tools: JWT/session auth or Firebase Auth, bcrypt, express-rate-limit / slowapi, a simple audit table.

## R5: Telugu and Hindi support and accessible web app for citizens and police (5 points, MC-4)

Make the web app usable by citizens and police who prefer Telugu and Hindi or use small phones. Add translations, voice output, mobile layout and a short onboarding.

Done when:

- All web app screens are available in English, Telugu and Hindi with a language switch; no hard-coded English on the main screens.
- The key result/alert is read aloud (text-to-speech) in the selected language for citizens and police with low literacy.
- The web app works on a 360 px wide phone screen without horizontal scrolling and passes a Lighthouse/Accessibility Scanner check (score ≥ 90 or no critical issues).
- A first-run onboarding of at most 5 steps explains the main flow and can be replayed.

Show in demo: Switch to Telugu, run the main flow and let it speak; open on a phone-width screen; replay onboarding.

Suggested tools: i18next / Android string resources, Web Speech API or Android TextToSpeech (te-IN, hi-IN), Lighthouse / Accessibility Scanner.

## NFR: Performance, automated tests and one-command setup (4 points, MC-4)

Prove the system is fast enough, tested and easy for anyone to run. Measure performance, add tests and package the project.

Done when:

- Scan under 3 seconds.
- Automated tests cover the new Phase-2 code (coverage ≥ 60% of the main backend/logic) and run with one command.
- At least one end-to-end or integration test walks through the main user flow.
- One-command setup (docker compose up or a start script) and a README with run steps, environment variables and test commands.
