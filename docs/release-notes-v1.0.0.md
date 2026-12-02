## Sahayak v1.0.0

A Chrome/Edge MV3 side-panel AI agent that reads, understands, sees, remembers and acts on the
page you are looking at — while you stay in control of every consequential step.

### Install

1. Download **`sahayak-v1.0.0.zip`** from the assets below and unzip it.
2. **Edge**: `edge://extensions` → enable **Developer mode** → **Load unpacked** → pick the unzipped
   folder. **Chrome**: same steps at `chrome://extensions`.
3. Open the side panel → **Settings** → paste your own Gemini API key → **Validate key**.

No API key is bundled with this release. Your key, profile, skills and preferences stay in
`chrome.storage.local` on your machine.

### What is in this release

- **Read** — article summaries (TL;DR, 5 key points, next steps), public YouTube summaries with
  chapter timestamps, English/Hinglish output.
- **Understand** — page chat grounded in the current page (it says *Not in page* when the answer is
  not there), right-click Explain / Translate / Draft reply, screenshot-and-ask for charts, diagrams
  and error messages.
- **See** — numbered element scanner, *Find It For Me* highlights the right element without clicking.
- **Act** — a one-step-at-a-time agent loop with Approve / Skip / Stop, dry-run mode, a step limit,
  a resumable action log and a red always-visible kill switch.
- **Remember** — a local profile that fills supported forms for you, plus one-click skills
  (exam notes, Hinglish explanations, polite replies, three-line summaries, form help, interview
  questions) with JSON export/import.
- **Stay safe** — banking, payment, checkout and login pages are refused before any AI request;
  password, OTP and card fields never reach the model; consequential buttons need a second
  confirmation; you can block your own domains.

### Verify the package

```bash
unzip sahayak-v1.0.0.zip -d sahayak
```

`sahayak/manifest.json` must sit at the root of the folder you load — that is what *Load unpacked*
expects.

Full notes: `CHANGELOG.md` · Setup guide: `README.md` · Landing page:
https://ashu-a11y-del.github.io/sahayak/
