import { useEffect, useRef, useState } from "react";
import { Check, Cpu, Globe, Loader2, X } from "lucide-react";
import { api } from "../api";
import type { AiProvider, AppConfig, CliAvailability } from "../types";

interface SettingsModalProps {
  open: boolean;
  config: AppConfig;
  cli: CliAvailability | null;
  version: string;
  onClose: () => void;
  onSave: (next: AppConfig) => void;
}

export function SettingsModal({ open, config, cli, version, onClose, onSave }: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<AppConfig>(config);
  const [testingGn, setTestingGn] = useState(false);
  const [gnStatus, setGnStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    setDraft(config);
    setGnStatus(null);
  }, [config, open]);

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
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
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
