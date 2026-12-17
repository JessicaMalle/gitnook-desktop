export type InitialsMode = "smart" | "first_two" | "first_last";

export type AiProvider =
  | "agy"
  | "claude"
  | "gemini_api"
  | "anthropic_api"
  | "open_ai_api";

export interface ProjectEntry {
  id: string;
  name: string;
  path: string;
  color: string;
  push_target: string;
  icon?: string | null;
  lucide_icon?: string | null;
}

export interface GitNookServerConfig {
  url: string;
  username: string;
  token: string;
  ssh_host: string;
  ssh_port: number;
}

export interface GitHubConfig {
  username: string;
  token: string;
}

export interface GitHubLocalConfig {
  detected: boolean;
  authenticated: boolean;
  can_create_repo: boolean;
  username: string;
  source: string;
  preferred_protocol: "https" | "ssh";
  gh_installed: boolean;
  ssh_available: boolean;
}

export interface GitHubLinkResult {
  remote_url: string;
  created: boolean;
  username: string;
}

export interface AppConfig {
  projects: ProjectEntry[];
  active_project_id: string | null;
  ai_provider: AiProvider;
  ai_model: string;
  api_key: string;
  commit_language: string;
  preview_before_commit: boolean;
  theme: "system" | "light" | "dark";
  initials_mode: InitialsMode;
  gitnook: GitNookServerConfig;
  github: GitHubConfig;
  default_clone_dir?: string;
}

export interface PathInspection {
  exists: boolean;
  is_dir: boolean;
  is_git_repo: boolean;
  is_empty: boolean;
}

export interface RemoteRepoItem {
  provider: "gitnook" | "github" | string;
  owner: string;
  name: string;
  full_name: string;
  description: string;
  is_private: boolean;
  default_branch: string;
  http_url: string;
  ssh_url: string;
  updated_at: string;
  language: string;
  stars: number;
}

export interface ChangedFile {
  path: string;
  status: "M" | "A" | "D" | "R" | "??" | string;
  staged: boolean;
  additions: number;
  deletions: number;
}

export interface CommitInfo {
  hash: string;
  short_hash: string;
  message: string;
  author: string;
  date_relative: string;
  is_pushed: boolean;
}

export interface RemoteInfo {
  name: string;
  url: string;
  ahead: number;
  behind: number;
  has_tracking: boolean;
}

export interface RepoStatus {
  repo_path: string;
  repo_name: string;
  branch: string;
  ahead: number;
  behind: number;
  has_upstream: boolean;
  files: ChangedFile[];
  remotes: RemoteInfo[];
}

export interface PlannedCommit {
  message: string;
  files: string[];
}

export interface ExecutedCommit {
  hash: string;
  message: string;
  files: string[];
}

export interface AiPlanResponse {
  model_used: string;
  commits: PlannedCommit[];
}

export interface AiCommitResult {
  model_used: string;
  commits: ExecutedCommit[];
}

export interface RemotePushOutcome {
  remote: string;
  ok: boolean;
  summary: string;
}

export interface MultiPushResult {
  branch: string;
  results: RemotePushOutcome[];
}

export interface GitNookConnectionInfo {
  username: string;
  ssh_host: string;
  ssh_port: number;
}

export interface CliAvailability {
  agy_available: boolean;
  claude_available: boolean;
  agy_lightest_model: string;
  claude_lightest_model: string;
  gemini_lightest_model: string;
  anthropic_lightest_model: string;
  openai_lightest_model: string;
}

export interface PushFeedback {
  status: "success" | "partial" | "error";
  branch: string;
  outcomes: RemotePushOutcome[];
  timestamp: number;
}

export interface ProjectOpState {
  committing: boolean;
  pushing: boolean;
  pulling: boolean;
  fetching: boolean;
  badge?: "done" | "error";
  lastPush?: PushFeedback;
}
