import { useEffect, useRef, useState } from "react";
import { Check, Github, Globe, Loader2, Pencil, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { api } from "../api";
import type { GitHubLocalConfig, GitNookServerConfig, RemoteInfo } from "../types";

interface RemotesModalProps {
  open: boolean;
  repoPath: string;
  repoName: string;
  remotes: RemoteInfo[];
  gitnook: GitNookServerConfig;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onOpenSettings: () => void;
  onNotify: (kind: "success" | "error", title: string, detail?: string) => void;
}

export function RemotesModal({
  open,
  repoPath,
  repoName,
  remotes,
  gitnook,
  onClose,
  onChanged,
  onOpenSettings,
  onNotify,
}: RemotesModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editingUrl, setEditingUrl] = useState("");

  const [gnRemoteName, setGnRemoteName] = useState("gitnook");
  const [gnRepoName, setGnRepoName] = useState(repoName);
  const [gnPrivate, setGnPrivate] = useState(true);
  const [gnProtocol, setGnProtocol] = useState<"http" | "ssh">("http");

  const [ghLocal, setGhLocal] = useState<GitHubLocalConfig | null>(null);
  const [detectingGh, setDetectingGh] = useState(false);
  const [ghRemoteName, setGhRemoteName] = useState("origin");
  const [ghRepoName, setGhRepoName] = useState(repoName);
  const [ghPrivate, setGhPrivate] = useState(true);
  const [ghProtocol, setGhProtocol] = useState<"https" | "ssh">("https");

  const [busy, setBusy] = useState(false);

  const detectGithub = async () => {
    setDetectingGh(true);
    try {
      const detected = await api.detectGithubConfig();
      setGhLocal(detected);
      setGhProtocol(detected.preferred_protocol === "ssh" ? "ssh" : "https");
    } catch {
      setGhLocal(null);
    } finally {
      setDetectingGh(false);
    }
  };

  useEffect(() => {
    setGnRepoName(repoName);
    setGhRepoName(repoName);
    setEditingName(null);
    const origin = remotes.find((r) => r.name === "origin");
    if (origin && !origin.url.toLowerCase().includes("github.com")) {
      setGhRemoteName("github");
    } else {
      setGhRemoteName("origin");
    }
  }, [repoName, open, remotes]);

  useEffect(() => {
    if (open) {
      void detectGithub();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const gitnookReady = Boolean(gitnook.url.trim() && gitnook.token.trim());

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newUrl.trim() || busy) return;
    setBusy(true);
    try {
      await api.addRemote(repoPath, newName.trim(), newUrl.trim());
      setNewName("");
      setNewUrl("");
      await onChanged();
      onNotify("success", `Remote « ${newName.trim()} » ajouté`);
    } catch (err) {
      onNotify("error", "Impossible d'ajouter le remote", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (name: string) => {
    if (!editingUrl.trim() || busy) return;
    setBusy(true);
    try {
      await api.setRemoteUrl(repoPath, name, editingUrl.trim());
      setEditingName(null);
      await onChanged();
      onNotify("success", `Remote « ${name} » mis à jour`);
    } catch (err) {
      onNotify("error", "Mise à jour impossible", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (name: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.removeRemote(repoPath, name);
      await onChanged();
      onNotify("success", `Remote « ${name} » supprimé`);
    } catch (err) {
      onNotify("error", "Suppression impossible", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGitNook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gitnookReady || busy) return;
    setBusy(true);
    try {
      const url = await api.linkGitnookRepo({
        repoPath,
        remoteName: gnRemoteName.trim() || "gitnook",
        repoName: gnRepoName.trim() || repoName,
        description: "",
        isPrivate: gnPrivate,
        protocol: gnProtocol,
      });
      await onChanged();
      onNotify("success", "Dépôt lié à GitNook !", url);
    } catch (err) {
      onNotify("error", "Échec liaison GitNook", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghLocal?.can_create_repo || busy) return;
    setBusy(true);
    try {
      const res = await api.linkGithubRepo({
        repoPath,
        remoteName: ghRemoteName.trim() || "origin",
        repoName: ghRepoName.trim() || repoName,
        description: "",
        isPrivate: ghPrivate,
        protocol: ghProtocol,
      });
      await onChanged();
      onNotify(
        "success",
        res.created ? "Dépôt créé & lié à GitHub !" : "Dépôt GitHub existant lié !",
        res.remote_url,
      );
    } catch (err) {
      onNotify("error", "Échec liaison GitHub", String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialogRef} aria-labelledby="remotes-title" onClose={onClose}>
      <div className="dialog-header">
        <h1 id="remotes-title">
          <Globe size={17} style={{ color: "var(--accent)" }} />
          Remotes de {repoName}
        </h1>
        <button type="button" className="icon-btn-sm" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body scroller">
        {/* Existing Remotes */}
        <div className="field">
          <span className="field-label">Remotes configurés ({remotes.length})</span>
          {remotes.length === 0 ? (
            <div className="section-card" style={{ color: "var(--text-muted)" }}>
              Aucun remote configuré sur ce dépôt.
            </div>
          ) : (
            remotes.map((r) => (
              <div key={r.name} className="section-card" style={{ gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>{r.name}</strong>
                    {r.ahead > 0 && <span className="pill pill-accent">↑ {r.ahead}</span>}
                    {r.behind > 0 && <span className="pill pill-warn">↓ {r.behind}</span>}
                    {!r.has_tracking && <span className="pill">branche non suivie</span>}
                  </div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn-sm"
                      title="Modifier l'URL"
                      onClick={() => {
                        setEditingName(r.name);
                        setEditingUrl(r.url);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn-sm"
                      title="Supprimer le remote"
                      onClick={() => void handleRemove(r.name)}
                    >
                      <Trash2 size={13} style={{ color: "var(--danger)" }} />
                    </button>
                  </div>
                </div>

                {editingName === r.name ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className="text-input"
                      style={{ flex: 1, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11.5 }}
                      value={editingUrl}
                      onChange={(e) => setEditingUrl(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: "6px 10px" }}
                      onClick={() => void handleSaveEdit(r.name)}
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      fontFamily: "ui-monospace, Menlo, monospace",
                      fontSize: 11.5,
                      color: "var(--text-secondary)",
                      wordBreak: "break-all",
                    }}
                  >
                    {r.url}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* 1-Click Link to GitHub */}
        <form className="section-card" onSubmit={(e) => void handleLinkGitHub(e)}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <Github size={14} style={{ color: "var(--accent)" }} />
              Lier à GitHub en 1 clic
            </strong>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {detectingGh ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text-muted)" }}>
                  <Loader2 size={12} className="spin" />
                  Détection…
                </span>
              ) : ghLocal?.can_create_repo ? (
                <>
                  <span className="pill pill-accent">
                    {ghLocal.username ? `@${ghLocal.username} · ` : ""}
                    {ghLocal.source}
                  </span>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    title="Redétecter la configuration GitHub"
                    onClick={() => void detectGithub()}
                  >
                    <RefreshCw size={12} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                >
                  Configurer GitHub →
                </button>
              )}
            </div>
          </div>

          {!ghLocal?.can_create_repo ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {detectingGh ? (
                "Recherche de ta configuration GitHub locale (gh CLI, trousseau Git, token)…"
              ) : (
                <>
                  Aucune authentification GitHub détectée sur cette machine. Connecte-toi avec{" "}
                  <code>gh auth login</code> ou ajoute un token GitHub dans les Réglages pour
                  créer & lier un dépôt en 1 clic.
                </>
              )}
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="field">
                  <span className="field-label">Nom du remote</span>
                  <input
                    className="text-input"
                    value={ghRemoteName}
                    onChange={(e) => setGhRemoteName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Nom du dépôt sur GitHub</span>
                  <input
                    className="text-input"
                    value={ghRepoName}
                    onChange={(e) => setGhRepoName(e.target.value)}
                  />
                </label>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={ghPrivate}
                    onChange={(e) => setGhPrivate(e.target.checked)}
                  />
                  <span>Dépôt privé</span>
                </label>
                <select
                  className="text-input"
                  style={{ width: "auto", padding: "5px 9px" }}
                  value={ghProtocol}
                  onChange={(e) => setGhProtocol(e.target.value as "https" | "ssh")}
                >
                  <option value="https">HTTPS (auth locale)</option>
                  <option value="ssh">SSH (clé locale)</option>
                </select>
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Github size={14} />}
                  Créer & lier
                </button>
              </div>
            </>
          )}
        </form>

        {/* 1-Click Link to GitNook Server */}
        <form className="section-card" onSubmit={(e) => void handleLinkGitNook(e)}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <Sparkles size={14} style={{ color: "var(--accent-rose)" }} />
              Lier à mon serveur GitNook en 1 clic
            </strong>
            {!gitnookReady && (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                Configurer GitNook →
              </button>
            )}
          </div>

          {!gitnookReady ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Ajoute l'URL de ton GitNook (<code>https://git.example.com</code>) et un token
              dans les Réglages pour créer & lier un dépôt en 1 clic (le token reste en mémoire,
              jamais écrit dans <code>.git/config</code>).
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="field">
                  <span className="field-label">Nom du remote</span>
                  <input
                    className="text-input"
                    value={gnRemoteName}
                    onChange={(e) => setGnRemoteName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Nom du dépôt sur GitNook</span>
                  <input
                    className="text-input"
                    value={gnRepoName}
                    onChange={(e) => setGnRepoName(e.target.value)}
                  />
                </label>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={gnPrivate}
                    onChange={(e) => setGnPrivate(e.target.checked)}
                  />
                  <span>Dépôt privé</span>
                </label>
                <select
                  className="text-input"
                  style={{ width: "auto", padding: "5px 9px" }}
                  value={gnProtocol}
                  onChange={(e) => setGnProtocol(e.target.value as "http" | "ssh")}
                >
                  <option value="http">HTTP (token auto)</option>
                  <option value="ssh">SSH (clé locale)</option>
                </select>
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  Créer & lier
                </button>
              </div>
            </>
          )}
        </form>

        {/* Manual Remote Add */}
        <form className="section-card" onSubmit={(e) => void handleAdd(e)}>
          <strong style={{ fontSize: 12.5 }}>Ajouter un remote manuellement</strong>
          <div style={{ display: "grid", gridTemplateColumns: "120px 1fr auto", gap: 8 }}>
            <input
              className="text-input"
              placeholder="Nom (mirror)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              className="text-input"
              placeholder="https://... ou ssh://..."
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
            />
            <button type="submit" className="btn-secondary" disabled={!newName.trim() || !newUrl.trim() || busy}>
              <Plus size={14} />
              Ajouter
            </button>
          </div>
        </form>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>
          Fermer
        </button>
      </div>
    </dialog>
  );
}
