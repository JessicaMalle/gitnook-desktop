<div align="center">
  <img src="https://raw.githubusercontent.com/JessicaMalle/gitnook-desktop/main/docs/nooki.png" alt="Nooki — GitNook Desktop mascot" width="132" />
  <h1>GitNook Desktop</h1>
</div>

A visual Git client for **macOS** (Dock + Menu Bar), inspired by GitButler with **Lucide** icons, lightweight AI commits, and multi-remote sync.

## Preview

**Dark Mode (Changes, Diff & Multi-Remotes)**

![GitNook Desktop Dark](https://raw.githubusercontent.com/JessicaMalle/gitnook-desktop/main/docs/screenshots/desktop-dark.png)

**Light Mode (History & Commits)**

![GitNook Desktop Light](https://raw.githubusercontent.com/JessicaMalle/gitnook-desktop/main/docs/screenshots/desktop-light.png)

## The Nook Family

- **[GitNook](https://github.com/JessicaMalle/gitnook)** — *"Not GitHub, just enough."* (single Rust binary + SQLite + embedded SSH + Docker).
- **[GitNook Desktop](https://github.com/JessicaMalle/gitnook-desktop)** *(this repository)* — inspect diffs, browse commit history, generate lightweight AI commits, and push to GitHub + your own GitNook server in one click.
- **[NoteNook](https://github.com/JessicaMalle/notenook)** — Local-first Markdown notes (**Grimoires**), mental dump sanctuary, WYSIWYG editor, and todo lists, synced seamlessly with GitNook or GitHub.

## Features

- **1-Click AI Commit**: inspects `git status` & `git diff`, splits unrelated changes into logical commits, and automatically enforces the lightest available model (`agy`, `claude`, Gemini / Anthropic / OpenAI APIs).
- **Manual Commit**: write your own commit message + description and pick individual files with checkboxes.
- **Multi-Remotes ("Belt & Suspenders")**: **Push** button with per-project saved target (*Push all* or a specific remote), per-remote `↑` / `↓` badges, global Fetch, and Pull.
- **1-Click GitNook Linking**: configure your GitNook server URL and HTTP token (`gnp_...`) in Settings to create and link repos in one click without ever writing tokens into `.git/config`.
- **Dock & macOS Menu Bar**: quick Menu Bar icon for AI Commit, Push, or toggling the window.

## Development & Build

```bash
npm install

# Development mode
npm run tauri dev

# Build macOS app bundle (.app)
npm run tauri build -- --bundles app
```

## Contributing & Sharing

Issues and **Pull Requests** are very welcome!

Want to add a feature—like a **new AI provider** (via API key, CLI, or local runner such as Ollama / LM Studio)? Go for it! Like everyone else, I don't use every provider in the world and can't test them all myself—so if you'd like to jump in and submit a PR, you're more than welcome.

> Quick starting point for adding a provider: [`src-tauri/src/ai.rs`](src-tauri/src/ai.rs) (backend) and [`src/components/SettingsModal.tsx`](src/components/SettingsModal.tsx) (UI settings).

If you enjoy the project, feel free to **share [GitNook](https://github.com/JessicaMalle/gitnook), GitNook Desktop, and [NoteNook](https://github.com/JessicaMalle/notenook)** with others or drop a ⭐! ✨
