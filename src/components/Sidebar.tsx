import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CloudDownload,
  CloudUpload,
  Cpu,
  FileDiff,
  FileMinus2,
  FilePlus2,
  FileQuestion,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  History,
  Loader2,
  PenLine,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ChangedFile, CommitInfo, PushFeedback, RepoStatus } from "../types";

export type SidebarTab = "changes" | "history";

interface SidebarProps {
  status: RepoStatus | null;
  history: CommitInfo[];
  tab: SidebarTab;
  selectedFile: ChangedFile | null;
  selectedCommit: CommitInfo | null;
  activeModelLabel: string;
  pushTarget: string;
  committing: boolean;
  pushing: boolean;
  pulling: boolean;
  fetching: boolean;
  refreshing: boolean;
  lastPush?: PushFeedback;
  onDismissPushFeedback: () => void;
  onTabChange: (tab: SidebarTab) => void;
  onSelectFile: (file: ChangedFile) => void;
  onSelectCommit: (commit: CommitInfo) => void;
  onPushTargetChange: (target: string) => void;
  onOpenRemotes: () => void;
  onFetchAll: () => void;
  onAiCommit: () => void;
  onManualCommit: (message: string, files: string[]) => Promise<boolean>;
  onPush: () => void;
  onPull: (remote?: string) => void;
  onRefresh: () => void;
  onOpenProjectsMenu: () => void;
  onRemoveActiveProject: () => void;
}

function FileStatusIcon({ status }: { status: string }) {
  if (status === "A") return <FilePlus2 size={15} className="status-A" />;
  if (status === "D") return <FileMinus2 size={15} className="status-D" />;
  if (status === "??") return <FileQuestion size={15} className="status-??" />;
  return <FileDiff size={15} className="status-M" />;
}

function splitFilePath(fullPath: string): { name: string; dir: string } {
  const idx = fullPath.lastIndexOf("/");
  if (idx === -1) return { name: fullPath, dir: "" };
  return { name: fullPath.slice(idx + 1), dir: fullPath.slice(0, idx) };
}

export function Sidebar({
  status,
  history,
  tab,
  selectedFile,
  selectedCommit,
  activeModelLabel,
  pushTarget,
  committing,
  pushing,
  pulling,
  fetching,
  refreshing,
  lastPush,
  onDismissPushFeedback,
  onTabChange,
  onSelectFile,
  onSelectCommit,
  onPushTargetChange,
  onOpenRemotes,
  onFetchAll,
  onAiCommit,
  onManualCommit,
  onPush,
  onPull,
  onRefresh,
  onOpenProjectsMenu,
  onRemoveActiveProject,
}: SidebarProps) {
  const changeCount = status?.files.length ?? 0;
  const remotes = status?.remotes ?? [];

  const effectiveSelectValue =
    pushTarget === "__all__" || remotes.some((r) => r.name === pushTarget)
      ? pushTarget
      : "__all__";
  const targetRemotes =
    effectiveSelectValue === "__all__"
      ? remotes
      : remotes.filter((r) => r.name === effectiveSelectValue);
  const aheadToPush =
    targetRemotes.length > 0
      ? Math.max(...targetRemotes.map((r) => r.ahead))
      : 0;
  const behindRemote =
    targetRemotes.find((r) => r.behind > 0) ?? remotes.find((r) => r.behind > 0) ?? null;

  const [manualOpen, setManualOpen] = useState(false);
  const [manualMsg, setManualMsg] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [justPushed, setJustPushed] = useState(false);

  useEffect(() => {
    if (!lastPush || lastPush.status !== "success") {
      setJustPushed(false);
      return;
    }
    const age = Date.now() - lastPush.timestamp;
    if (age >= 3000) {
      setJustPushed(false);
      return;
    }
    setJustPushed(true);
    const t = window.setTimeout(() => setJustPushed(false), 3000 - age);
    return () => window.clearTimeout(t);
  }, [lastPush?.timestamp, lastPush?.status]);

  useEffect(() => {
    if (!status) {
      setSelectedPaths(new Set());
      return;
    }
    setSelectedPaths(new Set(status.files.map((f) => f.path)));
    if (status.files.length === 0) {
      setManualOpen(false);
    }
  }, [status]);

  const togglePath = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const allSelected = changeCount > 0 && selectedPaths.size === changeCount;
  const toggleAll = () => {
    if (!status) return;
    if (allSelected) setSelectedPaths(new Set());
    else setSelectedPaths(new Set(status.files.map((f) => f.path)));
  };

  const submitManual = async () => {
    const title = manualMsg.trim();
    if (!title || selectedPaths.size === 0 || committing || pushing) return;
    const body = manualDesc.trim();
    const fullMessage = body ? `${title}\n\n${body}` : title;
    const files = status ? status.files.map((f) => f.path).filter((p) => selectedPaths.has(p)) : [];
    const ok = await onManualCommit(fullMessage, files);
    if (ok) {
      setManualMsg("");
      setManualDesc("");
      setManualOpen(false);
    }
  };

  const pushLabel = pushing
    ? targetRemotes.length > 1
      ? `Push (${targetRemotes.length})…`
      : "Push…"
    : justPushed
      ? "Poussé"
      : "Push";

  return (
    <aside className="sidebar" aria-label="Dépôt et actions">
      <div className="repo-card">
        <div className="repo-top">
          <button
            type="button"
            className="repo-switcher-trigger"
            title="Changer de dépôt (⌘K)"
            aria-label="Changer de dépôt"
            onClick={onOpenProjectsMenu}
          >
            <div className="repo-title-group">
              <div className="repo-name-row">
                <h2 className="repo-name">{status?.repo_name ?? "Aucun projet"}</h2>
                <ChevronsUpDown size={14} className="repo-switcher-chevron" aria-hidden="true" />
              </div>
              <div className="repo-path">{status?.repo_path ?? "Sélectionne un dépôt Git"}</div>
            </div>
          </button>
          <div className="repo-actions-mini">
            <button
              type="button"
              className="icon-btn-sm"
              title="Fetch tous les remotes"
              aria-label="Fetch tous les remotes"
              disabled={!status || fetching}
              onClick={onFetchAll}
            >
              <CloudDownload size={15} className={fetching ? "spin" : ""} />
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              title="Rafraîchir l'état Git"
              aria-label="Rafraîchir"
              disabled={!status || refreshing}
              onClick={onRefresh}
            >
              <RefreshCw size={15} className={refreshing ? "spin" : ""} />
            </button>
            {status && (
              <button
                type="button"
                className="icon-btn-sm"
                title="Retirer ce projet de la liste"
                aria-label="Retirer ce projet"
                onClick={onRemoveActiveProject}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {status && (
          <div className="branch-row">
            <span className="pill pill-accent">
              <GitBranch size={12} />
              {status.branch}
            </span>
            {remotes.map((r) => (
              <button
                key={r.name}
                type="button"
                className={`pill ${r.behind > 0 ? "pill-warn" : ""}`}
                title={`${r.name}: ${r.url}`}
                onClick={onOpenRemotes}
              >
                <span>{r.name}</span>
                {r.ahead > 0 && <span style={{ color: "var(--accent)" }}>↑{r.ahead}</span>}
                {r.behind > 0 && <span>↓{r.behind}</span>}
                {r.ahead === 0 && r.behind === 0 && r.has_tracking && (
                  <span style={{ color: "var(--success)" }}>✓</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="action-bar">
          <button
            type="button"
            className="btn-primary"
            disabled={!status || changeCount === 0 || committing || pushing}
            onClick={onAiCommit}
            title="L'IA analyse le diff, découpe si besoin et crée les commits"
          >
            {committing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            {committing ? "Analyse…" : "Commit IA"}
          </button>

          <button
            type="button"
            className={`btn-push ${pushing ? "is-pushing" : justPushed ? "is-success" : ""}`}
            disabled={!status || remotes.length === 0 || aheadToPush === 0 || committing || pushing}
            onClick={onPush}
            title={
              remotes.length === 0
                ? "Aucun remote configuré"
                : aheadToPush === 0
                  ? "Aucun commit à pousser"
                  : effectiveSelectValue === "__all__"
                    ? "Pousser vers tous les remotes configurés"
                    : `Pousser vers ${effectiveSelectValue}`
            }
          >
            {pushing ? (
              <Loader2 size={15} className="spin" />
            ) : justPushed ? (
              <Check size={15} strokeWidth={2.8} />
            ) : (
              <ArrowUpFromLine size={15} />
            )}
            <span>{pushLabel}</span>
            {!pushing && !justPushed && aheadToPush > 0 && (
              <span className="badge-count">{aheadToPush}</span>
            )}
          </button>
        </div>

        {status && (
          <div className="remote-bar">
            <select
              className="remote-select"
              aria-label="Cible du Push"
              value={effectiveSelectValue}
              onChange={(e) => onPushTargetChange(e.target.value)}
            >
              <option value="__all__">
                Tout pousser ({remotes.length} remote{remotes.length > 1 ? "s" : ""})
              </option>
              {remotes.map((r) => (
                <option key={r.name} value={r.name}>
                  Remote : {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "6px 9px" }}
              title="Gérer les remotes & lier à GitNook"
              onClick={onOpenRemotes}
            >
              <Globe size={14} />
              Remotes
            </button>
          </div>
        )}

        {lastPush && (
          <div className={`push-feedback ${lastPush.status}`} role="status">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="push-feedback-title">
                {lastPush.status === "success" ? (
                  <CheckCircle2 size={13} style={{ color: "var(--success)" }} />
                ) : (
                  <AlertCircle
                    size={13}
                    style={{
                      color: lastPush.status === "error" ? "var(--danger)" : "var(--warn)",
                    }}
                  />
                )}
                <span>
                  {lastPush.status === "success"
                    ? `Push réussi (${lastPush.branch})`
                    : lastPush.status === "partial"
                      ? `Push partiel (${lastPush.branch})`
                      : `Échec Push (${lastPush.branch})`}
                </span>
              </div>
              <div className="push-feedback-list">
                {lastPush.outcomes.map((o) => (
                  <div key={o.remote} className="push-outcome-row">
                    <span className={o.ok ? "ok-tag" : "err-tag"}>
                      {o.remote} {o.ok ? "✓" : "✗"}
                    </span>
                    <span className="push-outcome-msg" title={o.summary}>
                      {o.summary}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="icon-btn-sm"
              style={{ width: 22, height: 22 }}
              aria-label="Masquer le bilan du push"
              onClick={onDismissPushFeedback}
            >
              <X size={12} />
            </button>
          </div>
        )}

        {behindRemote && (
          <button
            type="button"
            className="btn-secondary"
            disabled={pulling}
            onClick={() => onPull(behindRemote.name)}
          >
            {pulling ? <Loader2 size={14} className="spin" /> : <ArrowDownToLine size={14} />}
            Pull {behindRemote.name} ({behindRemote.behind} en retard)
          </button>
        )}

        <button
          type="button"
          className="btn-secondary"
          disabled={!status || changeCount === 0 || committing || pushing}
          onClick={() => {
            setManualOpen((v) => !v);
            if (tab !== "changes") onTabChange("changes");
          }}
          title="Rédiger un message et choisir les fichiers à commiter soi-même"
        >
          <PenLine size={14} />
          {manualOpen ? "Fermer le commit manuel" : "Commit manuel"}
        </button>

        {manualOpen && status && changeCount > 0 && (
          <div className="manual-composer">
            <input
              type="text"
              className="text-input"
              placeholder="Message de commit (ex. feat: ...)"
              value={manualMsg}
              onChange={(e) => setManualMsg(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void submitManual();
                }
              }}
            />
            <textarea
              className="manual-textarea"
              placeholder="Description (optionnel)"
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
            />
            <div className="manual-toolbar">
              <span>
                {selectedPaths.size} / {changeCount} fichiers
              </span>
              <button type="button" className="link-btn" onClick={toggleAll}>
                {allSelected ? "Aucun" : "Tout sélectionner"}
              </button>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={!manualMsg.trim() || selectedPaths.size === 0 || committing || pushing}
              onClick={() => void submitManual()}
            >
              {committing ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <GitCommitHorizontal size={14} />
              )}
              Commiter ({selectedPaths.size})
            </button>
          </div>
        )}

        <div className="model-hint">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Cpu size={12} />
            Modèle léger actif
          </span>
          <span>{activeModelLabel}</span>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Vues du dépôt">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "changes"}
          className={`tab-btn ${tab === "changes" ? "active" : ""}`}
          onClick={() => onTabChange("changes")}
        >
          <FileDiff size={14} />
          Changements ({changeCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "history"}
          className={`tab-btn ${tab === "history" ? "active" : ""}`}
          onClick={() => onTabChange("history")}
        >
          <History size={14} />
          Historique
        </button>
      </div>

      <div className="list-card scroller">
        {!status ? (
          <div className="empty-state">
            <p style={{ margin: 0 }}>Ajoute un projet Git avec le bouton + à gauche.</p>
          </div>
        ) : tab === "changes" ? (
          changeCount === 0 ? (
            <div className="empty-state">
              <CheckCircle2 size={24} style={{ color: "var(--success)" }} />
              <div style={{ fontWeight: 600 }}>Arbre de travail propre</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Aucune modification locale en attente de commit.
              </div>
            </div>
          ) : (
            status.files.map((file) => {
              const { name, dir } = splitFilePath(file.path);
              const isSelected = selectedFile?.path === file.path;
              return (
                <div key={file.path} className={`file-row ${isSelected ? "selected" : ""}`}>
                  {manualOpen && (
                    <input
                      type="checkbox"
                      className="file-check"
                      checked={selectedPaths.has(file.path)}
                      aria-label={`Inclure ${file.path}`}
                      onChange={() => togglePath(file.path)}
                    />
                  )}
                  <button
                    type="button"
                    className="file-row-main"
                    onClick={() => onSelectFile(file)}
                  >
                    <FileStatusIcon status={file.status} />
                    <div className="file-path-wrap">
                      <div className="file-name">{name}</div>
                      {dir && <div className="file-dir">{dir}</div>}
                    </div>
                    <div className="file-stats">
                      {file.additions > 0 && <span className="stat-add">+{file.additions}</span>}
                      {file.deletions > 0 && <span className="stat-del">-{file.deletions}</span>}
                    </div>
                  </button>
                </div>
              );
            })
          )
        ) : history.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: 0 }}>Aucun commit trouvé dans ce dépôt.</p>
          </div>
        ) : (
          history.map((c) => {
            const isSelected = selectedCommit?.hash === c.hash;
            return (
              <button
                key={c.hash}
                type="button"
                className={`commit-row ${isSelected ? "selected" : ""}`}
                onClick={() => onSelectCommit(c)}
              >
                {c.is_pushed ? (
                  <CheckCircle2
                    size={15}
                    style={{ color: "var(--success)", flexShrink: 0, marginTop: 2 }}
                    aria-label="Poussé"
                  />
                ) : (
                  <CloudUpload
                    size={15}
                    style={{ color: "var(--accent)", flexShrink: 0, marginTop: 2 }}
                    aria-label="Local uniquement"
                  />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="commit-msg">{c.message}</div>
                  <div className="commit-meta">
                    <span className="commit-hash">{c.short_hash}</span>
                    <span>{c.date_relative}</span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
