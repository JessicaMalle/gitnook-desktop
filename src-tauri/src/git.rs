use crate::config::{GitHubConfig, GitNookServerConfig};
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangedFile {
    pub path: String,
    pub status: String,
    pub staged: bool,
    pub additions: usize,
    pub deletions: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommitInfo {
    pub hash: String,
    pub short_hash: String,
    pub message: String,
    pub author: String,
    pub date_relative: String,
    pub is_pushed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteInfo {
    pub name: String,
    pub url: String,
    pub ahead: usize,
    pub behind: usize,
    pub has_tracking: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepoStatus {
    pub repo_path: String,
    pub repo_name: String,
    pub branch: String,
    pub ahead: usize,
    pub behind: usize,
    pub has_upstream: bool,
    pub files: Vec<ChangedFile>,
    pub remotes: Vec<RemoteInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlannedCommit {
    pub message: String,
    pub files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutedCommit {
    pub hash: String,
    pub message: String,
    pub files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemotePushOutcome {
    pub remote: String,
    pub ok: bool,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MultiPushResult {
    pub branch: String,
    pub results: Vec<RemotePushOutcome>,
}

pub fn enriched_path() -> String {
    let base = std::env::var("PATH").unwrap_or_default();
    let home = std::env::var("HOME").unwrap_or_default();
    let mut parts = vec![
        format!("{home}/.local/bin"),
        "/opt/homebrew/bin".to_string(),
        "/usr/local/bin".to_string(),
        "/usr/bin".to_string(),
        "/bin".to_string(),
    ];
    if !base.is_empty() {
        parts.push(base);
    }
    parts.join(":")
}

pub fn redact_secrets(input: &str) -> String {
    let mut out = input.to_string();

    // Redact any "Authorization: Basic <token>" header leaked into error text
    let mut auth_idx = 0;
    while let Some(rel) = out[auth_idx..].find("Authorization: Basic ") {
        let start = auth_idx + rel + "Authorization: Basic ".len();
        let end = out[start..]
            .find(|c: char| c.is_whitespace() || c == '\'' || c == '"')
            .map(|r| start + r)
            .unwrap_or(out.len());
        out.replace_range(start..end, "[REDACTED]");
        auth_idx = start + "[REDACTED]".len();
    }

    // Redact GitNook & GitHub tokens (gnp_..., ghp_..., gho_..., ghu_..., ghs_..., github_pat_...)
    for prefix in ["gnp_", "ghp_", "gho_", "ghu_", "ghs_", "github_pat_"] {
        let mut idx = 0;
        while let Some(rel) = out[idx..].find(prefix) {
            let start = idx + rel;
            let end = out[start..]
                .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
                .map(|r| start + r)
                .unwrap_or(out.len());
            if end > start + prefix.len() {
                let replacement = format!("{prefix}[REDACTED]");
                out.replace_range(start..end, &replacement);
                idx = start + replacement.len();
            } else {
                idx = start + prefix.len();
            }
        }
    }

    out
}

pub fn run_git(repo_path: &str, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .arg("-c")
        .arg("protocol.ext.allow=never")
        .arg("-C")
        .arg(repo_path)
        .args(args)
        .env("PATH", enriched_path())
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .map_err(|e| format!("Échec lancement git: {e}"))?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let msg = if !stderr.is_empty() { stderr } else { stdout };
        Err(if msg.is_empty() {
            format!("git {:?} a échoué", args)
        } else {
            redact_secrets(&msg)
        })
    }
}

fn run_git_owned_combined(repo_path: &str, args: &[String]) -> Result<String, String> {
    let output = Command::new("git")
        .arg("-c")
        .arg("protocol.ext.allow=never")
        .arg("-C")
        .arg(repo_path)
        .args(args)
        .env("PATH", enriched_path())
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .map_err(|e| format!("Échec lancement git: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let combined = match (stdout.is_empty(), stderr.is_empty()) {
        (false, false) => format!("{stdout}\n{stderr}"),
        (false, true) => stdout,
        (true, false) => stderr,
        (true, true) => String::new(),
    };

    if output.status.success() {
        Ok(combined)
    } else if combined.is_empty() {
        let safe_args: Vec<&str> = args
            .iter()
            .filter(|a| !a.contains("http.extraHeader") && !a.contains("Authorization:"))
            .map(String::as_str)
            .collect();
        Err(format!("git {:?} a échoué", safe_args))
    } else {
        Err(redact_secrets(&combined))
    }
}

pub fn validate_git_repo(repo_path: &str) -> Result<(), String> {
    let p = Path::new(repo_path);
    if !p.exists() || !p.is_dir() {
        return Err(format!("Dossier introuvable: {repo_path}"));
    }
    let out = run_git(repo_path, &["rev-parse", "--is-inside-work-tree"])?;
    if out.trim() != "true" {
        return Err(format!("Ce dossier n'est pas un dépôt Git: {repo_path}"));
    }
    Ok(())
}

fn parse_http_origin(url: &str) -> Option<(String, String)> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    let (scheme, rest) = if let Some(r) = lower.strip_prefix("https://") {
        ("https".to_string(), r)
    } else if let Some(r) = lower.strip_prefix("http://") {
        ("http".to_string(), r)
    } else {
        return None;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return None;
    }
    Some((scheme, authority.to_string()))
}

/// Injects an in-memory HTTP Basic Auth header for exact matching GitNook origins so tokens are never stored in .git/config or leaked to lookalike hosts.
pub fn git_auth_args_for_url(remote_url: &str, server: &GitNookServerConfig) -> Vec<String> {
    let tok = server.token.trim();
    if tok.is_empty() {
        return Vec::new();
    }
    let Some(server_origin) = parse_http_origin(&server.url) else {
        return Vec::new();
    };
    let Some(remote_origin) = parse_http_origin(remote_url) else {
        return Vec::new();
    };
    if remote_origin != server_origin {
        return Vec::new();
    }
    let user = if server.username.trim().is_empty() {
        "gitnook"
    } else {
        server.username.trim()
    };
    let cred = base64::engine::general_purpose::STANDARD.encode(format!("{user}:{tok}"));
    vec![
        "-c".to_string(),
        format!("http.extraHeader=Authorization: Basic {cred}"),
    ]
}

/// Injects scoped in-memory HTTP Basic Auth for GitNook or a manually configured GitHub token.
pub fn git_auth_args_for_remote(
    remote_url: &str,
    server: &GitNookServerConfig,
    github: &GitHubConfig,
) -> Vec<String> {
    let gn_args = git_auth_args_for_url(remote_url, server);
    if !gn_args.is_empty() {
        return gn_args;
    }
    let gh_tok = github.token.trim();
    if gh_tok.is_empty() {
        return Vec::new();
    }
    let Some(remote_origin) = parse_http_origin(remote_url) else {
        return Vec::new();
    };
    if remote_origin != ("https".to_string(), "github.com".to_string()) {
        return Vec::new();
    }
    let cred = base64::engine::general_purpose::STANDARD.encode(format!("x-access-token:{gh_tok}"));
    vec![
        "-c".to_string(),
        format!("http.extraHeader=Authorization: Basic {cred}"),
    ]
}

pub fn parse_remotes_output(raw: &str) -> Vec<(String, String)> {
    let mut order = Vec::new();
    let mut urls: HashMap<String, String> = HashMap::new();
    for line in raw.lines() {
        let mut parts = line.split_whitespace();
        let (Some(name), Some(url), Some(kind)) = (parts.next(), parts.next(), parts.next()) else {
            continue;
        };
        if !urls.contains_key(name) {
            order.push(name.to_string());
        }
        if kind == "(push)" || !urls.contains_key(name) {
            urls.insert(name.to_string(), url.to_string());
        }
    }
    order
        .into_iter()
        .filter_map(|name| urls.remove(&name).map(|u| (name, u)))
        .collect()
}

pub fn list_remotes_with_status(repo_path: &str, branch: &str) -> Vec<RemoteInfo> {
    let Ok(raw) = run_git(repo_path, &["remote", "-v"]) else {
        return Vec::new();
    };
    let head_count = run_git(repo_path, &["rev-list", "--count", "HEAD"])
        .ok()
        .and_then(|s| s.trim().parse::<usize>().ok())
        .unwrap_or(0);

    parse_remotes_output(&raw)
        .into_iter()
        .map(|(name, url)| {
            let tracking_ref = format!("refs/remotes/{name}/{branch}");
            if let Ok(counts) = run_git(
                repo_path,
                &["rev-list", "--left-right", "--count", &format!("{tracking_ref}...HEAD")],
            ) {
                let parts: Vec<&str> = counts.split_whitespace().collect();
                let behind = parts.first().and_then(|s| s.parse::<usize>().ok()).unwrap_or(0);
                let ahead = parts.get(1).and_then(|s| s.parse::<usize>().ok()).unwrap_or(0);
                RemoteInfo {
                    name,
                    url,
                    ahead,
                    behind,
                    has_tracking: true,
                }
            } else {
                RemoteInfo {
                    name,
                    url,
                    ahead: head_count,
                    behind: 0,
                    has_tracking: false,
                }
            }
        })
        .collect()
}

fn validate_remote_name(name: &str) -> Result<String, String> {
    let clean = name.trim();
    if clean.is_empty()
        || clean.starts_with('-')
        || clean.contains("..")
        || clean.contains('/')
        || clean.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("Nom de remote invalide".to_string());
    }
    Ok(clean.to_string())
}

fn validate_remote_url(url: &str) -> Result<String, String> {
    let clean = url.trim();
    if clean.is_empty()
        || clean.starts_with('-')
        || clean.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err("URL du remote invalide".to_string());
    }
    let lower = clean.to_ascii_lowercase();
    if lower.starts_with("ext::") || lower.starts_with("file://") {
        return Err("Protocole de remote interdit".to_string());
    }
    let is_valid_scheme = lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("ssh://");
    let is_scp = clean.contains('@') && clean.contains(':') && !clean.contains("://");
    if !is_valid_scheme && !is_scp {
        return Err("Format d'URL de remote non autorisé (utilisez https://, ssh:// ou git@...)".to_string());
    }
    Ok(clean.to_string())
}

pub fn add_remote(repo_path: &str, name: &str, url: &str) -> Result<(), String> {
    validate_git_repo(repo_path)?;
    let clean_name = validate_remote_name(name)?;
    let clean_url = validate_remote_url(url)?;
    run_git(repo_path, &["remote", "add", "--", &clean_name, &clean_url])?;
    Ok(())
}

pub fn set_remote_url(repo_path: &str, name: &str, url: &str) -> Result<(), String> {
    validate_git_repo(repo_path)?;
    let clean_name = validate_remote_name(name)?;
    let clean_url = validate_remote_url(url)?;
    run_git(repo_path, &["remote", "set-url", "--", &clean_name, &clean_url])?;
    Ok(())
}

pub fn remove_remote(repo_path: &str, name: &str) -> Result<(), String> {
    validate_git_repo(repo_path)?;
    let clean_name = validate_remote_name(name)?;
    run_git(repo_path, &["remote", "remove", "--", &clean_name])?;
    Ok(())
}

fn parse_numstat(raw: &str, map: &mut HashMap<String, (usize, usize)>) {
    for line in raw.lines() {
        let mut cols = line.splitn(3, '\t');
        if let (Some(a), Some(d), Some(path)) = (cols.next(), cols.next(), cols.next()) {
            let add = a.parse::<usize>().unwrap_or(0);
            let del = d.parse::<usize>().unwrap_or(0);
            let entry = map.entry(path.to_string()).or_insert((0, 0));
            entry.0 += add;
            entry.1 += del;
        }
    }
}

pub fn get_repo_status(repo_path: &str) -> Result<RepoStatus, String> {
    validate_git_repo(repo_path)?;
    let repo_name = Path::new(repo_path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| repo_path.to_string());

    let branch_out = run_git(repo_path, &["rev-parse", "--abbrev-ref", "HEAD"])
        .unwrap_or_else(|_| "main".to_string());
    let branch = branch_out.trim().to_string();

    let mut has_upstream = false;
    let mut ahead = 0usize;
    let mut behind = 0usize;
    if let Ok(counts) = run_git(repo_path, &["rev-list", "--left-right", "--count", "@{u}...HEAD"]) {
        has_upstream = true;
        let parts: Vec<&str> = counts.split_whitespace().collect();
        if parts.len() == 2 {
            behind = parts[0].parse::<usize>().unwrap_or(0);
            ahead = parts[1].parse::<usize>().unwrap_or(0);
        }
    }

    let remotes = list_remotes_with_status(repo_path, &branch);

    let mut stats_map = HashMap::new();
    if let Ok(unstaged) = run_git(repo_path, &["diff", "--numstat"]) {
        parse_numstat(&unstaged, &mut stats_map);
    }
    if let Ok(staged) = run_git(repo_path, &["diff", "--cached", "--numstat"]) {
        parse_numstat(&staged, &mut stats_map);
    }

    let status_raw = run_git(repo_path, &["status", "--porcelain=v1", "-uall"])?;
    let mut files = Vec::new();
    for line in status_raw.lines() {
        if line.len() < 4 {
            continue;
        }
        let x = line.chars().next().unwrap_or(' ');
        let y = line.chars().nth(1).unwrap_or(' ');
        let raw_path = line[3..].trim();
        let path = if let Some((_, new_p)) = raw_path.split_once(" -> ") {
            new_p.trim_matches('"').to_string()
        } else {
            raw_path.trim_matches('"').to_string()
        };

        let status = if x == '?' && y == '?' {
            "??".to_string()
        } else if x == 'D' || y == 'D' {
            "D".to_string()
        } else if x == 'A' || y == 'A' {
            "A".to_string()
        } else if x == 'R' || y == 'R' {
            "R".to_string()
        } else {
            "M".to_string()
        };

        let staged = x != ' ' && x != '?';
        let (additions, deletions) = if status == "??" {
            let full = Path::new(repo_path).join(&path);
            let lines = match fs::metadata(&full) {
                Ok(meta) if meta.len() <= 256 * 1024 => fs::read_to_string(full)
                    .map(|s| s.lines().count())
                    .unwrap_or(0),
                _ => 0,
            };
            (lines, 0)
        } else {
            stats_map.get(&path).copied().unwrap_or((0, 0))
        };

        files.push(ChangedFile {
            path,
            status,
            staged,
            additions,
            deletions,
        });
    }

    Ok(RepoStatus {
        repo_path: repo_path.to_string(),
        repo_name,
        branch,
        ahead,
        behind,
        has_upstream,
        files,
        remotes,
    })
}

pub fn get_file_diff(repo_path: &str, file_path: &str, status: &str) -> Result<String, String> {
    validate_git_repo(repo_path)?;
    if status == "??" {
        let full = Path::new(repo_path).join(file_path);
        let bytes = fs::read(&full).map_err(|e| format!("Lecture impossible: {e}"))?;
        if let Ok(text) = String::from_utf8(bytes) {
            let line_count = text.lines().count();
            let mut out = format!(
                "diff --git a/{0} b/{0}\nnew file mode 100644\n--- /dev/null\n+++ b/{0}\n@@ -0,0 +1,{1} @@\n",
                file_path,
                line_count.max(1)
            );
            for (idx, line) in text.lines().take(1500).enumerate() {
                if idx > 0 {
                    out.push('\n');
                }
                out.push('+');
                out.push_str(line);
            }
            if line_count > 1500 {
                out.push_str("\n+... (fichier tronqué au-delà de 1500 lignes)");
            }
            return Ok(out);
        }
        return Ok(format!(
            "diff --git a/{0} b/{0}\nnew file mode 100644\nBinary file {0} (aperçu non textuel)",
            file_path
        ));
    }

    let mut diff = run_git(repo_path, &["diff", "HEAD", "--", file_path]).unwrap_or_default();
    if diff.trim().is_empty() {
        let unstaged = run_git(repo_path, &["diff", "--", file_path]).unwrap_or_default();
        let staged = run_git(repo_path, &["diff", "--cached", "--", file_path]).unwrap_or_default();
        diff = format!("{staged}{unstaged}");
    }
    if diff.trim().is_empty() {
        Ok(format!("Aucun diff textuel pour {file_path}"))
    } else {
        Ok(diff)
    }
}

pub fn get_commit_history(repo_path: &str, limit: usize) -> Result<Vec<CommitInfo>, String> {
    validate_git_repo(repo_path)?;
    let unpushed_hashes: std::collections::HashSet<String> =
        run_git(repo_path, &["rev-list", "@{u}..HEAD"])
            .map(|out| out.lines().map(|l| l.trim().to_string()).collect())
            .unwrap_or_default();

    let has_upstream = run_git(repo_path, &["rev-parse", "--abbrev-ref", "@{u}"]).is_ok();
    let format_arg = "--format=%H%x1f%h%x1f%s%x1f%an%x1f%ar";
    let limit_arg = format!("-n{}", limit.clamp(1, 200));
    let out = match run_git(repo_path, &["log", &limit_arg, format_arg]) {
        Ok(s) => s,
        Err(_) => return Ok(Vec::new()),
    };

    let mut commits = Vec::new();
    for line in out.lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() < 5 {
            continue;
        }
        let hash = parts[0].to_string();
        let is_pushed = if has_upstream {
            !unpushed_hashes.contains(&hash)
        } else {
            false
        };
        commits.push(CommitInfo {
            hash,
            short_hash: parts[1].to_string(),
            message: parts[2].to_string(),
            author: parts[3].to_string(),
            date_relative: parts[4].to_string(),
            is_pushed,
        });
    }
    Ok(commits)
}

pub fn get_commit_diff(repo_path: &str, hash: &str) -> Result<String, String> {
    validate_git_repo(repo_path)?;
    let trimmed = hash.trim();
    if trimmed.is_empty() || trimmed.len() > 64 || !trimmed.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Hash commit invalide".to_string());
    }
    run_git(repo_path, &["show", "--stat=120", "--patch", trimmed])
}

pub fn git_push(
    repo_path: &str,
    target: &str,
    server: &GitNookServerConfig,
    github: &GitHubConfig,
) -> Result<MultiPushResult, String> {
    validate_git_repo(repo_path)?;
    let branch = run_git(repo_path, &["rev-parse", "--abbrev-ref", "HEAD"])?
        .trim()
        .to_string();

    let remotes = list_remotes_with_status(repo_path, &branch);
    if remotes.is_empty() {
        return Err("Aucun remote configuré sur ce dépôt".to_string());
    }

    let targets: Vec<RemoteInfo> = if target.trim().is_empty() || target == "__all__" {
        remotes
    } else {
        remotes
            .into_iter()
            .filter(|r| r.name == target)
            .collect()
    };

    if targets.is_empty() {
        return Err(format!("Remote '{target}' introuvable"));
    }

    let has_upstream = run_git(repo_path, &["rev-parse", "--abbrev-ref", "@{u}"]).is_ok();
    let mut results = Vec::new();

    for (idx, rem) in targets.iter().enumerate() {
        let mut args = git_auth_args_for_remote(&rem.url, server, github);
        args.push("push".to_string());
        if !rem.has_tracking && (!has_upstream || idx == 0) {
            args.push("-u".to_string());
        }
        args.push(rem.name.clone());
        args.push(branch.clone());

        match run_git_owned_combined(repo_path, &args) {
            Ok(out) => {
                let summary = if out.trim().is_empty() {
                    "À jour / poussé".to_string()
                } else {
                    out.trim()
                        .lines()
                        .last()
                        .unwrap_or("Poussé")
                        .to_string()
                };
                results.push(RemotePushOutcome {
                    remote: rem.name.clone(),
                    ok: true,
                    summary,
                });
            }
            Err(err) => {
                results.push(RemotePushOutcome {
                    remote: rem.name.clone(),
                    ok: false,
                    summary: err,
                });
            }
        }
    }

    Ok(MultiPushResult { branch, results })
}

pub fn git_fetch_all(
    repo_path: &str,
    server: &GitNookServerConfig,
    github: &GitHubConfig,
) -> Result<String, String> {
    validate_git_repo(repo_path)?;
    let raw = run_git(repo_path, &["remote", "-v"]).unwrap_or_default();
    let remotes = parse_remotes_output(&raw);
    if remotes.is_empty() {
        return Ok("Aucun remote".to_string());
    }
    let mut errors = Vec::new();
    for (name, url) in &remotes {
        let mut args = git_auth_args_for_remote(url, server, github);
        args.push("fetch".to_string());
        args.push("--prune".to_string());
        args.push(name.clone());
        if let Err(e) = run_git_owned_combined(repo_path, &args) {
            errors.push(format!("{name}: {e}"));
        }
    }
    if errors.is_empty() {
        Ok(format!("{} remote(s) synchronisé(s)", remotes.len()))
    } else {
        Err(errors.join(" | "))
    }
}

pub fn git_pull(
    repo_path: &str,
    remote: Option<&str>,
    server: &GitNookServerConfig,
    github: &GitHubConfig,
) -> Result<String, String> {
    validate_git_repo(repo_path)?;
    let branch = run_git(repo_path, &["rev-parse", "--abbrev-ref", "HEAD"])?
        .trim()
        .to_string();
    let raw = run_git(repo_path, &["remote", "-v"]).unwrap_or_default();
    let remotes = parse_remotes_output(&raw);

    let chosen = remote
        .and_then(|r| remotes.iter().find(|(n, _)| n == r))
        .or_else(|| remotes.first());

    let mut args = if let Some((_, url)) = chosen {
        git_auth_args_for_remote(url, server, github)
    } else {
        Vec::new()
    };
    args.push("pull".to_string());
    args.push("--ff-only".to_string());
    if let Some((name, _)) = chosen {
        args.push(name.clone());
        args.push(branch);
    }

    let out = run_git_owned_combined(repo_path, &args)?;
    Ok(if out.trim().is_empty() {
        "Dépôt à jour".to_string()
    } else {
        out.trim().to_string()
    })
}

pub fn execute_commit_plan(
    repo_path: &str,
    plan: &[PlannedCommit],
) -> Result<Vec<ExecutedCommit>, String> {
    validate_git_repo(repo_path)?;
    if plan.is_empty() {
        return Err("Le plan de commit est vide".to_string());
    }

    if run_git(repo_path, &["rev-parse", "--verify", "HEAD"]).is_ok() {
        let _ = run_git(repo_path, &["reset"]);
    }

    let mut executed = Vec::new();
    for item in plan {
        if item.files.is_empty() {
            continue;
        }
        let msg = item.message.trim();
        if msg.is_empty() {
            continue;
        }

        for chunk in item.files.chunks(150) {
            let mut add_args: Vec<&str> = vec!["add", "-A", "--"];
            for f in chunk {
                add_args.push(f.as_str());
            }
            run_git(repo_path, &add_args)?;
        }

        let diff_cached = Command::new("git")
            .arg("-C")
            .arg(repo_path)
            .args(["diff", "--cached", "--quiet"])
            .env("PATH", enriched_path())
            .status()
            .map_err(|e| format!("Échec vérification index git: {e}"))?;
        if diff_cached.success() {
            continue;
        }

        run_git(repo_path, &["commit", "-m", msg])?;
        let hash = run_git(repo_path, &["rev-parse", "--short", "HEAD"])
            .unwrap_or_else(|_| "HEAD".to_string())
            .trim()
            .to_string();

        executed.push(ExecutedCommit {
            hash,
            message: msg.to_string(),
            files: item.files.clone(),
        });
    }

    if executed.is_empty() {
        return Err("Aucun commit créé (aucun changement validé)".to_string());
    }
    Ok(executed)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PathInspection {
    pub exists: bool,
    pub is_dir: bool,
    pub is_git_repo: bool,
    pub is_empty: bool,
}

pub fn inspect_directory(path: &str) -> PathInspection {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return PathInspection {
            exists: false,
            is_dir: false,
            is_git_repo: false,
            is_empty: true,
        };
    }
    let p = Path::new(trimmed);
    if !p.exists() {
        return PathInspection {
            exists: false,
            is_dir: false,
            is_git_repo: false,
            is_empty: true,
        };
    }
    let is_dir = p.is_dir();
    if !is_dir {
        return PathInspection {
            exists: true,
            is_dir: false,
            is_git_repo: false,
            is_empty: false,
        };
    }
    let is_git_repo = p.join(".git").exists();
    let is_empty = fs::read_dir(p)
        .map(|mut rd| rd.next().is_none())
        .unwrap_or(false);
    PathInspection {
        exists: true,
        is_dir: true,
        is_git_repo,
        is_empty,
    }
}

fn validate_single_segment_name(name: &str, label: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed == "."
        || trimmed == ".."
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains('\0')
    {
        return Err(format!("{label} invalide"));
    }
    Ok(trimmed.to_string())
}

fn validate_branch_name(branch: &str) -> Result<String, String> {
    let trimmed = branch.trim();
    if trimmed.is_empty() {
        return Ok("main".to_string());
    }
    if trimmed.starts_with('-')
        || trimmed.contains("..")
        || trimmed.contains('~')
        || trimmed.contains('^')
        || trimmed.contains(':')
        || trimmed.contains('\\')
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("Nom de branche invalide".to_string());
    }
    Ok(trimmed.to_string())
}

pub fn init_git_repo(
    parent_dir: &str,
    folder_name: Option<&str>,
    default_branch: &str,
    create_readme: bool,
    initial_commit: bool,
) -> Result<String, String> {
    let parent_trimmed = parent_dir.trim();
    if parent_trimmed.is_empty() {
        return Err("Choisis un dossier de destination".to_string());
    }
    let parent = Path::new(parent_trimmed);
    if !parent.exists() || !parent.is_dir() {
        return Err(format!("Dossier introuvable : {parent_trimmed}"));
    }

    let target_buf = if let Some(sub) = folder_name.map(str::trim).filter(|s| !s.is_empty()) {
        let safe_sub = validate_single_segment_name(sub, "Nom de sous-dossier")?;
        parent.join(safe_sub)
    } else {
        parent.to_path_buf()
    };

    if target_buf.join(".git").exists() {
        return Err("Ce dossier est déjà un dépôt Git (.git présent)".to_string());
    }

    if !target_buf.exists() {
        fs::create_dir_all(&target_buf)
            .map_err(|e| format!("Création du dossier impossible : {e}"))?;
    } else if !target_buf.is_dir() {
        return Err("Le chemin cible existe déjà et n'est pas un dossier".to_string());
    }

    let branch = validate_branch_name(default_branch)?;
    let target_str = target_buf.to_string_lossy().to_string();

    // Try `git init -b <branch>` first, fall back for older git versions
    if run_git(&target_str, &["init", "-b", &branch]).is_err() {
        run_git(&target_str, &["init"])?;
        let _ = run_git(
            &target_str,
            &["symbolic-ref", "HEAD", &format!("refs/heads/{branch}")],
        );
    }

    if create_readme {
        let readme_path = target_buf.join("README.md");
        if !readme_path.exists() {
            let repo_title = target_buf
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Projet".to_string());
            fs::write(&readme_path, format!("# {repo_title}\n"))
                .map_err(|e| format!("Création du README.md impossible : {e}"))?;
        }
    }

    if initial_commit {
        run_git(&target_str, &["add", "-A"])?;
        let has_staged = !Command::new("git")
            .arg("-C")
            .arg(&target_str)
            .args(["diff", "--cached", "--quiet"])
            .env("PATH", enriched_path())
            .status()
            .map(|s| s.success())
            .unwrap_or(true);

        if has_staged {
            run_git(&target_str, &["commit", "-m", "Initial commit"])?;
        } else {
            run_git(
                &target_str,
                &["commit", "--allow-empty", "-m", "Initial commit"],
            )?;
        }
    }

    Ok(target_str)
}

pub fn clone_repo(
    url: &str,
    parent_dir: &str,
    folder_name: &str,
    server: &GitNookServerConfig,
    github: &GitHubConfig,
    resolved_gh_token: Option<&str>,
) -> Result<String, String> {
    let clean_url = url.trim();
    validate_remote_url(clean_url)?;

    let parent_trimmed = parent_dir.trim();
    if parent_trimmed.is_empty() {
        return Err("Choisis un dossier de destination".to_string());
    }
    let parent = Path::new(parent_trimmed);
    if !parent.exists() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Création du dossier parent impossible : {e}"))?;
    } else if !parent.is_dir() {
        return Err("Le dossier de destination n'est pas valide".to_string());
    }

    let safe_folder = validate_single_segment_name(folder_name, "Nom du dossier cible")?;
    let target = parent.join(&safe_folder);
    let target_str = target.to_string_lossy().to_string();

    if target.exists() {
        if target.join(".git").exists() {
            return Err(format!(
                "Un dépôt Git existe déjà dans {target_str}. Tu peux l'ajouter directement."
            ));
        }
        let is_empty = fs::read_dir(&target)
            .map(|mut rd| rd.next().is_none())
            .unwrap_or(false);
        if !is_empty {
            return Err(format!(
                "Le dossier {target_str} existe déjà et n'est pas vide."
            ));
        }
    }

    let mut auth_args = git_auth_args_for_remote(clean_url, server, github);
    if auth_args.is_empty() {
        if let Some(tok) = resolved_gh_token.map(str::trim).filter(|t| !t.is_empty()) {
            if let Some(origin) = parse_http_origin(clean_url) {
                if origin == ("https".to_string(), "github.com".to_string()) {
                    let cred = base64::engine::general_purpose::STANDARD
                        .encode(format!("x-access-token:{tok}"));
                    auth_args = vec![
                        "-c".to_string(),
                        format!("http.extraHeader=Authorization: Basic {cred}"),
                    ];
                }
            }
        }
    }

    let mut args = auth_args;
    args.push("clone".to_string());
    args.push("--".to_string());
    args.push(clean_url.to_string());
    args.push(target_str.clone());

    let output = Command::new("git")
        .arg("-c")
        .arg("protocol.ext.allow=never")
        .args(&args)
        .env("PATH", enriched_path())
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .map_err(|e| format!("Échec lancement git clone: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let msg = if !stderr.is_empty() { stderr } else { stdout };
        return Err(if msg.is_empty() {
            "Échec du clonage du dépôt".to_string()
        } else {
            redact_secrets(&msg)
        });
    }

    Ok(target_str)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn injects_auth_only_for_matching_gitnook_url() {
        let server = GitNookServerConfig {
            url: "https://gitnook.example.com/".to_string(),
            username: "alice".to_string(),
            token: "gnp_secret123".to_string(),
            ssh_host: "gitnook.example.com".to_string(),
            ssh_port: 2222,
        };
        let matching = git_auth_args_for_url("https://gitnook.example.com/alice/demo.git", &server);
        assert_eq!(matching.len(), 2);
        assert!(matching[1].starts_with("http.extraHeader=Authorization: Basic "));

        let github = git_auth_args_for_url("https://github.com/example/demo.git", &server);
        assert!(github.is_empty());

        let lookalike = git_auth_args_for_url("https://gitnook.example.com.evil.org/alice/demo.git", &server);
        assert!(lookalike.is_empty());

        let userinfo = git_auth_args_for_url("https://gitnook.example.com@evil.org/alice/demo.git", &server);
        assert!(userinfo.is_empty());
    }

    #[test]
    fn redacts_secrets_and_validates_remotes() {
        let leaked = "fatal: header 'Authorization: Basic dXNlcjpnbnBfc2VjcmV0' failed with gnp_secretToken123";
        let clean = redact_secrets(leaked);
        assert!(!clean.contains("dXNlcjpnbnBfc2VjcmV0"));
        assert!(!clean.contains("gnp_secretToken123"));
        assert!(clean.contains("[REDACTED]"));

        assert!(validate_remote_name("--upload-pack=sh").is_err());
        assert!(validate_remote_url("ext::sh -c id").is_err());
        assert!(validate_remote_url("file:///etc/passwd").is_err());
        assert!(validate_remote_url("https://gitnook.kijewoku.com/jessica/demo.git").is_ok());
    }

    #[test]
    fn parses_multiple_remotes_preferring_push_url() {
        let raw = "\
origin\thttps://github.com/example/demo.git (fetch)
origin\thttps://github.com/example/demo.git (push)
gitnook\thttps://gitnook.example.com/alice/demo.git (fetch)
gitnook\thttps://gitnook.example.com/alice/demo.git (push)
";
        let list = parse_remotes_output(raw);
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].0, "origin");
        assert_eq!(list[1].0, "gitnook");
    }

    #[test]
    fn inspects_and_initializes_virgin_directory() {
        let tmp = std::env::temp_dir().join(format!(
            "gitnook-desktop-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&tmp).expect("create temp dir");
        let tmp_str = tmp.to_string_lossy().to_string();

        let before = inspect_directory(&tmp_str);
        assert!(before.exists && before.is_dir && !before.is_git_repo && before.is_empty);

        let created = init_git_repo(&tmp_str, Some("my-new-app"), "main", true, false)
            .expect("init repo");
        assert!(Path::new(&created).join(".git").exists());
        assert!(Path::new(&created).join("README.md").exists());

        let after = inspect_directory(&created);
        assert!(after.exists && after.is_dir && after.is_git_repo && !after.is_empty);

        // Re-initializing an existing git repo must fail
        assert!(init_git_repo(&created, None, "main", false, false).is_err());

        // Path traversal in subfolder name must fail
        assert!(init_git_repo(&tmp_str, Some("../escape"), "main", false, false).is_err());

        let _ = fs::remove_dir_all(&tmp);
    }
}
