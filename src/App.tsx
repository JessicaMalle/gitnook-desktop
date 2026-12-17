import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { api } from "./api";
import { AddProjectModal } from "./components/AddProjectModal";
import { CommitPreviewModal } from "./components/CommitPreviewModal";
import { DiffViewer } from "./components/DiffViewer";
import { ProjectAppearanceModal } from "./components/ProjectAppearanceModal";
import { ProjectRail } from "./components/ProjectRail";
import { ProjectsMenuModal } from "./components/ProjectsMenuModal";
import { RemotesModal } from "./components/RemotesModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar, type SidebarTab } from "./components/Sidebar";
import type {
  AppConfig,
  ChangedFile,
  CliAvailability,
  CommitInfo,
  PlannedCommit,
  ProjectOpState,
  PushFeedback,
  RepoStatus,
} from "./types";

interface ToastState {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

const DEFAULT_OP: ProjectOpState = {
  committing: false,
  pushing: false,
  pulling: false,
  fetching: false,
};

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
  const [opsByProject, setOpsByProject] = useState<Record<string, ProjectOpState>>({});
  const [projectIcons, setProjectIcons] = useState<Record<string, string>>({});
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__);

  useEffect(() => {
    getVersion()
      .then((v) => setAppVersion(v))
      .catch(() => {});
  }, []);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [remotesOpen, setRemotesOpen] = useState(false);
  const [projectsMenuOpen, setProjectsMenuOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [appearanceProjectId, setAppearanceProjectId] = useState<string | null>(null);
  const [previewPlan, setPreviewPlan] = useState<{
    projectId: string;
    projectName: string;
    repoPath: string;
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

  const appearanceProject = useMemo(
    () => config?.projects.find((p) => p.id === appearanceProjectId) ?? null,
    [config, appearanceProjectId],
  );

  const activeProjectIdRef = useRef<string | null>(null);
  const activeProjectPathRef = useRef<string | null>(null);
  activeProjectIdRef.current = activeProject?.id ?? null;
  activeProjectPathRef.current = activeProject?.path ?? null;

  const opsRef = useRef(opsByProject);
  opsRef.current = opsByProject;

  const patchProjectOp = useCallback((projectId: string, patch: Partial<ProjectOpState>) => {
    setOpsByProject((prev) => {
      const current = prev[projectId] ?? DEFAULT_OP;
      return {
        ...prev,
        [projectId]: { ...current, ...patch },
      };
    });
  }, []);

  const activeOp = activeProject ? opsByProject[activeProject.id] ?? DEFAULT_OP : DEFAULT_OP;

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
      if (activeProjectPathRef.current !== repoPath) return;
      setRefreshing(true);
      try {
        const [nextStatus, nextHistory] = await Promise.all([
          api.getRepoStatus(repoPath),
          api.getCommitHistory(repoPath, 50),
        ]);
        if (activeProjectPathRef.current !== repoPath) return;
        setStatus(nextStatus);
        setHistory(nextHistory);
        setSelectedFile((prev) => {
          if (!prev) return nextStatus.files[0] ?? null;
          return nextStatus.files.find((f) => f.path === prev.path) ?? nextStatus.files[0] ?? null;
        });
      } catch (err) {
        if (activeProjectPathRef.current === repoPath) {
          showToast({ kind: "error", title: "Erreur Git", detail: String(err) });
        }
      } finally {
        if (activeProjectPathRef.current === repoPath) {
          setRefreshing(false);
        }
      }
    },
    [showToast],
  );

  useEffect(() => {
    api
      .loadConfig()
      .then(setConfig)
      .catch((err) => {
        showToast({ kind: "error", title: "Erreur initialisation", detail: String(err) });
      });

    api
      .getProjectIcons()
      .then(setProjectIcons)
      .catch(() => {});

    api
      .checkCliAvailability()
      .then(setCli)
      .catch(() => {});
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
    setDiffText("");
    void refreshRepo(activeProject.path);
  }, [activeProject?.path, refreshRepo]);

  useEffect(() => {
    if (!activeProject) return;
    const repoPath = activeProject.path;
    if (tab === "changes" && selectedFile) {
      setDiffLoading(true);
      api
        .getFileDiff(repoPath, selectedFile.path, selectedFile.status)
        .then((text) => {
          if (activeProjectPathRef.current === repoPath) setDiffText(text);
        })
        .catch((err) => {
          if (activeProjectPathRef.current === repoPath) {
            setDiffText(`Erreur chargement diff : ${String(err)}`);
          }
        })
        .finally(() => {
          if (activeProjectPathRef.current === repoPath) setDiffLoading(false);
        });
    } else if (tab === "history" && selectedCommit) {
      setDiffLoading(true);
      api
        .getCommitDiff(repoPath, selectedCommit.hash)
        .then((text) => {
          if (activeProjectPathRef.current === repoPath) setDiffText(text);
        })
        .catch((err) => {
          if (activeProjectPathRef.current === repoPath) {
            setDiffText(`Erreur chargement commit : ${String(err)}`);
          }
        })
        .finally(() => {
          if (activeProjectPathRef.current === repoPath) setDiffLoading(false);
        });
    } else {
      setDiffText("");
    }
  }, [activeProject, tab, selectedFile, selectedCommit]);

  useEffect(() => {
    if (!activeProject) return;
    const repoPath = activeProject.path;
    const onFocus = () => void refreshRepo(repoPath);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshRepo(repoPath);
      }
    }, 8000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [activeProject, refreshRepo]);

  const handleAiCommit = useCallback(async () => {
    if (!activeProject || !config) return;
    const target = activeProject;
    if (opsRef.current[target.id]?.committing) return;

    patchProjectOp(target.id, { committing: true, badge: undefined });
    try {
      if (config.preview_before_commit) {
        const plan = await api.planAiCommits(target.path);
        setPreviewPlan({
          projectId: target.id,
          projectName: target.name,
          repoPath: target.path,
          modelUsed: plan.model_used,
          commits: plan.commits,
        });
        patchProjectOp(target.id, { committing: false });
      } else {
        const res = await api.aiCommitNow(target.path);
        const summary = res.commits.map((c) => `${c.hash} ${c.message}`).join(" • ");
        const isBackground = activeProjectIdRef.current !== target.id;
        patchProjectOp(target.id, {
          committing: false,
          badge: isBackground ? "done" : undefined,
        });
        showToast({
          kind: "success",
          title: `[${target.name}] ${res.commits.length} commit${res.commits.length > 1 ? "s" : ""} créé${res.commits.length > 1 ? "s" : ""} (${res.model_used})`,
          detail: summary,
        });
        if (!isBackground) await refreshRepo(target.path);
      }
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        committing: false,
        badge: isBackground ? "error" : undefined,
      });
      showToast({
        kind: "error",
        title: `[${target.name}] Échec Commit IA`,
        detail: String(err),
      });
    }
  }, [activeProject, config, patchProjectOp, refreshRepo, showToast]);

  const handleConfirmPreview = async (commits: PlannedCommit[]) => {
    if (!previewPlan) return;
    const target = previewPlan;
    setPreviewPlan(null);
    patchProjectOp(target.projectId, { committing: true, badge: undefined });
    try {
      const executed = await api.executeCommitPlan(target.repoPath, commits);
      const isBackground = activeProjectIdRef.current !== target.projectId;
      patchProjectOp(target.projectId, {
        committing: false,
        badge: isBackground ? "done" : undefined,
      });
      showToast({
        kind: "success",
        title: `[${target.projectName}] ${executed.length} commit${executed.length > 1 ? "s" : ""} créé${executed.length > 1 ? "s" : ""}`,
        detail: executed.map((c) => `${c.hash} ${c.message}`).join(" • "),
      });
      if (!isBackground) await refreshRepo(target.repoPath);
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.projectId;
      patchProjectOp(target.projectId, {
        committing: false,
        badge: isBackground ? "error" : undefined,
      });
      showToast({
        kind: "error",
        title: `[${target.projectName}] Échec création commits`,
        detail: String(err),
      });
    }
  };

  const handleManualCommit = async (message: string, files: string[]): Promise<boolean> => {
    if (!activeProject) return false;
    const target = activeProject;
    if (opsRef.current[target.id]?.committing) return false;

    patchProjectOp(target.id, { committing: true, badge: undefined });
    try {
      const executed = await api.executeCommitPlan(target.path, [{ message, files }]);
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        committing: false,
        badge: isBackground ? "done" : undefined,
      });
      showToast({
        kind: "success",
        title: `[${target.name}] Commit manuel créé`,
        detail: executed.map((c) => `${c.hash} ${c.message}`).join(" • "),
      });
      if (!isBackground) await refreshRepo(target.path);
      return true;
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        committing: false,
        badge: isBackground ? "error" : undefined,
      });
      showToast({
        kind: "error",
        title: `[${target.name}] Échec commit manuel`,
        detail: String(err),
      });
      return false;
    }
  };

  const handlePush = useCallback(async () => {
    if (!activeProject) return;
    const target = activeProject;
    if (opsRef.current[target.id]?.pushing) return;

    patchProjectOp(target.id, { pushing: true, badge: undefined });
    try {
      const pushTarget = target.push_target || "__all__";
      const res = await api.gitPush(target.path, pushTarget);
      const anyFail = res.results.some((r) => !r.ok);
      const allFail = res.results.every((r) => !r.ok);
      const feedback: PushFeedback = {
        status: allFail ? "error" : anyFail ? "partial" : "success",
        branch: res.branch,
        outcomes: res.results,
        timestamp: Date.now(),
      };
      const detail = res.results
        .map((r) => `${r.remote} ${r.ok ? "✓" : "✗"} (${r.summary})`)
        .join(" • ");

      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        pushing: false,
        lastPush: feedback,
        badge: isBackground ? (allFail ? "error" : "done") : undefined,
      });

      showToast({
        kind: allFail ? "error" : "success",
        title: allFail
          ? `[${target.name}] Échec Push sur ${res.branch}`
          : anyFail
            ? `[${target.name}] Push partiel sur ${res.branch}`
            : `[${target.name}] Push réussi sur ${res.branch}`,
        detail,
      });
      if (!isBackground) await refreshRepo(target.path);
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.id;
      const errFeedback: PushFeedback = {
        status: "error",
        branch: status?.branch ?? "main",
        outcomes: [{ remote: target.push_target || "remote", ok: false, summary: String(err) }],
        timestamp: Date.now(),
      };
      patchProjectOp(target.id, {
        pushing: false,
        lastPush: errFeedback,
        badge: isBackground ? "error" : undefined,
      });
      showToast({
        kind: "error",
        title: `[${target.name}] Échec Push`,
        detail: String(err),
      });
    }
  }, [activeProject, patchProjectOp, refreshRepo, showToast, status?.branch]);

  const handlePull = async (remote?: string) => {
    if (!activeProject) return;
    const target = activeProject;
    if (opsRef.current[target.id]?.pulling) return;

    patchProjectOp(target.id, { pulling: true, badge: undefined });
    try {
      const res = await api.gitPull(target.path, remote);
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        pulling: false,
        badge: isBackground ? "done" : undefined,
      });
      showToast({ kind: "success", title: `[${target.name}] Pull terminé`, detail: res });
      if (!isBackground) await refreshRepo(target.path);
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        pulling: false,
        badge: isBackground ? "error" : undefined,
      });
      showToast({ kind: "error", title: `[${target.name}] Échec Pull`, detail: String(err) });
    }
  };

  const handleFetchAll = async () => {
    if (!activeProject) return;
    const target = activeProject;
    if (opsRef.current[target.id]?.fetching) return;

    patchProjectOp(target.id, { fetching: true, badge: undefined });
    try {
      const msg = await api.gitFetchAll(target.path);
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        fetching: false,
        badge: isBackground ? "done" : undefined,
      });
      showToast({ kind: "success", title: `[${target.name}] Fetch terminé`, detail: msg });
      if (!isBackground) await refreshRepo(target.path);
    } catch (err) {
      const isBackground = activeProjectIdRef.current !== target.id;
      patchProjectOp(target.id, {
        fetching: false,
        badge: isBackground ? "error" : undefined,
      });
      showToast({
        kind: "error",
        title: `[${target.name}] Fetch partiel / erreur`,
        detail: String(err),
      });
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setProjectsMenuOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleAddProject = () => {
    setAddProjectOpen(true);
  };

  const handlePickProjectIcon = async (projectId: string) => {
    try {
      const selected = await openDialog({
        directory: false,
        multiple: false,
        title: "Choisir une image pour le projet",
        filters: [
          {
            name: "Images",
            extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg"],
          },
        ],
      });
      if (typeof selected === "string" && selected) {
        const nextCfg = await api.setProjectIcon(projectId, selected);
        setConfig(nextCfg);
        setProjectIcons(await api.getProjectIcons());
        showToast({ kind: "success", title: "Image du projet mise à jour" });
      }
    } catch (err) {
      showToast({
        kind: "error",
        title: "Impossible d'enregistrer l'image",
        detail: String(err),
      });
    }
  };

  const handleClearProjectIcon = async (projectId: string) => {
    try {
      const nextCfg = await api.clearProjectIcon(projectId);
      setConfig(nextCfg);
      setProjectIcons((prev) => {
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
      showToast({ kind: "success", title: "Image du projet retirée" });
    } catch (err) {
      showToast({
        kind: "error",
        title: "Impossible de retirer l'image",
        detail: String(err),
      });
    }
  };

  const handleSetProjectColor = async (projectId: string, color: string) => {
    try {
      const nextCfg = await api.setProjectColor(projectId, color);
      setConfig(nextCfg);
    } catch (err) {
      showToast({
        kind: "error",
        title: "Impossible de changer la couleur",
        detail: String(err),
      });
    }
  };

  const handleSetProjectLucideIcon = async (projectId: string, iconName: string | null) => {
    try {
      const nextCfg = await api.setProjectLucideIcon(projectId, iconName);
      setConfig(nextCfg);
      setProjectIcons((prev) => {
        if (!(projectId in prev)) return prev;
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
    } catch (err) {
      showToast({
        kind: "error",
        title: "Impossible de changer l'icône",
        detail: String(err),
      });
    }
  };

  const handleSelectProject = async (id: string) => {
    if (!config) return;
    patchProjectOp(id, { badge: undefined });
    const nextCfg = { ...config, active_project_id: id };
    setConfig(nextCfg);
    await api.saveConfig(nextCfg);
  };

  const handlePushTargetChange = async (target: string) => {
    if (!activeProject) return;
    const nextCfg = await api.setProjectPushTarget(activeProject.id, target);
    setConfig(nextCfg);
  };

  const handleRemoveProject = async (projectId: string) => {
    const nextCfg = await api.removeProject(projectId);
    setConfig(nextCfg);
    setProjectIcons((prev) => {
      if (!(projectId in prev)) return prev;
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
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
        opsByProject={opsByProject}
        initialsMode={config?.initials_mode ?? "smart"}
        projectIcons={projectIcons}
        theme={config?.theme ?? "system"}
        version={appVersion}
        onSelectProject={(id) => void handleSelectProject(id)}
        onOpenProjectsMenu={() => setProjectsMenuOpen(true)}
        onAddProject={handleAddProject}
        onCustomizeProject={(id) => setAppearanceProjectId(id)}
        onPickProjectIcon={(id) => void handlePickProjectIcon(id)}
        onResetProjectVisual={(id) => void handleSetProjectLucideIcon(id, null)}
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
        committing={activeOp.committing}
        pushing={activeOp.pushing}
        pulling={activeOp.pulling}
        fetching={activeOp.fetching}
        refreshing={refreshing}
        lastPush={activeOp.lastPush}
        onDismissPushFeedback={() =>
          activeProject && patchProjectOp(activeProject.id, { lastPush: undefined })
        }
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
        onOpenProjectsMenu={() => setProjectsMenuOpen(true)}
        onRemoveActiveProject={() => activeProject && void handleRemoveProject(activeProject.id)}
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
          version={appVersion}
          projectIcons={projectIcons}
          onCustomizeProject={(id) => setAppearanceProjectId(id)}
          onPickProjectIcon={(id) => void handlePickProjectIcon(id)}
          onResetProjectVisual={(id) => void handleSetProjectLucideIcon(id, null)}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => void handleSaveSettings(next)}
        />
      )}

      {config && (
        <ProjectAppearanceModal
          open={Boolean(appearanceProject)}
          project={appearanceProject}
          initialsMode={config.initials_mode ?? "smart"}
          iconUrl={appearanceProject ? projectIcons[appearanceProject.id] : undefined}
          onClose={() => setAppearanceProjectId(null)}
          onSetColor={(id, color) => void handleSetProjectColor(id, color)}
          onSetLucideIcon={(id, iconName) => void handleSetProjectLucideIcon(id, iconName)}
          onPickImage={(id) => void handlePickProjectIcon(id)}
          onClearImage={(id) => void handleClearProjectIcon(id)}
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

      <ProjectsMenuModal
        open={projectsMenuOpen}
        projects={config?.projects ?? []}
        activeProjectId={activeProject?.id ?? null}
        opsByProject={opsByProject}
        initialsMode={config?.initials_mode ?? "smart"}
        projectIcons={projectIcons}
        onClose={() => setProjectsMenuOpen(false)}
        onSelectProject={(id) => void handleSelectProject(id)}
        onAddProject={handleAddProject}
        onCustomizeProject={(id) => setAppearanceProjectId(id)}
        onRemoveProject={(id) => void handleRemoveProject(id)}
      />

      {config && (
        <AddProjectModal
          open={addProjectOpen}
          config={config}
          onClose={() => setAddProjectOpen(false)}
          onConfigUpdated={(nextCfg) => setConfig(nextCfg)}
          onSelectProject={(id) => void handleSelectProject(id)}
          onOpenSettings={() => setSettingsOpen(true)}
          onNotify={(kind, title, detail) => showToast({ kind, title, detail })}
        />
      )}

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
