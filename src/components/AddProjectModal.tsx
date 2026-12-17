import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  AlertCircle,
  Check,
  Cloud,
  Download,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Github,
  Globe,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  AppConfig,
  GitHubLocalConfig,
  PathInspection,
  ProjectEntry,
  RemoteRepoItem,
} from "../types";

export type AddProjectTab = "local" | "init" | "remote";
export type RemoteSource = "gitnook" | "github" | "custom";

interface AddProjectModalProps {
  open: boolean;
  config: AppConfig;
  onClose: () => void;
  onConfigUpdated: (next: AppConfig) => void;
  onSelectProject: (id: string) => void;
  onOpenSettings: () => void;
  onNotify: (kind: "success" | "error", title: string, detail?: string) => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatCompactPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, "~").replace(/^\/home\/[^/]+/, "~");
}

function joinPath(parent: string, child: string): string {
  const cleanParent = parent.trim().replace(/\/+$/, "");
  const cleanChild = child.trim().replace(/^\/+/, "");
  if (!cleanParent) return cleanChild;
  if (!cleanChild) return cleanParent;
  return `${cleanParent}/${cleanChild}`;
}

function inferRepoFolderFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const lastSegment = trimmed.split(/[/:]/).pop() ?? "";
  return lastSegment.replace(/\.git$/i, "").trim();
}

export function AddProjectModal({
  open,
  config,
  onClose,
  onConfigUpdated,
  onSelectProject,
  onOpenSettings,
  onNotify,
}: AddProjectModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);

  const [tab, setTab] = useState<AddProjectTab>("local");
  const [remoteSource, setRemoteSource] = useState<RemoteSource>("gitnook");
  const [busy, setBusy] = useState(false);

  // Shared clone destination
  const [cloneDir, setCloneDir] = useState("");

  // Local tab state
  const [localPath, setLocalPath] = useState("");
  const [localInspection, setLocalInspection] = useState<PathInspection | null>(null);

  // Init tab state
  const [initParentDir, setInitParentDir] = useState("");
  const [initSubfolder, setInitSubfolder] = useState("");
  const [initBranch, setInitBranch] = useState("main");
  const [initReadme, setInitReadme] = useState(true);
  const [initCommit, setInitCommit] = useState(true);
  const [initInspection, setInitInspection] = useState<PathInspection | null>(null);

  // GitNook remote state
  const [gnRepos, setGnRepos] = useState<RemoteRepoItem[]>([]);
  const [gnLoaded, setGnLoaded] = useState(false);
  const [gnLoading, setGnLoading] = useState(false);
  const [gnError, setGnError] = useState<string | null>(null);
  const [gnQuery, setGnQuery] = useState("");
  const [gnProtocol, setGnProtocol] = useState<"http" | "ssh">("http");

  // GitHub remote state
  const [ghLocal, setGhLocal] = useState<GitHubLocalConfig | null>(null);
  const [ghDetecting, setGhDetecting] = useState(false);
  const [ghMode, setGhMode] = useState<"mine" | "all">("mine");
  const [ghRepos, setGhRepos] = useState<RemoteRepoItem[]>([]);
  const [ghLoaded, setGhLoaded] = useState(false);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghQuery, setGhQuery] = useState("");
  const [ghSearchResults, setGhSearchResults] = useState<RemoteRepoItem[]>([]);
  const [ghSearching, setGhSearching] = useState(false);
  const [ghSearchError, setGhSearchError] = useState<string | null>(null);
  const [ghProtocol, setGhProtocol] = useState<"https" | "ssh">("https");

  // Custom URL remote state
  const [customUrl, setCustomUrl] = useState("");
  const [customFolderName, setCustomFolderName] = useState("");
  const [customFolderTouched, setCustomFolderTouched] = useState(false);

  // Clone conflict state (target folder already exists on disk with .git)
  const [existingDiskConflict, setExistingDiskConflict] = useState<{
    repoName: string;
    targetPath: string;
  } | null>(null);
  const [cloningKey, setCloningKey] = useState<string | null>(null);

  const gitnookConnected = Boolean(config.gitnook.url.trim() && config.gitnook.token.trim());

  const initTargetPath = useMemo(
    () => joinPath(initParentDir, initSubfolder),
    [initParentDir, initSubfolder],
  );

  const effectiveCustomFolder = useMemo(
    () => (customFolderTouched ? customFolderName.trim() : inferRepoFolderFromUrl(customUrl)),
    [customFolderTouched, customFolderName, customUrl],
  );

  // Open / close native <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for WebKit/Safari
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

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

  // Reset transient state on open & fetch default clone directory
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setExistingDiskConflict(null);
      setCloningKey(null);
      setLocalPath("");
      setLocalInspection(null);
      setInitSubfolder("");
      setCustomUrl("");
      setCustomFolderName("");
      setCustomFolderTouched(false);
      setGnLoaded(false);
      setGnError(null);
      setGhLoaded(false);
      setGhError(null);
      setGhSearchError(null);

      api
        .getDefaultCloneDir()
        .then((dir) => {
          setCloneDir((prev) => prev || dir);
          setInitParentDir((prev) => prev || dir);
        })
        .catch(() => {});
    }
    wasOpenRef.current = open;
  }, [open]);

  // Inspect localPath whenever it changes
  useEffect(() => {
    if (!open || !localPath.trim()) {
      setLocalInspection(null);
      return;
    }
    let cancelled = false;
    api
      .inspectDirectory(localPath.trim())
      .then((res) => {
        if (!cancelled) setLocalInspection(res);
      })
      .catch(() => {
        if (!cancelled) setLocalInspection(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, localPath]);

  // Inspect initTargetPath whenever it changes
  useEffect(() => {
    if (!open || !initTargetPath.trim()) {
      setInitInspection(null);
      return;
    }
    let cancelled = false;
    api
      .inspectDirectory(initTargetPath.trim())
      .then((res) => {
        if (!cancelled) setInitInspection(res);
      })
      .catch(() => {
        if (!cancelled) setInitInspection(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, initTargetPath]);

  const loadGitnookRepos = useCallback(async () => {
    if (!gitnookConnected) return;
    setGnLoading(true);
    setGnError(null);
    try {
      const items = await api.listGitnookRepos();
      setGnRepos(items);
      setGnLoaded(true);
    } catch (err) {
      setGnError(String(err));
    } finally {
      setGnLoading(false);
    }
  }, [gitnookConnected]);

  const loadGithubState = useCallback(
    async (forceRefresh = false) => {
      setGhDetecting(true);
      setGhError(null);
      try {
        const detected = await api.detectGithubConfig();
        setGhLocal(detected);
        setGhProtocol(detected.preferred_protocol === "ssh" ? "ssh" : "https");
        if (detected.authenticated && (forceRefresh || !ghLoaded)) {
          setGhLoading(true);
          try {
            const items = await api.listGithubRepos();
            setGhRepos(items);
            setGhLoaded(true);
          } catch (err) {
            setGhError(String(err));
          } finally {
            setGhLoading(false);
          }
        }
      } catch (err) {
        setGhError(String(err));
      } finally {
        setGhDetecting(false);
      }
    },
    [ghLoaded],
  );

  // Lazy-load remote lists when viewing Distants > GitNook or GitHub
  useEffect(() => {
    if (!open) return;
    setExistingDiskConflict(null);
    if (tab !== "remote") return;
    if (remoteSource === "gitnook" && gitnookConnected && !gnLoaded && !gnLoading) {
      void loadGitnookRepos();
    } else if (remoteSource === "github" && !ghLocal && !ghDetecting) {
      void loadGithubState(false);
    }
  }, [
    open,
    tab,
    remoteSource,
    gitnookConnected,
    gnLoaded,
    gnLoading,
    ghLocal,
    ghDetecting,
    loadGitnookRepos,
    loadGithubState,
  ]);

  // Debounced global GitHub search when in "all" mode
  useEffect(() => {
    if (!open || tab !== "remote" || remoteSource !== "github" || ghMode !== "all") return;
    const q = ghQuery.trim();
    if (!q) {
      setGhSearchResults([]);
      setGhSearchError(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setGhSearching(true);
      setGhSearchError(null);
      try {
        const items = await api.searchGithubRepos(q);
        if (!cancelled) setGhSearchResults(items);
      } catch (err) {
        if (!cancelled) setGhSearchError(String(err));
      } finally {
        if (!cancelled) setGhSearching(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, tab, remoteSource, ghMode, ghQuery]);

  const findExistingProject = useCallback(
    (repoName: string, targetPath: string): ProjectEntry | undefined => {
      const normalizedTarget = targetPath.replace(/\/+$/, "");
      return config.projects.find(
        (p) =>
          p.path.replace(/\/+$/, "") === normalizedTarget ||
          p.name.toLowerCase() === repoName.toLowerCase(),
      );
    },
    [config.projects],
  );

  const filteredGnRepos = useMemo(() => {
    const q = normalizeSearch(gnQuery);
    if (!q) return gnRepos;
    return gnRepos.filter((r) =>
      normalizeSearch(`${r.full_name} ${r.name} ${r.description}`).includes(q),
    );
  }, [gnRepos, gnQuery]);

  const displayedGhRepos = useMemo(() => {
    if (ghMode === "all") return ghSearchResults;
    const q = normalizeSearch(ghQuery);
    if (!q) return ghRepos;
    return ghRepos.filter((r) =>
      normalizeSearch(`${r.full_name} ${r.name} ${r.description} ${r.language}`).includes(q),
    );
  }, [ghMode, ghRepos, ghSearchResults, ghQuery]);

  const pickDirectory = async (title: string): Promise<string | null> => {
    const selected = await openDialog({ directory: true, multiple: false, title });
    return typeof selected === "string" && selected ? selected : null;
  };

  const handleAddLocalPath = async (pathToAdd: string) => {
    if (!pathToAdd.trim() || busy) return;
    setBusy(true);
    try {
      const nextCfg = await api.addProject(pathToAdd.trim());
      onConfigUpdated(nextCfg);
      onClose();
    } catch (err) {
      onNotify("error", "Impossible d'ajouter le dépôt", String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleInitRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initParentDir.trim() || busy) return;
    setBusy(true);
    try {
      const nextCfg = await api.initGitRepo({
        parentDir: initParentDir.trim(),
        folderName: initSubfolder.trim() || null,
        defaultBranch: initBranch.trim() || "main",
        createReadme: initReadme,
        initialCommit: initCommit,
      });
      onConfigUpdated(nextCfg);
      onNotify("success", "Nouveau dépôt Git initialisé", formatCompactPath(initTargetPath));
      onClose();
    } catch (err) {
      onNotify("error", "Initialisation impossible", String(err));
    } finally {
      setBusy(false);
    }
  };

  const cloneUrlIntoFolder = async (url: string, folderName: string, key: string) => {
    if (!cloneDir.trim() || !url.trim() || !folderName.trim() || busy || cloningKey) return;
    setExistingDiskConflict(null);
    const targetPath = joinPath(cloneDir, folderName);

    try {
      const info = await api.inspectDirectory(targetPath);
      if (info.exists && info.is_dir && info.is_git_repo) {
        setExistingDiskConflict({ repoName: folderName, targetPath });
        return;
      }
    } catch {
      // Proceed to clone if inspection fails
    }

    setCloningKey(key);
    setBusy(true);
    try {
      const nextCfg = await api.cloneRemoteRepo({
        url: url.trim(),
        parentDir: cloneDir.trim(),
        folderName: folderName.trim(),
      });
      onConfigUpdated(nextCfg);
      onNotify("success", `Dépôt « ${folderName.trim()} » cloné`, formatCompactPath(targetPath));
      onClose();
    } catch (err) {
      onNotify("error", `Échec du clonage de ${folderName.trim()}`, String(err));
    } finally {
      setBusy(false);
      setCloningKey(null);
    }
  };

  const handleCloneRepo = async (repo: RemoteRepoItem, protocol: "http" | "https" | "ssh") => {
    const url = protocol === "ssh" ? repo.ssh_url : repo.http_url;
    await cloneUrlIntoFolder(url, repo.name, `${repo.provider}:${repo.full_name}`);
  };

  const handleCloneCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim() || !effectiveCustomFolder) return;
    await cloneUrlIntoFolder(customUrl.trim(), effectiveCustomFolder, "custom");
  };

  const localExistingProject = localPath.trim()
    ? config.projects.find((p) => p.path.replace(/\/+$/, "") === localPath.trim().replace(/\/+$/, ""))
    : undefined;

  const initExistingProject = initTargetPath.trim()
    ? config.projects.find(
        (p) => p.path.replace(/\/+$/, "") === initTargetPath.trim().replace(/\/+$/, ""),
      )
    : undefined;

  const renderRemoteRepoList = (
    repos: RemoteRepoItem[],
    protocol: "http" | "https" | "ssh",
    loading: boolean,
    error: string | null,
    emptyMessage: string,
  ) => {
    if (loading) {
      return (
        <div className="add-repo-state">
          <Loader2 size={20} className="spin" style={{ color: "var(--accent)" }} />
          <span>Chargement des dépôts…</span>
        </div>
      );
    }
    if (error) {
      return (
        <div className="add-repo-state error">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      );
    }
    if (repos.length === 0) {
      return (
        <div className="add-repo-state">
          <Search size={20} style={{ opacity: 0.6 }} />
          <span>{emptyMessage}</span>
        </div>
      );
    }

    return (
      <div className="add-remote-list scroller">
        {repos.map((repo) => {
          const targetPath = joinPath(cloneDir, repo.name);
          const existing = findExistingProject(repo.name, targetPath);
          const key = `${repo.provider}:${repo.full_name}`;
          const isCloning = cloningKey === key;

          return (
            <div key={key} className="add-remote-row">
              <div className="add-remote-meta">
                <div className="add-remote-title-row">
                  <span className="add-remote-name" title={repo.full_name}>
                    {repo.full_name}
                  </span>
                  <span className={`add-remote-badge ${repo.is_private ? "private" : "public"}`}>
                    {repo.is_private ? <Lock size={10} /> : <Globe size={10} />}
                    {repo.is_private ? "Privé" : "Public"}
                  </span>
                  {existing && (
                    <span className="add-remote-badge added">
                      <Check size={10} strokeWidth={2.8} />
                      Déjà ajouté
                    </span>
                  )}
                </div>
                {repo.description && (
                  <div className="add-remote-desc" title={repo.description}>
                    {repo.description}
                  </div>
                )}
                <div className="add-remote-sub">
                  {repo.default_branch && (
                    <span>
                      <GitBranch size={11} />
                      {repo.default_branch}
                    </span>
                  )}
                  {repo.language && <span>{repo.language}</span>}
                  {repo.stars > 0 && (
                    <span>
                      <Star size={11} />
                      {repo.stars}
                    </span>
                  )}
                </div>
              </div>

              <div className="add-remote-actions">
                {existing ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      onSelectProject(existing.id);
                      onClose();
                    }}
                  >
                    Ouvrir
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy || !cloneDir.trim()}
                    onClick={() => void handleCloneRepo(repo, protocol)}
                  >
                    {isCloning ? (
                      <Loader2 size={13} className="spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    {isCloning ? "Clonage…" : "Cloner"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="add-project-dialog"
      aria-labelledby="add-project-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="add-project-title">
          <Plus size={17} style={{ color: "var(--accent)" }} />
          Ajouter un dépôt
        </h1>
        <button
          type="button"
          className="icon-btn-sm"
          aria-label="Fermer"
          disabled={busy}
          onClick={() => dialogRef.current?.close()}
        >
          <X size={16} />
        </button>
      </div>

      <div className="add-project-tabs" role="tablist" aria-label="Source du dépôt">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "local"}
          className={`add-project-tab ${tab === "local" ? "active" : ""}`}
          onClick={() => setTab("local")}
        >
          <FolderOpen size={14} />
          <span>Local</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "init"}
          className={`add-project-tab ${tab === "init" ? "active" : ""}`}
          onClick={() => setTab("init")}
        >
          <FolderPlus size={14} />
          <span>Nouveau / Init</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "remote"}
          className={`add-project-tab ${tab === "remote" ? "active" : ""}`}
          onClick={() => setTab("remote")}
        >
          <Cloud size={14} />
          <span>Distants</span>
        </button>
      </div>

      <div className="dialog-body scroller">
        {/* TAB 1: LOCAL REPO */}
        {tab === "local" && (
          <div className="section-card">
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Ouvre un dépôt Git déjà présent sur ton ordinateur.
            </div>
            <div className="field">
              <span className="field-label">Dossier du dépôt Git</span>
              <div className="path-picker-row">
                <input
                  type="text"
                  className="text-input"
                  style={{ flex: 1 }}
                  placeholder="/Users/.../mon-projet"
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={async () => {
                    const picked = await pickDirectory("Choisir un dépôt Git local");
                    if (picked) setLocalPath(picked);
                  }}
                >
                  <FolderOpen size={14} />
                  Parcourir…
                </button>
              </div>
            </div>

            {localPath.trim() && localInspection && !localInspection.exists && (
              <div className="add-inline-notice error">
                <AlertCircle size={15} />
                <span>Ce dossier est introuvable.</span>
              </div>
            )}

            {localPath.trim() &&
              localInspection?.exists &&
              localInspection.is_dir &&
              !localInspection.is_git_repo && (
                <div className="add-inline-notice warn">
                  <AlertCircle size={15} />
                  <div style={{ flex: 1 }}>
                    Ce dossier n'est pas encore initialisé en dépôt Git.
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setInitParentDir(localPath.trim());
                      setInitSubfolder("");
                      setTab("init");
                    }}
                  >
                    <FolderPlus size={13} />
                    Initialiser (git init)
                  </button>
                </div>
              )}

            {localExistingProject && (
              <div className="add-inline-notice info">
                <Check size={15} />
                <div style={{ flex: 1 }}>
                  Ce dépôt est déjà dans GitNook Desktop (<strong>{localExistingProject.name}</strong>).
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    onSelectProject(localExistingProject.id);
                    onClose();
                  }}
                >
                  Ouvrir
                </button>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  busy ||
                  !localPath.trim() ||
                  !localInspection?.is_git_repo ||
                  Boolean(localExistingProject)
                }
                onClick={() => void handleAddLocalPath(localPath)}
              >
                {busy ? <Loader2 size={14} className="spin" /> : <FolderGit2 size={14} />}
                Ajouter ce dépôt
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: INIT IN VIRGIN FOLDER */}
        {tab === "init" && (
          <form className="section-card" onSubmit={(e) => void handleInitRepo(e)}>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Initialise un nouveau dépôt Git dans un dossier vierge ou un projet existant sans{" "}
              <code>.git</code>.
            </div>

            <div className="field">
              <span className="field-label">Dossier cible (ou dossier parent)</span>
              <div className="path-picker-row">
                <input
                  type="text"
                  className="text-input"
                  style={{ flex: 1 }}
                  placeholder="/Users/.../Projects"
                  value={initParentDir}
                  onChange={(e) => setInitParentDir(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={async () => {
                    const picked = await pickDirectory("Choisir le dossier cible ou parent");
                    if (picked) setInitParentDir(picked);
                  }}
                >
                  <FolderOpen size={14} />
                  Parcourir…
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8 }}>
              <label className="field">
                <span className="field-label">Créer un sous-dossier (optionnel)</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Laisser vide pour init ici"
                  value={initSubfolder}
                  onChange={(e) => setInitSubfolder(e.target.value)}
                />
              </label>

              <label className="field">
                <span className="field-label">Branche initiale</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="main"
                  value={initBranch}
                  onChange={(e) => setInitBranch(e.target.value)}
                />
              </label>
            </div>

            {initTargetPath && (
              <div className="provider-sub" style={{ fontFamily: "ui-monospace, monospace" }}>
                Chemin final : <strong>{formatCompactPath(initTargetPath)}</strong>
              </div>
            )}

            {initInspection?.is_git_repo ? (
              <div className="add-inline-notice warn">
                <AlertCircle size={15} />
                <div style={{ flex: 1 }}>
                  Ce dossier est déjà un dépôt Git (<code>.git</code> présent).
                </div>
                {initExistingProject ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      onSelectProject(initExistingProject.id);
                      onClose();
                    }}
                  >
                    Ouvrir
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => void handleAddLocalPath(initTargetPath)}
                  >
                    Ajouter directement
                  </button>
                )}
              </div>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={initReadme}
                      onChange={(e) => setInitReadme(e.target.checked)}
                    />
                    <span>Créer un fichier README.md (s'il n'existe pas déjà)</span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={initCommit}
                      onChange={(e) => setInitCommit(e.target.checked)}
                    />
                    <span>Créer un commit initial (« Initial commit »)</span>
                  </label>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={busy || !initParentDir.trim()}
                  >
                    {busy ? <Loader2 size={14} className="spin" /> : <FolderPlus size={14} />}
                    Initialiser et ajouter
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 3: DISTANTS (GitNook, GitHub, URL personnalisée — extensible) */}
        {tab === "remote" && (
          <>
            <div className="add-remote-sources" role="tablist" aria-label="Plateforme distante">
              <button
                type="button"
                role="tab"
                aria-selected={remoteSource === "gitnook"}
                className={`add-remote-source-pill ${remoteSource === "gitnook" ? "active" : ""}`}
                onClick={() => setRemoteSource("gitnook")}
              >
                <Globe size={13} />
                <span>GitNook</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={remoteSource === "github"}
                className={`add-remote-source-pill ${remoteSource === "github" ? "active" : ""}`}
                onClick={() => setRemoteSource("github")}
              >
                <Github size={13} />
                <span>GitHub</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={remoteSource === "custom"}
                className={`add-remote-source-pill ${remoteSource === "custom" ? "active" : ""}`}
                onClick={() => setRemoteSource("custom")}
              >
                <Link2 size={13} />
                <span>URL personnalisée</span>
              </button>
            </div>

            {/* SOURCE: GITNOOK */}
            {remoteSource === "gitnook" && (
              <>
                {!gitnookConnected ? (
                  <div className="add-repo-state card">
                    <Globe size={26} style={{ color: "var(--accent-rose)", opacity: 0.85 }} />
                    <div className="projects-menu-empty-title">Connecte ton serveur GitNook</div>
                    <div className="projects-menu-empty-sub">
                      Renseigne l'URL de ton instance GitNook et ton token (<code>gnp_...</code>)
                      dans les Réglages pour parcourir et cloner tes dépôts.
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                    >
                      <Settings size={14} />
                      Ouvrir les Réglages
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="add-clone-bar">
                      <div className="field" style={{ flex: 1 }}>
                        <span className="field-label">Dossier de destination</span>
                        <div className="path-picker-row">
                          <input
                            type="text"
                            className="text-input"
                            style={{ flex: 1 }}
                            value={cloneDir}
                            onChange={(e) => setCloneDir(e.target.value)}
                            placeholder="/Users/.../Projects"
                          />
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={async () => {
                              const picked = await pickDirectory("Choisir le dossier de destination");
                              if (picked) setCloneDir(picked);
                            }}
                          >
                            <FolderOpen size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="field" style={{ width: 112 }}>
                        <span className="field-label">Protocole</span>
                        <select
                          className="text-input"
                          value={gnProtocol}
                          onChange={(e) => setGnProtocol(e.target.value as "http" | "ssh")}
                        >
                          <option value="http">HTTP(S)</option>
                          <option value="ssh">SSH</option>
                        </select>
                      </div>
                    </div>

                    <div className="add-search-row">
                      <div className="lucide-search-wrap" style={{ flex: 1 }}>
                        <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                        <input
                          type="search"
                          className="lucide-search-input"
                          placeholder="Rechercher un dépôt GitNook…"
                          value={gnQuery}
                          onChange={(e) => setGnQuery(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={gnLoading || busy}
                        title="Rafraîchir la liste"
                        onClick={() => void loadGitnookRepos()}
                      >
                        <RefreshCw size={13} className={gnLoading ? "spin" : ""} />
                      </button>
                    </div>

                    {existingDiskConflict && (
                      <div className="add-inline-notice warn">
                        <AlertCircle size={15} />
                        <div style={{ flex: 1 }}>
                          Un dépôt Git existe déjà dans{" "}
                          <code>{formatCompactPath(existingDiskConflict.targetPath)}</code>.
                        </div>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy}
                          onClick={() => void handleAddLocalPath(existingDiskConflict.targetPath)}
                        >
                          Ajouter directement
                        </button>
                      </div>
                    )}

                    {renderRemoteRepoList(
                      filteredGnRepos,
                      gnProtocol,
                      gnLoading,
                      gnError,
                      gnQuery.trim()
                        ? `Aucun dépôt GitNook ne correspond à « ${gnQuery.trim()} ».`
                        : "Aucun dépôt trouvé sur ton serveur GitNook.",
                    )}
                  </>
                )}
              </>
            )}

            {/* SOURCE: GITHUB */}
            {remoteSource === "github" && (
              <>
                {ghDetecting && !ghLocal ? (
                  <div className="add-repo-state">
                    <Loader2 size={20} className="spin" style={{ color: "var(--accent)" }} />
                    <span>Détection de ta session GitHub…</span>
                  </div>
                ) : !ghLocal?.authenticated ? (
                  <div className="add-repo-state card">
                    <Github size={26} style={{ color: "var(--accent)", opacity: 0.85 }} />
                    <div className="projects-menu-empty-title">Connecte ton compte GitHub</div>
                    <div className="projects-menu-empty-sub">
                      Connecte-toi via <code>gh auth login</code> ou renseigne un token personnel
                      GitHub dans les Réglages pour rechercher et cloner tes dépôts.
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={ghDetecting}
                        onClick={() => void loadGithubState(true)}
                      >
                        <RefreshCw size={13} className={ghDetecting ? "spin" : ""} />
                        Redétecter
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => {
                          onClose();
                          onOpenSettings();
                        }}
                      >
                        <Settings size={14} />
                        Ouvrir les Réglages
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="add-clone-bar">
                      <div className="field" style={{ flex: 1 }}>
                        <span className="field-label">Dossier de destination</span>
                        <div className="path-picker-row">
                          <input
                            type="text"
                            className="text-input"
                            style={{ flex: 1 }}
                            value={cloneDir}
                            onChange={(e) => setCloneDir(e.target.value)}
                            placeholder="/Users/.../Projects"
                          />
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={async () => {
                              const picked = await pickDirectory("Choisir le dossier de destination");
                              if (picked) setCloneDir(picked);
                            }}
                          >
                            <FolderOpen size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="field" style={{ width: 112 }}>
                        <span className="field-label">Protocole</span>
                        <select
                          className="text-input"
                          value={ghProtocol}
                          onChange={(e) => setGhProtocol(e.target.value as "https" | "ssh")}
                        >
                          <option value="https">HTTPS</option>
                          <option value="ssh">SSH</option>
                        </select>
                      </div>
                    </div>

                    <div className="add-search-row">
                      <div className="add-scope-toggle" role="group" aria-label="Périmètre GitHub">
                        <button
                          type="button"
                          className={`add-scope-btn ${ghMode === "mine" ? "active" : ""}`}
                          onClick={() => setGhMode("mine")}
                        >
                          Mes dépôts
                        </button>
                        <button
                          type="button"
                          className={`add-scope-btn ${ghMode === "all" ? "active" : ""}`}
                          onClick={() => setGhMode("all")}
                        >
                          Tout GitHub
                        </button>
                      </div>

                      <div className="lucide-search-wrap" style={{ flex: 1 }}>
                        <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                        <input
                          type="search"
                          className="lucide-search-input"
                          placeholder={
                            ghMode === "mine"
                              ? "Filtrer mes dépôts GitHub…"
                              : "Rechercher sur GitHub (ou owner/repo)…"
                          }
                          value={ghQuery}
                          onChange={(e) => setGhQuery(e.target.value)}
                        />
                      </div>

                      {ghMode === "mine" && (
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={ghLoading || busy}
                          title="Rafraîchir la liste"
                          onClick={() => void loadGithubState(true)}
                        >
                          <RefreshCw size={13} className={ghLoading ? "spin" : ""} />
                        </button>
                      )}
                    </div>

                    {existingDiskConflict && (
                      <div className="add-inline-notice warn">
                        <AlertCircle size={15} />
                        <div style={{ flex: 1 }}>
                          Un dépôt Git existe déjà dans{" "}
                          <code>{formatCompactPath(existingDiskConflict.targetPath)}</code>.
                        </div>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy}
                          onClick={() => void handleAddLocalPath(existingDiskConflict.targetPath)}
                        >
                          Ajouter directement
                        </button>
                      </div>
                    )}

                    {renderRemoteRepoList(
                      displayedGhRepos,
                      ghProtocol,
                      ghMode === "mine" ? ghLoading : ghSearching,
                      ghMode === "mine" ? ghError : ghSearchError,
                      ghMode === "all" && !ghQuery.trim()
                        ? "Tape un mot-clé ou un dépôt (ex: owner/repo) pour rechercher sur GitHub."
                        : ghQuery.trim()
                          ? `Aucun dépôt GitHub trouvé pour « ${ghQuery.trim()} ».`
                          : "Aucun dépôt trouvé sur ton compte GitHub.",
                    )}
                  </>
                )}
              </>
            )}

            {/* SOURCE: CUSTOM URL (GitLab, Bitbucket, Codeberg, self-hosted, SSH/HTTPS...) */}
            {remoteSource === "custom" && (
              <form className="section-card" onSubmit={(e) => void handleCloneCustomUrl(e)}>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Clone n'importe quel dépôt Git via son URL HTTPS ou SSH (GitLab, Bitbucket,
                  Codeberg, serveur privé…).
                </div>

                <label className="field">
                  <span className="field-label">URL du dépôt Git</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="https://gitlab.com/org/projet.git ou git@host:org/projet.git"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                  />
                </label>

                <div className="add-clone-bar">
                  <div className="field" style={{ flex: 1 }}>
                    <span className="field-label">Dossier de destination</span>
                    <div className="path-picker-row">
                      <input
                        type="text"
                        className="text-input"
                        style={{ flex: 1 }}
                        value={cloneDir}
                        onChange={(e) => setCloneDir(e.target.value)}
                        placeholder="/Users/.../Projects"
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={async () => {
                          const picked = await pickDirectory("Choisir le dossier de destination");
                          if (picked) setCloneDir(picked);
                        }}
                      >
                        <FolderOpen size={13} />
                      </button>
                    </div>
                  </div>

                  <label className="field" style={{ width: 190 }}>
                    <span className="field-label">Nom du dossier</span>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="auto depuis l'URL"
                      value={customFolderTouched ? customFolderName : effectiveCustomFolder}
                      onChange={(e) => {
                        setCustomFolderTouched(true);
                        setCustomFolderName(e.target.value);
                      }}
                    />
                  </label>
                </div>

                {cloneDir.trim() && effectiveCustomFolder && (
                  <div className="provider-sub" style={{ fontFamily: "ui-monospace, monospace" }}>
                    Chemin final :{" "}
                    <strong>{formatCompactPath(joinPath(cloneDir, effectiveCustomFolder))}</strong>
                  </div>
                )}

                {existingDiskConflict && (
                  <div className="add-inline-notice warn">
                    <AlertCircle size={15} />
                    <div style={{ flex: 1 }}>
                      Un dépôt Git existe déjà dans{" "}
                      <code>{formatCompactPath(existingDiskConflict.targetPath)}</code>.
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => void handleAddLocalPath(existingDiskConflict.targetPath)}
                    >
                      Ajouter directement
                    </button>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={
                      busy || !customUrl.trim() || !cloneDir.trim() || !effectiveCustomFolder
                    }
                  >
                    {cloningKey === "custom" ? (
                      <Loader2 size={14} className="spin" />
                    ) : (
                      <Download size={14} />
                    )}
                    {cloningKey === "custom" ? "Clonage…" : "Cloner et ajouter"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      <div className="dialog-footer">
        {tab === "remote" && remoteSource === "gitnook" && gitnookConnected && (
          <span className="provider-sub" style={{ marginRight: "auto" }}>
            Connecté à <strong>{config.gitnook.url}</strong>
            {config.gitnook.username ? ` (@${config.gitnook.username})` : ""}
          </span>
        )}
        {tab === "remote" && remoteSource === "github" && ghLocal?.authenticated && (
          <span className="provider-sub" style={{ marginRight: "auto" }}>
            GitHub via <strong>{ghLocal.source}</strong>
            {ghLocal.username ? ` (@${ghLocal.username})` : ""}
          </span>
        )}
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => dialogRef.current?.close()}
        >
          Fermer
        </button>
      </div>
    </dialog>
  );
}
