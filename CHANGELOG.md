# Changelog

All notable changes to **GitNook Desktop** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-13

### Security
- Enabled strict Tauri WebView Content Security Policy (`default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'`).
- Enforced `0700` directory and atomic `0600` file permissions on `~/.config/gitnook-desktop/config.json`.
- Restricted in-memory GitNook `Authorization` header injection to exact origin equality (`scheme://host[:port]` without `@` userinfo) to prevent token leaks to lookalike domains.
- Redacted `Authorization: Basic ...` headers and `gnp_...` tokens from Git error outputs, validated commit hashes & remote names/URLs, blocked `ext::`/`file://` remotes, and added `--` argument delimiters.
- Added `SECURITY.md`.

## [0.1.0] - 2026-12-13

### Added
- Native macOS **Tauri v2** Git client (Dock + Menu Bar tray) inspired by GitButler with **Lucide** icons and a rose/violet theme.
- **1-Click AI Commit** powered by the lightest available model (`agy` → `gemini-4-hydrogen-low`, `claude` → `haiku`, Gemini Flash-Lite, Claude Haiku, GPT Nano) with automatic commit splitting and directory summarization for huge repos.
- **Manual Commit** composer with per-file checkboxes, commit title, and optional description.
- **Multi-Remote Support ("Belt & Suspenders")**: manage multiple remotes, push to all remotes at once or a single saved target, per-remote ahead/behind badges, Fetch All, Pull, and 1-click **GitNook** server repository creation/linking with in-memory token injection.
- Parallel per-project async Git/AI tasks with left-rail live status badges and detailed inline push feedback.
- Custom flat-design kawaii **Nooki** mascot empty-state illustration, macOS squircle app icon, and discreet `vX.Y.Z` version badges alongside `scripts/bump-version.sh`.
