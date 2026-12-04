# Quick Copy Vault

A local-first Chrome side panel for reusable text snippets. Save any name and value, search by text or voice, and copy a value with one click.

## Features

- Add, edit, delete, and search reusable entries.
- Copy values with one click; multiline text is supported.
- Hover over a preview to see the full value without opening it.
- Use the three-dot menu for Edit and Delete.
- Use voice search with on-device speech recognition.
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
```

The project uses strict TypeScript and native browser APIs. Repository and service boundaries keep storage, searching, clipboard access, backups, and voice recognition independently replaceable without adding a backend.

## Build and install

```sh
npm install
npm run typecheck
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `dist/` folder. Click the extension toolbar icon to open its side panel.

Chrome 116 or newer is required for the side panel. On-device voice recognition requires a Chrome version that supports the local speech API and may download a language pack the first time it is used. The extension requests microphone access only after the user clicks the microphone button. Voice audio is required to be processed on-device; the code does not fall back to a remote speech service.

### Updating an existing install

Build the project again, then reload the extension in `chrome://extensions`. If the currently installed extension points to a different folder than `dist/`, export a JSON backup first. Chrome stores entries per extension ID, so restore the backup if the new folder appears as a separate extension.

## Local data and backups

Entries use `chrome.storage.local` in the active Chrome profile. They do not sync to another profile or device. Use **Backup / restore** to move them. The included reference information is not preloaded; entries are user-managed.
