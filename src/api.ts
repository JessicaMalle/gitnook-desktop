import { invoke } from "@tauri-apps/api/core";
import type {
  AiCommitResult,
  AiPlanResponse,
  AppConfig,
  CliAvailability,
  CommitInfo,
  ExecutedCommit,
  GitHubLinkResult,
  GitHubLocalConfig,
  GitNookConnectionInfo,
  MultiPushResult,
  PathInspection,
  PlannedCommit,
  RemoteRepoItem,
  RepoStatus,
} from "./types";

export const api = {
  loadConfig: () => invoke<AppConfig>("load_config"),
  saveConfig: (config: AppConfig) => invoke<AppConfig>("save_config", { config }),
  addProject: (path: string) => invoke<AppConfig>("add_project", { path }),
  getDefaultCloneDir: () => invoke<string>("get_default_clone_dir"),
  inspectDirectory: (path: string) => invoke<PathInspection>("inspect_directory", { path }),
  initGitRepo: (params: {
    parentDir: string;
    folderName?: string | null;
    defaultBranch: string;
    createReadme: boolean;
    initialCommit: boolean;
  }) =>
    invoke<AppConfig>("init_git_repo", {
      parentDir: params.parentDir,
      folderName: params.folderName ?? null,
      defaultBranch: params.defaultBranch,
      createReadme: params.createReadme,
      initialCommit: params.initialCommit,
    }),
  removeProject: (id: string) => invoke<AppConfig>("remove_project", { id }),
  setProjectPushTarget: (id: string, target: string) =>
    invoke<AppConfig>("set_project_push_target", { id, target }),
  setProjectIcon: (id: string, sourcePath: string) =>
    invoke<AppConfig>("set_project_icon", { id, sourcePath }),
  clearProjectIcon: (id: string) => invoke<AppConfig>("clear_project_icon", { id }),
  setProjectColor: (id: string, color: string) =>
    invoke<AppConfig>("set_project_color", { id, color }),
  setProjectLucideIcon: (id: string, iconName: string | null) =>
    invoke<AppConfig>("set_project_lucide_icon", { id, iconName }),
  getProjectIcons: () => invoke<Record<string, string>>("get_project_icons"),

  getRepoStatus: (repoPath: string) =>
    invoke<RepoStatus>("get_repo_status", { repoPath }),
  getFileDiff: (repoPath: string, filePath: string, status: string) =>
    invoke<string>("get_file_diff", { repoPath, filePath, status }),
  getCommitHistory: (repoPath: string, limit = 40) =>
    invoke<CommitInfo[]>("get_commit_history", { repoPath, limit }),
  getCommitDiff: (repoPath: string, hash: string) =>
    invoke<string>("get_commit_diff", { repoPath, hash }),

  planAiCommits: (repoPath?: string) =>
    invoke<AiPlanResponse>("plan_ai_commits", { repoPath: repoPath ?? null }),
  executeCommitPlan: (repoPath: string, commits: PlannedCommit[]) =>
    invoke<ExecutedCommit[]>("execute_commit_plan", { repoPath, commits }),
  aiCommitNow: (repoPath?: string) =>
    invoke<AiCommitResult>("ai_commit_now", { repoPath: repoPath ?? null }),

  addRemote: (repoPath: string, name: string, url: string) =>
    invoke<void>("add_remote", { repoPath, name, url }),
  setRemoteUrl: (repoPath: string, name: string, url: string) =>
    invoke<void>("set_remote_url", { repoPath, name, url }),
  removeRemote: (repoPath: string, name: string) =>
    invoke<void>("remove_remote", { repoPath, name }),

  gitFetchAll: (repoPath: string) => invoke<string>("git_fetch_all", { repoPath }),
  gitPush: (repoPath?: string, target?: string) =>
    invoke<MultiPushResult>("git_push", { repoPath: repoPath ?? null, target: target ?? null }),
  gitPull: (repoPath?: string, remote?: string) =>
    invoke<string>("git_pull", { repoPath: repoPath ?? null, remote: remote ?? null }),

  testGitnookConnection: (url: string, token: string) =>
    invoke<GitNookConnectionInfo>("test_gitnook_connection", { url, token }),
  linkGitnookRepo: (params: {
    repoPath: string;
    remoteName: string;
    repoName: string;
    description: string;
    isPrivate: boolean;
    protocol: "http" | "ssh";
  }) => invoke<string>("link_gitnook_repo", params),
  listGitnookRepos: () => invoke<RemoteRepoItem[]>("list_gitnook_repos"),

  detectGithubConfig: () => invoke<GitHubLocalConfig>("detect_github_config"),
  testGithubConnection: (token: string) =>
    invoke<string>("test_github_connection", { token }),
  linkGithubRepo: (params: {
    repoPath: string;
    remoteName: string;
    repoName: string;
    description: string;
    isPrivate: boolean;
    protocol: "https" | "ssh";
  }) => invoke<GitHubLinkResult>("link_github_repo", params),
  listGithubRepos: () => invoke<RemoteRepoItem[]>("list_github_repos"),
  searchGithubRepos: (query: string) => invoke<RemoteRepoItem[]>("search_github_repos", { query }),
  cloneRemoteRepo: (params: { url: string; parentDir: string; folderName: string }) =>
    invoke<AppConfig>("clone_remote_repo", params),

  checkCliAvailability: () => invoke<CliAvailability>("check_cli_availability"),
};
