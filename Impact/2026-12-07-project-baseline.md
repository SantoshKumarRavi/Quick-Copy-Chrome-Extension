# Impact story: Local-first voice search and snippet retrieval

- **Date recorded:** 2026-12-07
- **Project / area:** Quick Copy Vault Chrome side panel
- **Status:** Evidence reviewed; business impact and usage metrics need user data

## Core problem

The extension addresses the friction of repeatedly finding and re-entering reusable text snippets. The README describes saving named values, searching by text or voice, and copying a value with one click. The exact user population, prior workflow, and business cost of that friction are not measured in the repository.

## Solution and how it was built

The app stores entries in the active Chrome profile using `chrome.storage.local`, then filters entries with deterministic text matching. Voice search and voice notes use Chrome's on-device `SpeechRecognition` API, set `processLocally = true`, request/install the local language pack when available, and keep capture active across pauses until stopped. The voice service forwards recognized text into the existing search/transcription flow; it does not send text to an LLM or backend.

Entry content is trimmed and length-limited before save/import. Search is a separate service; storage, search, clipboard, backup, and UI are separated into services/repositories/controller code. These boundaries keep browser-facing behaviors distinct and testable.

## Guardrails and quality controls

- **Implemented:** Entry names and values are required and capped at 80 and 12,000 characters; tags are normalized and capped. Backup parsing validates shape, rejects empty entries and backups above 5,000 entries. Microphone access begins only when the user starts voice capture. Voice recognition is explicitly local and has no remote fallback. Users can stop capture; pending results can be discarded.
- **AI-specific guardrails:** Not applicable to the inspected implementation: no LLM/model API, prompt, or generated answer path was found. Local speech recognition is a browser speech capability, not evidence of an LLM feature or custom AI safety layer.
- **Limit:** These controls do not establish a security audit or prove all browser/API failure cases are covered.

## Evaluation and regression testing

- **Existing checks:** `tests/search.test.mjs` covers case-insensitive text matching, multiline values, misses, and appending voice transcripts. `tests/voice-search.test.mjs` uses a mocked recognizer to assert local continuous mode, transcript accumulation, restart after an unexpected end, and stop behavior. `tests/entry-service.test.mjs` covers CRUD, duplicate import handling, ordering, and persistence through a memory repository. `tests/backup-service.test.mjs` covers backup round-trip, legacy arrays, malformed data, and oversized input.
- **Model/prompt evals:** Not applicable based on the inspected source: there are no prompts or LLM calls, so prompt-change regression evals have no target here.
- **Gaps:** The inspected test suite is deterministic and mock-based; it does not measure recognition quality across accents/noisy environments or verify real Chrome on-device model behavior. No production telemetry, user study, or explicit AI evaluation dataset is present. The browser harness exists, but its presence alone does not establish that it was executed.

## Impact

- **Verified outcome:** The code and tests demonstrate a local-first workflow for saving reusable snippets, finding them through text or voice input, and copying them. The README states there is no app server or database and that entries remain in the active Chrome profile.
- **Business/user metrics:** Not measured in the repository. No evidence was found for active users, time saved, task completion rate, search/recognition accuracy, or adoption. Collect a baseline and a defined observation period before quantifying impact.

## Interview answer

“People using the extension needed a faster way to retrieve reusable text without repeatedly searching for or retyping it. I built a Chrome side panel that stores snippets in the local profile and supports deterministic text search, on-device voice search, and one-click copy. I kept storage, search, backup, and voice behavior in separate services, validated entry and backup data, and required voice recognition to run locally with no remote fallback. Regression coverage uses mocked browser APIs and unit tests for search, transcript accumulation, persistence, and invalid backups. The verified result is the implemented and tested workflow; usage and time-saved impact have not yet been measured. This project has no LLM prompts, so prompt evals are not applicable.”

## Resume draft

- Built a local-first Chrome extension for reusable snippet storage and retrieval, combining deterministic text search, on-device voice input, and one-click copy with validation and regression tests for core workflows.

## Unknowns to confirm

- Who used this extension and how often? Can Chrome Web Store or private-use data establish adoption?
- What was the old retrieval/re-entry workflow, and how long did it take?
- Did you personally implement the voice-search flow, the local-only constraint, the test suite, or all of them? Confirm role before using “I built” in a resume/interview claim.
- Was the browser harness or any real-Chrome manual check run? If so, record browser version, scenarios, and outcome.
- Were any user feedback, task completion, time-saved, or transcription-quality measurements collected outside this repository?

## Evidence reviewed

- `README.md` — product capabilities, local storage, no app server/database, on-device speech support and no remote fallback.
- `src/services/VoiceSearchService.ts` — availability/install flow, `processLocally = true`, continuous recognition, stop/discard/error behavior.
- `src/services/SearchService.ts` — deterministic filtering/ranking and transcript append behavior.
- `src/domain/Entry.ts`, `src/services/EntryService.ts`, `src/services/BackupService.ts` — validation, normalization, size/count limits, and backup parsing.
- `src/app.ts` — app composition uses entry, search, clipboard, backup, and tag services.
- `tests/voice-search.test.mjs`, `tests/search.test.mjs`, `tests/entry-service.test.mjs`, `tests/backup-service.test.mjs` — named deterministic regression scenarios.
