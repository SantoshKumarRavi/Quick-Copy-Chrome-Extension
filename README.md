# Quick Copy Vault

A local-first Chrome side panel for reusable text snippets. Save any name and value, search by text or voice, and copy a value with one click.

## Features

- Add, edit, delete, and search reusable entries.
- Switch between light and dark mode from the top bar; your choice is saved locally.
- Create and delete tags from the top menu, assign one saved tag to each entry, and filter by several tags at once. Tags are included in local storage and backups.
- Open Voice notes from the top menu to transcribe speech locally, then copy or clear the text without changing search.
- Use separate Backup items and Restore from file actions in the top menu. Backups download as JSON; restore opens a file picker and imports the selected backup.
- Copy values with one click; multiline text is supported.
- Hover over a preview to see the full value without opening it.
- Drag any part of an item card to place it anywhere in the list. Copy and menu buttons remain clickable. The list scrolls when you drag near its edges, and the reorder is animated and saved locally.
- Use the three-dot menu to edit or delete an item.
- Use continuous voice search; recognized words append to the current query until you stop listening.
- Export and restore entries as JSON.
- Store entries in the current Chrome profile. There is no app server or database.

## Project structure

```text
src/
  domain/        Entry types, validation, and creation
  repositories/  Chrome local-storage adapter
  services/      Entry, search, clipboard, backup, and voice behavior
  ui/            Typed views and event coordination
  app.ts         Application composition root
  service-worker.ts
scripts/build.mjs
scripts/generate-icons.py
tests/
```

The project uses strict TypeScript and native browser APIs. Repository and service boundaries keep storage, searching, clipboard access, backups, and voice recognition independently replaceable without adding a backend.

## Build and install

The free edition supports up to 50 saved items. See the [launch guide](docs/launch.md) for Polar checkout, license activation configuration, and packaging.

```sh
npm install
npm run typecheck
npm test
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `dist/` folder. Click the extension toolbar icon to open its side panel.

Chrome 116 or newer is required for the side panel. On-device voice search requires Chrome 139 or newer and may download a language pack the first time it is used. It keeps listening across pauses and appends speech to the current query until the microphone button is clicked again. Chrome asks for microphone access only after the user starts voice search. Audio processing is local; the extension does not fall back to a remote speech service.

The extension icon PNGs are included in `icons/`. To regenerate them from the source script, install the optional Pillow dependency with `python -m pip install -r requirements-icons.txt`, then run `python scripts/generate-icons.py`.

### Updating an existing install

Build the project again, then reload the extension in `chrome://extensions`. If the currently installed extension points to a different folder than `dist/`, export a JSON backup first. Chrome stores entries per extension ID, so restore the backup if the new folder appears as a separate extension.

## Local data and backups

Entries use `chrome.storage.local` in the active Chrome profile. They do not sync to another profile or device. Use **Backup / restore** to move them. The included reference information is not preloaded; entries are user-managed.
