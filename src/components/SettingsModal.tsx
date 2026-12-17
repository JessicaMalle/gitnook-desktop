import { useEffect, useRef, useState } from "react";
import { Check, Cpu, Github, Globe, ImagePlus, Loader2, Palette, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { api } from "../api";
import type { AiProvider, AppConfig, CliAvailability, GitHubLocalConfig } from "../types";
import { INITIALS_MODES, computeProjectInitials } from "../utils/initials";
import { getContrastForeground, getLucideIconById } from "../utils/projectIcons";

interface SettingsModalProps {
  open: boolean;
  config: AppConfig;
  cli: CliAvailability | null;
  version: string;
  projectIcons: Record<string, string>;
  onCustomizeProject: (id: string) => void;
  onPickProjectIcon: (id: string) => void;
  onResetProjectVisual: (id: string) => void;
  onClose: () => void;
  onSave: (next: AppConfig) => void;
}

export function SettingsModal({
  open,
  config,
  cli,
  version,
  projectIcons,
  onCustomizeProject,
  onPickProjectIcon,
  onResetProjectVisual,
  onClose,
  onSave,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const [draft, setDraft] = useState<AppConfig>(config);
  const [testingGn, setTestingGn] = useState(false);
  const [gnStatus, setGnStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [ghLocal, setGhLocal] = useState<GitHubLocalConfig | null>(null);
  const [detectingGh, setDetectingGh] = useState(false);
  const [testingGh, setTestingGh] = useState(false);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const refreshGithubDetection = async () => {
    setDetectingGh(true);
    try {
      const info = await api.detectGithubConfig();
      setGhLocal(info);
    } catch {
      setGhLocal(null);
    } finally {
      setDetectingGh(false);
    }
  };

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft({
        ...config,
        github: config.github ?? { username: "", token: "" },
      });
      setGnStatus(null);
      setGhStatus(null);
      void refreshGithubDetection();
    }
    wasOpenRef.current = open;
  }, [open, config]);

  useEffect(() => {
    setDraft((prev) => ({ ...prev, projects: config.projects }));
  }, [config.projects]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for WebKit/Safari where closedby="any" may not be supported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = e.target === dialog && isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const providers: Array<{
    id: AiProvider;
    title: string;
    lightest: string;
    ready: boolean;
    needsKey: boolean;
  }> = [
    {
      id: "agy",
      title: "Antigravity (agy)",
      lightest: cli?.agy_lightest_model ?? "gemini-4-hydrogen-low",
      ready: cli?.agy_available ?? true,
      needsKey: false,
    },
    {
      id: "claude",
      title: "Claude CLI",
      lightest: cli?.claude_lightest_model ?? "haiku",
      ready: cli?.claude_available ?? false,
      needsKey: false,
    },
    {
      id: "gemini_api",
      title: "Gemini API",
      lightest: cli?.gemini_lightest_model ?? "gemini-2.5-flash-lite",
      ready: true,
      needsKey: true,
    },
    {
      id: "anthropic_api",
      title: "Anthropic API",
      lightest: cli?.anthropic_lightest_model ?? "claude-haiku-4-5",
      ready: true,
      needsKey: true,
    },
    {
      id: "open_ai_api",
      title: "OpenAI API",
      lightest: cli?.openai_lightest_model ?? "gpt-4.1-nano",
      ready: true,
      needsKey: true,
    },
  ];

  const selectedMeta = providers.find((p) => p.id === draft.ai_provider) ?? providers[0];

  const handleTestGitNook = async () => {
    setTestingGn(true);
    setGnStatus(null);
    try {
      const info = await api.testGitnookConnection(draft.gitnook.url, draft.gitnook.token);
      setDraft((prev) => ({
        ...prev,
        gitnook: {
          ...prev.gitnook,
          username: info.username,
          ssh_host: info.ssh_host,
          ssh_port: info.ssh_port,
        },
      }));
      setGnStatus({
        ok: true,
        msg: `Connecté en tant que ${info.username} (SSH : ${info.ssh_host}:${info.ssh_port})`,
      });
    } catch (err) {
      setGnStatus({ ok: false, msg: String(err) });
    } finally {
      setTestingGn(false);
    }
  };

  const handleTestGitHub = async () => {
    const token = draft.github?.token ?? "";
    if (!token.trim()) return;
    setTestingGh(true);
    setGhStatus(null);
    try {
      const username = await api.testGithubConnection(token);
      setDraft((prev) => ({
        ...prev,
        github: {
          ...(prev.github ?? { username: "", token: "" }),
          username,
        },
      }));
      setGhStatus({ ok: true, msg: `Connecté à GitHub en tant que ${username}` });
    } catch (err) {
      setGhStatus({ ok: false, msg: String(err) });
    } finally {
      setTestingGh(false);
    }
  };

  return (
    <dialog ref={dialogRef} aria-labelledby="settings-title" onClose={onClose}>
      <div className="dialog-header">
        <h1 id="settings-title">
          <Cpu size={17} style={{ color: "var(--accent)" }} />
          Réglages GitNook Desktop
        </h1>
        <button type="button" className="icon-btn-sm" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body scroller">
        {/* Serveur GitNook */}
        <div className="section-card">
          <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <Globe size={15} style={{ color: "var(--accent-rose)" }} />
            Serveur GitNook (création & push auto par token en mémoire)
          </strong>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="field">
              <span className="field-label">URL du serveur</span>
              <input
                type="url"
                className="text-input"
                placeholder="https://git.example.com"
                value={draft.gitnook.url}
                onChange={(e) =>
                  setDraft({ ...draft, gitnook: { ...draft.gitnook, url: e.target.value } })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Token HTTP (gnp_...)</span>
              <input
                type="password"
                className="text-input"
                placeholder="gnp_..."
                value={draft.gitnook.token}
                onChange={(e) =>
                  setDraft({ ...draft, gitnook: { ...draft.gitnook, token: e.target.value } })
                }
              />
            </label>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={!draft.gitnook.url.trim() || !draft.gitnook.token.trim() || testingGn}
              onClick={() => void handleTestGitNook()}
            >
              {testingGn ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
              Tester la connexion
            </button>
            {draft.gitnook.username && (
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Compte : <strong>{draft.gitnook.username}</strong>
              </span>
            )}
          </div>
          {gnStatus && (
            <div
              style={{
                fontSize: 11.5,
                color: gnStatus.ok ? "var(--success)" : "var(--danger)",
              }}
            >
              {gnStatus.msg}
            </div>
          )}
        </div>

        {/* GitHub (détection auto + token optionnel) */}
        <div className="section-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <Github size={15} style={{ color: "var(--accent)" }} />
              GitHub (détection automatique locale)
            </strong>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "4px 8px", fontSize: 11.5 }}
              disabled={detectingGh}
              onClick={() => void refreshGithubDetection()}
            >
              {detectingGh ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
              Redétecter
            </button>
          </div>
          <div style={{ fontSize: 12, color: ghLocal?.authenticated ? "var(--success)" : "var(--text-muted)" }}>
            {detectingGh ? (
              "Détection de la configuration GitHub locale…"
            ) : ghLocal?.authenticated ? (
              <>
                Détecté via <strong>{ghLocal.source}</strong>
                {ghLocal.username ? (
                  <>
                    {" "}— compte <strong>@{ghLocal.username}</strong>
                  </>
                ) : null}{" "}
                ({ghLocal.preferred_protocol.toUpperCase()})
              </>
            ) : (
              <>
                Aucune session GitHub détectée automatiquement (<code>gh auth login</code> ou trousseau Git).
                Tu peux aussi renseigner un token personnel ci-dessous en secours.
              </>
            )}
          </div>
          <label className="field">
            <span className="field-label">Token GitHub optionnel (remplace la détection auto si renseigné)</span>
            <input
              type="password"
              className="text-input"
              placeholder="ghp_... ou github_pat_... (laisser vide pour utiliser gh CLI)"
              value={draft.github?.token ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  github: {
                    ...(draft.github ?? { username: "", token: "" }),
                    token: e.target.value,
                  },
                })
              }
            />
          </label>
          {(draft.github?.token ?? "").trim().length > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={testingGh}
                onClick={() => void handleTestGitHub()}
              >
                {testingGh ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
                Tester le token GitHub
              </button>
              {draft.github?.username && (
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  Compte : <strong>@{draft.github.username}</strong>
                </span>
              )}
            </div>
          )}
          {ghStatus && (
            <div
              style={{
                fontSize: 11.5,
                color: ghStatus.ok ? "var(--success)" : "var(--danger)",
              }}
            >
              {ghStatus.msg}
            </div>
          )}
        </div>

        {/* Moteur IA */}
        <div className="field">
          <span className="field-label">Moteur IA (modèle le plus léger forcé par défaut)</span>
          <div className="provider-grid">
            {providers.map((p) => {
              const selected = draft.ai_provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`provider-card ${selected ? "selected" : ""}`}
                  onClick={() => setDraft({ ...draft, ai_provider: p.id, ai_model: "" })}
                >
                  <div className="provider-title">
                    <span>{p.title}</span>
                    {selected && <Check size={14} style={{ color: "var(--accent)" }} />}
                  </div>
                  <div className="provider-sub">
                    Léger : <strong>{p.lightest}</strong>
                  </div>
                  {!p.needsKey && (
                    <div className="provider-sub">
                      {p.ready ? "CLI détecté" : "CLI absent du PATH"}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <label className="field">
          <span className="field-label">
            Modèle personnalisé (laisser vide pour forcer automatiquement{" "}
            <code>{selectedMeta.lightest}</code>)
          </span>
          <input
            type="text"
            className="text-input"
            placeholder={`Auto (plus léger : ${selectedMeta.lightest})`}
            value={draft.ai_model}
            onChange={(e) => setDraft({ ...draft, ai_model: e.target.value })}
          />
        </label>

        {selectedMeta.needsKey && (
          <label className="field">
            <span className="field-label">Clé API ({selectedMeta.title})</span>
            <input
              type="password"
              className="text-input"
              placeholder="Colle ta clé API ici…"
              value={draft.api_key}
              onChange={(e) => setDraft({ ...draft, api_key: e.target.value })}
            />
          </label>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label className="field">
            <span className="field-label">Langue des messages de commit</span>
            <select
              className="text-input"
              value={draft.commit_language}
              onChange={(e) => setDraft({ ...draft, commit_language: e.target.value })}
            >
              <option value="en">Anglais (Conventional Commits)</option>
              <option value="fr">Français (Conventional Commits)</option>
            </select>
          </label>

          <label className="field">
            <span className="field-label">Apparence</span>
            <select
              className="text-input"
              value={draft.theme}
              onChange={(e) =>
                setDraft({ ...draft, theme: e.target.value as AppConfig["theme"] })
              }
            >
              <option value="system">Système macOS</option>
              <option value="light">Clair (Lavande GitNook)</option>
              <option value="dark">Sombre (Velours)</option>
            </select>
          </label>
        </div>

        {/* Barre latérale & icônes des projets */}
        <div className="section-card">
          <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <Sparkles size={15} style={{ color: "var(--accent)" }} />
            Barre latérale & icônes des projets
          </strong>

          <div className="field">
            <span className="field-label">Mode d'initiales (lorsqu'aucune image n'est définie)</span>
            <div className="initials-mode-grid">
              {INITIALS_MODES.map((m) => {
                const selected = (draft.initials_mode ?? "smart") === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`provider-card ${selected ? "selected" : ""}`}
                    onClick={() => setDraft({ ...draft, initials_mode: m.id })}
                  >
                    <div className="provider-title">
                      <span>{m.label}</span>
                      {selected && <Check size={14} style={{ color: "var(--accent)" }} />}
                    </div>
                    <div className="provider-sub">{m.description}</div>
                    <div className="provider-sub" style={{ fontFamily: "ui-monospace, monospace" }}>
                      {m.example}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Couleurs & icônes des projets</span>
            <span className="provider-sub">
              Choisis une couleur, une icône de la bibliothèque ou une image locale (~/.config/gitnook-desktop/icons/).
            </span>
            {draft.projects.length === 0 ? (
              <div className="provider-sub">Aucun projet ajouté pour le moment.</div>
            ) : (
              <div className="project-icon-list">
                {draft.projects.map((proj) => {
                  const iconUrl = projectIcons[proj.id];
                  const LucideIcon = iconUrl ? null : getLucideIconById(proj.lucide_icon);
                  const previewInitials = computeProjectInitials(
                    proj.name,
                    draft.initials_mode ?? "smart",
                  );
                  const hasCustomVisual = Boolean(iconUrl || LucideIcon);
                  return (
                    <div key={proj.id} className="project-icon-row">
                      <div
                        className={`project-icon-preview ${iconUrl ? "has-icon" : ""}`}
                        style={{
                          backgroundColor: iconUrl ? "var(--bg-surface)" : proj.color,
                          color: iconUrl ? undefined : getContrastForeground(proj.color),
                        }}
                      >
                        {iconUrl ? (
                          <img src={iconUrl} alt="" className="rail-tile-img" draggable={false} />
                        ) : LucideIcon ? (
                          <LucideIcon size={16} strokeWidth={2.1} />
                        ) : (
                          previewInitials
                        )}
                      </div>
                      <div className="project-icon-meta">
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>{proj.name}</div>
                        <div className="provider-sub" title={proj.path}>
                          {proj.path}
                        </div>
                      </div>
                      <div className="project-icon-actions">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => onCustomizeProject(proj.id)}
                        >
                          <Palette size={13} />
                          Personnaliser
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          title="Choisir une image locale"
                          onClick={() => onPickProjectIcon(proj.id)}
                        >
                          <ImagePlus size={13} />
                          Image
                        </button>
                        {hasCustomVisual && (
                          <button
                            type="button"
                            className="btn-danger"
                            title="Revenir aux initiales"
                            aria-label={`Revenir aux initiales pour ${proj.name}`}
                            onClick={() => onResetProjectVisual(proj.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={draft.preview_before_commit}
            onChange={(e) =>
              setDraft({ ...draft, preview_before_commit: e.target.checked })
            }
          />
          <span>
            Afficher un aperçu du découpage avant de créer les commits (sinon commit direct en 1 clic)
          </span>
        </label>
      </div>

      <div className="dialog-footer">
        <span className="version-badge" style={{ marginRight: "auto" }}>
          GitNook Desktop v{version}
        </span>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Annuler
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            onSave(draft);
            onClose();
          }}
        >
          Enregistrer
        </button>
      </div>
    </dialog>
  );
}
