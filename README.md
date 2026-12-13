# GitNook Desktop

Client Git visuel pour **macOS** (Dock + barre de menus), inspiré de GitButler avec icônes **Lucide**, commits IA par modèle léger et synchronisation multi-remotes.

## Aperçu

**Mode sombre (Changements, Diff & Multi-remotes)**

![GitNook Desktop Dark](https://raw.githubusercontent.com/JessicaMalle/gitnook-desktop/main/docs/screenshots/desktop-dark.png)

**Mode clair (Historique & Commits)**

![GitNook Desktop Light](https://raw.githubusercontent.com/JessicaMalle/gitnook-desktop/main/docs/screenshots/desktop-light.png)

## Écosystème GitNook

- **Serveur auto-hébergé** : [JessicaMalle/gitnook](https://github.com/JessicaMalle/gitnook) — *« Not GitHub, just enough. »* (binaire Rust + SQLite + SSH + Docker).
- **Client Desktop** : ce dépôt — gère tes diffs, historique, commits IA et pousse vers GitHub + ton instance GitNook en un clic.

## Fonctionnalités

- **Commit IA en 1 clic** : analyse `git status` & `git diff`, découpe en plusieurs commits logiques si besoin, et force systématiquement le modèle le plus léger disponible (`agy`, `claude`, Gemini/Anthropic/OpenAI API).
- **Commit manuel** : rédaction du message + description et sélection fine des fichiers à commiter.
- **Multi-remotes (« Ceinture & Bretelles »)** : bouton **Push** avec cible mémorisée par projet (*Tout pousser* ou un remote précis), état `↑` / `↓` par remote, Fetch global et Pull.
- **Liaison GitNook en 1 clic** : configure l'URL de ton serveur GitNook + ton token HTTP (`gnp_...`) dans les Réglages pour créer/lier un dépôt sans jamais stocker le token dans `.git/config`.
- **Dock & Barre de menus macOS** : icône en haut de l'écran pour Commit IA / Push / ouvrir la fenêtre.

## Développement & Build

```bash
npm install

# Mode développement
npm run tauri dev

# Build bundle macOS (.app)
npm run tauri build -- --bundles app
```

## Contribuer & Partager

Les **issues** et **Pull Requests** sont les bienvenues !

Tu veux ajouter une fonctionnalité — par exemple un **nouveau provider IA** (par clé API, CLI ou modèle local comme Ollama/LM Studio) ? Fonce ! Je n'utilise évidemment pas tous les providers du monde et je ne peux donc pas tous les tester : si tu veux t'y coller et proposer une PR, c'est avec grand plaisir.

> Piste rapide pour ajouter un provider : [`src-tauri/src/ai.rs`](src-tauri/src/ai.rs) (backend) et [`src/components/SettingsModal.tsx`](src/components/SettingsModal.tsx) (réglages UI).

Et si le projet te plaît, n'hésite pas à **partager [GitNook](https://github.com/JessicaMalle/gitnook) et GitNook Desktop** autour de toi ou à laisser une ⭐ ! ✨

