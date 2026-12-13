import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open as openFolderDialog } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { api } from "./api";
import { CommitPreviewModal } from "./components/CommitPreviewModal";
import { DiffViewer } from "./components/DiffViewer";
import { ProjectRail } from "./components/ProjectRail";
import { RemotesModal } from "./components/RemotesModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar, type SidebarTab } from "./components/Sidebar";
import type {
  AppConfig,
  ChangedFile,
  CliAvailability,
  CommitInfo,
  PlannedCommit,
  RepoStatus,
} from "./types";

interface ToastState {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [cli, setCli] = useState<CliAvailability | null>(null);
  const [status, setStatus] = useState<RepoStatus | null>(null);
  const [history, setHistory] = useState<CommitInfo[]>([]);
  const [tab, setTab] = useState<SidebarTab>("changes");

  const [selectedFile, setSelectedFile] = useState<ChangedFile | null>(null);
  const [selectedCommit, setSelectedCommit] = useState<CommitInfo | null>(null);
  const [diffText, setDiffText] = useState("");
  const [diffLoading, setDiffLoading] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [fetching, setFetching] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [remotesOpen, setRemotesOpen] = useState(false);
  const [previewPlan, setPreviewPlan] = useState<{
    modelUsed: string;
    commits: PlannedCommit[];
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const activeProject = useMemo(() => {
    if (!config) return null;
    return (
      config.projects.find((p) => p.id === config.active_project_id) ??
      config.projects[0] ??
      null
    );
  }, [config]);

  const activeModelLabel = useMemo(() => {
    if (!config) return "…";
    if (config.ai_model.trim()) return config.ai_model.trim();
    switch (config.ai_provider) {
      case "agy":
        return cli?.agy_lightest_model ?? "gemini-4-hydrogen-low";
      case "claude":
        return cli?.claude_lightest_model ?? "haiku";
      case "gemini_api":
        return cli?.gemini_lightest_model ?? "gemini-2.5-flash-lite";
      case "anthropic_api":
        return cli?.anthropic_lightest_model ?? "claude-haiku-4-5";
      case "open_ai_api":
        return cli?.openai_lightest_model ?? "gpt-4.1-nano";
    }
  }, [config, cli]);

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!config) return;
    document.documentElement.setAttribute("data-theme", config.theme);
  }, [config?.theme]);

  const refreshRepo = useCallback(
    async (repoPath: string) => {
      setRefreshing(true);
      try {
        const [nextStatus, nextHistory] = await Promise.all([
          api.getRepoStatus(repoPath),
          api.getCommitHistory(repoPath, 50),
        ]);
        setStatus(nextStatus);
        setHistory(nextHistory);
        setSelectedFile((prev) => {
          if (!prev) return nextStatus.files[0] ?? null;
          return nextStatus.files.find((f) => f.path === prev.path) ?? nextStatus.files[0] ?? null;
        });
      } catch (err) {
        showToast({ kind: "error", title: "Erreur Git", detail: String(err) });
      } finally {
        setRefreshing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    (async () => {
      try {
        const [cfg, avail] = await Promise.all([
          api.loadConfig(),
          api.checkCliAvailability(),
        ]);
        setConfig(cfg);
        setCli(avail);
      } catch (err) {
        showToast({ kind: "error", title: "Erreur initialisation", detail: String(err) });
      }
    })();
  }, [showToast]);

  useEffect(() => {
    if (!activeProject) {
      setStatus(null);
      setHistory([]);
      setSelectedFile(null);
      setSelectedCommit(null);
      setDiffText("");
      return;
    }
    setSelectedCommit(null);
    setSelectedFile(null);
    void refreshRepo(activeProject.path);
  }, [activeProject?.path, refreshRepo]);

  useEffect(() => {
    if (!activeProject) return;
    if (tab === "changes" && selectedFile) {
      setDiffLoading(true);
      api
        .getFileDiff(activeProject.path, selectedFile.path, selectedFile.status)
        .then(setDiffText)
        .catch((err) => setDiffText(`Erreur chargement diff : ${String(err)}`))
        .finally(() => setDiffLoading(false));
    } else if (tab === "history" && selectedCommit) {
      setDiffLoading(true);
      api
        .getCommitDiff(activeProject.path, selectedCommit.hash)
        .then(setDiffText)
        .catch((err) => setDiffText(`Erreur chargement commit : ${String(err)}`))
        .finally(() => setDiffLoading(false));
    } else {
      setDiffText("");
    }
  }, [activeProject, tab, selectedFile, selectedCommit]);

  useEffect(() => {
    if (!activeProject) return;
    const onFocus = () => void refreshRepo(activeProject.path);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshRepo(activeProject.path);
      }
    }, 8000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [activeProject, refreshRepo]);

  const handleAiCommit = useCallback(async () => {
    if (!activeProject || !config || committing) return;
    setCommitting(true);
    try {
      if (config.preview_before_commit) {
        const plan = await api.planAiCommits(activeProject.path);
        setPreviewPlan({ modelUsed: plan.model_used, commits: plan.commits });
      } else {
        const res = await api.aiCommitNow(activeProject.path);
        const summary = res.commits.map((c) => `${c.hash} ${c.message}`).join(" • ");
        showToast({
          kind: "success",
          title: `${res.commits.length} commit${res.commits.length > 1 ? "s" : ""} créé${res.commits.length > 1 ? "s" : ""} (${res.model_used})`,
          detail: summary,
        });
        await refreshRepo(activeProject.path);
      }
    } catch (err) {
      showToast({ kind: "error", title: "Échec Commit IA", detail: String(err) });
    } finally {
      setCommitting(false);
    }
  }, [activeProject, config, committing, refreshRepo, showToast]);

  const handleConfirmPreview = async (commits: PlannedCommit[]) => {
    if (!activeProject) return;
    setPreviewPlan(null);
    setCommitting(true);
    try {
      const executed = await api.executeCommitPlan(activeProject.path, commits);
      showToast({
        kind: "success",
        title: `${executed.length} commit${executed.length > 1 ? "s" : ""} créé${executed.length > 1 ? "s" : ""}`,
        detail: executed.map((c) => `${c.hash} ${c.message}`).join(" • "),
      });
      await refreshRepo(activeProject.path);
    } catch (err) {
      showToast({ kind: "error", title: "Échec création commits", detail: String(err) });
    } finally {
      setCommitting(false);
    }
  };

  const handleManualCommit = async (message: string, files: string[]): Promise<boolean> => {
    if (!activeProject || committing) return false;
    setCommitting(true);
    try {
      const executed = await api.executeCommitPlan(activeProject.path, [{ message, files }]);
      showToast({
        kind: "success",
        title: "Commit manuel créé",
        detail: executed.map((c) => `${c.hash} ${c.message}`).join(" • "),
      });
      await refreshRepo(activeProject.path);
      return true;
    } catch (err) {
      showToast({ kind: "error", title: "Échec commit manuel", detail: String(err) });
      return false;
    } finally {
      setCommitting(false);
    }
  };

  const handlePush = useCallback(async () => {
    if (!activeProject || pushing) return;
    setPushing(true);
    try {
      const target = activeProject.push_target || "__all__";
      const res = await api.gitPush(activeProject.path, target);
      const anyFail = res.results.some((r) => !r.ok);
      const allFail = res.results.every((r) => !r.ok);
      const detail = res.results
        .map((r) => `${r.remote} ${r.ok ? "✓" : "✗"} (${r.summary})`)
        .join(" • ");

      showToast({
        kind: allFail ? "error" : "success",
        title: allFail
          ? `Échec Push sur ${res.branch}`
          : anyFail
            ? `Push partiel sur ${res.branch}`
            : `Push réussi sur ${res.branch}`,
        detail,
      });
      await refreshRepo(activeProject.path);
    } catch (err) {
      showToast({ kind: "error", title: "Échec Push", detail: String(err) });
    } finally {
      setPushing(false);
    }
  }, [activeProject, pushing, refreshRepo, showToast]);

  const handlePull = async (remote?: string) => {
    if (!activeProject || pulling) return;
    setPulling(true);
    try {
      const res = await api.gitPull(activeProject.path, remote);
      showToast({ kind: "success", title: "Pull terminé", detail: res });
      await refreshRepo(activeProject.path);
    } catch (err) {
      showToast({ kind: "error", title: "Échec Pull", detail: String(err) });
    } finally {
      setPulling(false);
    }
  };

  const handleFetchAll = async () => {
    if (!activeProject || fetching) return;
    setFetching(true);
    try {
      const msg = await api.gitFetchAll(activeProject.path);
      showToast({ kind: "success", title: "Fetch terminé", detail: msg });
      await refreshRepo(activeProject.path);
    } catch (err) {
      showToast({ kind: "error", title: "Fetch partiel / erreur", detail: String(err) });
    } finally {
      setFetching(false);
    }
  };

  const actionsRef = useRef({ handleAiCommit, handlePush });
  actionsRef.current = { handleAiCommit, handlePush };

  useEffect(() => {
    const unlistenCommit = listen("tray-ai-commit", () => {
      void actionsRef.current.handleAiCommit();
    });
    const unlistenPush = listen("tray-push", () => {
      void actionsRef.current.handlePush();
    });
    return () => {
      void unlistenCommit.then((f) => f());
      void unlistenPush.then((f) => f());
    };
  }, []);

  const handleAddProject = async () => {
    try {
      const selected = await openFolderDialog({
        directory: true,
        multiple: false,
        title: "Choisir un dépôt Git",
      });
      if (typeof selected === "string" && selected) {
        const nextCfg = await api.addProject(selected);
        setConfig(nextCfg);
      }
    } catch (err) {
      showToast({ kind: "error", title: "Impossible d'ajouter le dépôt", detail: String(err) });
    }
  };

  const handleSelectProject = async (id: string) => {
    if (!config) return;
    const nextCfg = { ...config, active_project_id: id };
    setConfig(nextCfg);
    await api.saveConfig(nextCfg);
  };

  const handlePushTargetChange = async (target: string) => {
    if (!activeProject) return;
    const nextCfg = await api.setProjectPushTarget(activeProject.id, target);
    setConfig(nextCfg);
  };

  const handleRemoveActiveProject = async () => {
    if (!activeProject) return;
    const nextCfg = await api.removeProject(activeProject.id);
    setConfig(nextCfg);
  };

  const handleCycleTheme = async () => {
    if (!config) return;
    const order: AppConfig["theme"][] = ["system", "light", "dark"];
    const nextTheme = order[(order.indexOf(config.theme) + 1) % order.length];
    const nextCfg = { ...config, theme: nextTheme };
    setConfig(nextCfg);
    await api.saveConfig(nextCfg);
  };

  const handleSaveSettings = async (nextCfg: AppConfig) => {
    const saved = await api.saveConfig(nextCfg);
    setConfig(saved);
    showToast({ kind: "success", title: "Réglages enregistrés" });
  };

  const diffTitle =
    tab === "history" && selectedCommit
      ? `${selectedCommit.short_hash} — ${selectedCommit.message}`
      : selectedFile?.path ?? "";
  const diffSubtitle =
    tab === "history" && selectedCommit
      ? `${selectedCommit.author} • ${selectedCommit.date_relative}`
      : selectedFile
        ? `Statut : ${selectedFile.status}`
        : undefined;

  return (
    <div className="app-shell">
      <ProjectRail
        projects={config?.projects ?? []}
        activeProjectId={activeProject?.id ?? null}
        theme={config?.theme ?? "system"}
        onSelectProject={(id) => void handleSelectProject(id)}
        onAddProject={() => void handleAddProject()}
        onCycleTheme={() => void handleCycleTheme()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <Sidebar
        status={status}
        history={history}
        tab={tab}
        selectedFile={selectedFile}
        selectedCommit={selectedCommit}
        activeModelLabel={activeModelLabel}
        pushTarget={activeProject?.push_target ?? "__all__"}
        committing={committing}
        pushing={pushing}
        pulling={pulling}
        fetching={fetching}
        refreshing={refreshing}
        onTabChange={(next) => {
          setTab(next);
          if (next === "history" && !selectedCommit && history[0]) {
            setSelectedCommit(history[0]);
          }
        }}
        onSelectFile={(f) => {
          setSelectedCommit(null);
          setSelectedFile(f);
        }}
        onSelectCommit={(c) => {
          setSelectedFile(null);
          setSelectedCommit(c);
        }}
        onPushTargetChange={(t) => void handlePushTargetChange(t)}
        onOpenRemotes={() => setRemotesOpen(true)}
        onFetchAll={() => void handleFetchAll()}
        onAiCommit={() => void handleAiCommit()}
        onManualCommit={handleManualCommit}
        onPush={() => void handlePush()}
        onPull={(remote) => void handlePull(remote)}
        onRefresh={() => activeProject && void refreshRepo(activeProject.path)}
        onRemoveActiveProject={() => void handleRemoveActiveProject()}
      />

      <DiffViewer
        title={diffTitle}
        subtitle={diffSubtitle}
        diffText={diffText}
        loading={diffLoading}
        selectedFile={tab === "changes" ? selectedFile : null}
        selectedCommit={tab === "history" ? selectedCommit : null}
      />

      {config && (
        <SettingsModal
          open={settingsOpen}
          config={config}
          cli={cli}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => void handleSaveSettings(next)}
        />
      )}

      {config && status && (
        <RemotesModal
          open={remotesOpen}
          repoPath={status.repo_path}
          repoName={status.repo_name}
          remotes={status.remotes}
          gitnook={config.gitnook}
          onClose={() => setRemotesOpen(false)}
          onChanged={async () => {
            const fresh = await api.loadConfig();
            setConfig(fresh);
            await refreshRepo(status.repo_path);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onNotify={(kind, title, detail) => showToast({ kind, title, detail })}
        />
      )}

      <CommitPreviewModal
        open={Boolean(previewPlan)}
        modelUsed={previewPlan?.modelUsed ?? ""}
        commits={previewPlan?.commits ?? []}
        onClose={() => setPreviewPlan(null)}
        onConfirm={(commits) => void handleConfirmPreview(commits)}
      />

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.kind === "success" ? (
            <CheckCircle2 size={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
          ) : (
            <AlertCircle size={18} style={{ color: "var(--danger)", flexShrink: 0 }} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 12.5 }}>{toast.title}</div>
            {toast.detail && (
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                {toast.detail}
              </div>
            )}
          </div>
          <button type="button" className="icon-btn-sm" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
export default App;
