use crate::config::GitHubConfig;
use crate::git;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHubLocalConfig {
    pub detected: bool,
    pub authenticated: bool,
    pub can_create_repo: bool,
    pub username: String,
    pub source: String,
    pub preferred_protocol: String,
    pub gh_installed: bool,
    pub ssh_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHubLinkResult {
    pub remote_url: String,
    pub created: bool,
    pub username: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteRepoItem {
    pub provider: String,
    pub owner: String,
    pub name: String,
    pub full_name: String,
    pub description: String,
    pub is_private: bool,
    pub default_branch: String,
    pub http_url: String,
    pub ssh_url: String,
    pub updated_at: String,
    pub language: String,
    pub stars: u64,
}

#[derive(Debug, Clone)]
struct GhAuthInfo {
    username: String,
    protocol: String,
}

fn home_dir() -> Option<PathBuf> {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .ok()
        .map(PathBuf::from)
}

fn detect_ssh_available() -> bool {
    let Some(home) = home_dir() else {
        return false;
    };
    let ssh_dir = home.join(".ssh");
    if !ssh_dir.is_dir() {
        return false;
    }
    let key_names = ["id_ed25519", "id_rsa", "id_ecdsa", "id_ed25519_sk"];
    if key_names.iter().any(|k| ssh_dir.join(k).is_file()) {
        return true;
    }
    if let Ok(cfg) = std::fs::read_to_string(ssh_dir.join("config")) {
        if cfg.to_ascii_lowercase().contains("github.com") {
            return true;
        }
    }
    false
}

fn is_gh_installed() -> bool {
    Command::new("gh")
        .arg("--version")
        .env("PATH", git::enriched_path())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

/// Parses `gh auth status --hostname github.com` output to extract the active username and git protocol.
fn parse_gh_auth_status(output: &str) -> Option<GhAuthInfo> {
    let mut current_user: Option<String> = None;
    let mut current_protocol = "https".to_string();
    let mut current_active = false;

    let mut fallback: Option<GhAuthInfo> = None;

    for raw_line in output.lines() {
        let line = raw_line.trim();
        if let Some(after) = line.split("account ").nth(1) {
            // If we already had a block, save it as fallback before starting the next
            if let Some(prev_user) = current_user.take() {
                let info = GhAuthInfo {
                    username: prev_user,
                    protocol: current_protocol.clone(),
                };
                if current_active {
                    return Some(info);
                }
                if fallback.is_none() {
                    fallback = Some(info);
                }
            }
            let user = after
                .split_whitespace()
                .next()
                .unwrap_or("")
                .trim_matches(|c: char| c == '(' || c == ')' || c == ',' || c == ':')
                .to_string();
            if !user.is_empty() {
                current_user = Some(user);
                current_protocol = "https".to_string();
                current_active = false;
            }
        } else if line.contains("Active account: true") {
            current_active = true;
        } else if let Some(after) = line.split("Git operations protocol:").nth(1) {
            let proto = after.trim().to_ascii_lowercase();
            if proto == "ssh" || proto == "https" {
                current_protocol = proto;
            }
        }
    }

    if let Some(user) = current_user {
        let info = GhAuthInfo {
            username: user,
            protocol: current_protocol,
        };
        if current_active || fallback.is_none() {
            return Some(info);
        }
    }
    fallback
}

fn detect_gh_auth_status() -> Option<GhAuthInfo> {
    let output = Command::new("gh")
        .args(["auth", "status", "--hostname", "github.com"])
        .env("PATH", git::enriched_path())
        .env("GH_PROMPT_DISABLED", "1")
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let combined = format!("{stdout}\n{stderr}");
    parse_gh_auth_status(&combined)
}

fn get_gh_token() -> Option<String> {
    let output = Command::new("gh")
        .args(["auth", "token", "--hostname", "github.com"])
        .env("PATH", git::enriched_path())
        .env("GH_PROMPT_DISABLED", "1")
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let tok = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if tok.is_empty() {
        None
    } else {
        Some(tok)
    }
}

/// Queries the local git credential helper non-interactively for github.com.
fn get_git_credential_github() -> Option<(String, String)> {
    let mut child = Command::new("git")
        .args(["-c", "credential.interactive=never", "credential", "fill"])
        .env("PATH", git::enriched_path())
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;

    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(b"protocol=https\nhost=github.com\n\n");
    }

    let output = child.wait_with_output().ok()?;
    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut username = String::new();
    let mut password = String::new();
    for line in stdout.lines() {
        if let Some(v) = line.strip_prefix("username=") {
            username = v.trim().to_string();
        } else if let Some(v) = line.strip_prefix("password=") {
            password = v.trim().to_string();
        }
    }

    if password.is_empty() {
        None
    } else {
        Some((username, password))
    }
}

fn get_git_config_github_user() -> Option<String> {
    let output = Command::new("git")
        .args(["config", "--global", "--get", "github.user"])
        .env("PATH", git::enriched_path())
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let val = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if val.is_empty() {
        None
    } else {
        Some(val)
    }
}

fn get_env_github_token() -> Option<String> {
    std::env::var("GH_TOKEN")
        .ok()
        .or_else(|| std::env::var("GITHUB_TOKEN").ok())
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn is_placeholder_git_user(user: &str) -> bool {
    let u = user.trim().to_ascii_lowercase();
    u.is_empty() || u == "x-access-token" || u == "git" || u == "oauth2" || u == "token"
}

/// Resolves the best available GitHub token in memory without persisting anything.
pub fn resolve_github_token(saved: &GitHubConfig) -> Option<(String, &'static str)> {
    let saved_tok = saved.token.trim();
    if !saved_tok.is_empty() {
        return Some((saved_tok.to_string(), "token configuré"));
    }
    if let Some(tok) = get_gh_token() {
        return Some((tok, "gh CLI"));
    }
    if let Some(tok) = get_env_github_token() {
        return Some((tok, "variable d'environnement"));
    }
    if let Some((_, pass)) = get_git_credential_github() {
        return Some((pass, "git credential"));
    }
    None
}

pub fn detect_github_local_config(saved: &GitHubConfig) -> GitHubLocalConfig {
    let gh_installed = is_gh_installed();
    let ssh_available = detect_ssh_available();

    // 1. Saved PAT in settings (explicit user override)
    if !saved.token.trim().is_empty() {
        return GitHubLocalConfig {
            detected: true,
            authenticated: true,
            can_create_repo: true,
            username: saved.username.trim().to_string(),
            source: "token configuré".to_string(),
            preferred_protocol: "https".to_string(),
            gh_installed,
            ssh_available,
        };
    }

    // 2. GitHub CLI (`gh auth status`)
    if gh_installed {
        if let Some(gh) = detect_gh_auth_status() {
            return GitHubLocalConfig {
                detected: true,
                authenticated: true,
                can_create_repo: true,
                username: gh.username,
                source: "gh CLI".to_string(),
                preferred_protocol: gh.protocol,
                gh_installed,
                ssh_available,
            };
        }
    }

    // 3. Environment variable token (GH_TOKEN / GITHUB_TOKEN)
    if get_env_github_token().is_some() {
        let user = get_git_config_github_user().unwrap_or_default();
        return GitHubLocalConfig {
            detected: true,
            authenticated: true,
            can_create_repo: true,
            username: user,
            source: "variable d'environnement".to_string(),
            preferred_protocol: "https".to_string(),
            gh_installed,
            ssh_available,
        };
    }

    // 4. Git credential helper (macOS Keychain, GCM, etc.)
    if let Some((cred_user, _)) = get_git_credential_github() {
        let user = if !is_placeholder_git_user(&cred_user) {
            cred_user
        } else {
            get_git_config_github_user().unwrap_or_default()
        };
        return GitHubLocalConfig {
            detected: true,
            authenticated: true,
            can_create_repo: true,
            username: user,
            source: "git credential".to_string(),
            preferred_protocol: "https".to_string(),
            gh_installed,
            ssh_available,
        };
    }

    // 5. SSH key / git config hint only (can link remote, cannot create repo via API)
    if let Some(user) = get_git_config_github_user() {
        return GitHubLocalConfig {
            detected: true,
            authenticated: false,
            can_create_repo: false,
            username: user,
            source: if ssh_available {
                "git config + SSH".to_string()
            } else {
                "git config".to_string()
            },
            preferred_protocol: if ssh_available {
                "ssh".to_string()
            } else {
                "https".to_string()
            },
            gh_installed,
            ssh_available,
        };
    }

    GitHubLocalConfig {
        detected: false,
        authenticated: false,
        can_create_repo: false,
        username: saved.username.trim().to_string(),
        source: if ssh_available {
            "clé SSH détectée (non connecté)".to_string()
        } else {
            "non détecté".to_string()
        },
        preferred_protocol: if ssh_available {
            "ssh".to_string()
        } else {
            "https".to_string()
        },
        gh_installed,
        ssh_available,
    }
}

pub async fn fetch_github_username(token: &str) -> Result<String, String> {
    let tok = token.trim();
    if tok.is_empty() {
        return Err("Token GitHub requis".to_string());
    }
    let client = reqwest::Client::new();
    let res = client
        .get("https://api.github.com/user")
        .header("User-Agent", "GitNook-Desktop")
        .header("Accept", "application/vnd.github+json")
        .bearer_auth(tok)
        .send()
        .await
        .map_err(|e| format!("Connexion impossible à GitHub: {}", git::redact_secrets(&e.to_string())))?;

    if !res.status().is_success() {
        return Err(format!("GitHub a répondu HTTP {}", res.status()));
    }

    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse GitHub illisible: {e}"))?;

    val["login"]
        .as_str()
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .ok_or_else(|| "Token GitHub invalide ou non reconnu".to_string())
}

pub async fn link_github_repo(
    repo_path: &str,
    remote_name: &str,
    repo_name: &str,
    description: &str,
    is_private: bool,
    protocol: &str,
    saved: &GitHubConfig,
) -> Result<GitHubLinkResult, String> {
    git::validate_git_repo(repo_path)?;

    let clean_repo = repo_name.trim().trim_end_matches(".git");
    if clean_repo.is_empty() {
        return Err("Nom du dépôt GitHub requis".to_string());
    }
    let clean_remote = remote_name.trim();
    if clean_remote.is_empty() {
        return Err("Nom du remote requis".to_string());
    }

    let saved_clone = saved.clone();
    let (token, _source) = tokio::task::spawn_blocking(move || resolve_github_token(&saved_clone))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
        .ok_or_else(|| {
            "Aucune authentification GitHub détectée. Connecte-toi avec `gh auth login` ou ajoute un token GitHub dans les Réglages."
                .to_string()
        })?;

    let username = fetch_github_username(&token).await?;

    let client = reqwest::Client::new();
    let res = client
        .post("https://api.github.com/user/repos")
        .header("User-Agent", "GitNook-Desktop")
        .header("Accept", "application/vnd.github+json")
        .bearer_auth(&token)
        .json(&serde_json::json!({
            "name": clean_repo,
            "description": description.trim(),
            "private": is_private,
        }))
        .send()
        .await
        .map_err(|e| format!("Erreur réseau GitHub: {}", git::redact_secrets(&e.to_string())))?;

    let status = res.status();
    let created = if status.is_success() {
        true
    } else {
        let txt = res.text().await.unwrap_or_default();
        // If repo already exists on GitHub, link remote cleanly anyway
        if status.as_u16() == 422 && txt.to_ascii_lowercase().contains("already exists") {
            false
        } else {
            return Err(format!(
                "Création dépôt GitHub impossible (HTTP {status}): {}",
                git::redact_secrets(&txt)
            ));
        }
    };

    let remote_url = if protocol == "ssh" {
        format!("git@github.com:{username}/{clean_repo}.git")
    } else {
        format!("https://github.com/{username}/{clean_repo}.git")
    };

    let rp = repo_path.to_string();
    let rn = clean_remote.to_string();
    let ru = remote_url.clone();
    tokio::task::spawn_blocking(move || {
        if git::add_remote(&rp, &rn, &ru).is_err() {
            git::set_remote_url(&rp, &rn, &ru)?;
        }
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("Tâche interrompue: {e}"))??;

    Ok(GitHubLinkResult {
        remote_url,
        created,
        username,
    })
}

fn parse_github_repo_item(v: &serde_json::Value) -> Option<RemoteRepoItem> {
    let name = v["name"].as_str()?.to_string();
    let owner = v["owner"]["login"]
        .as_str()
        .unwrap_or("")
        .to_string();
    let full_name = v["full_name"]
        .as_str()
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            if owner.is_empty() {
                name.clone()
            } else {
                format!("{owner}/{name}")
            }
        });
    let http_url = v["clone_url"]
        .as_str()
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("https://github.com/{full_name}.git"));
    let ssh_url = v["ssh_url"]
        .as_str()
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("git@github.com:{full_name}.git"));

    Some(RemoteRepoItem {
        provider: "github".to_string(),
        owner,
        name,
        full_name,
        description: v["description"].as_str().unwrap_or("").to_string(),
        is_private: v["private"].as_bool().unwrap_or(false),
        default_branch: v["default_branch"].as_str().unwrap_or("main").to_string(),
        http_url,
        ssh_url,
        updated_at: v["pushed_at"]
            .as_str()
            .or_else(|| v["updated_at"].as_str())
            .unwrap_or("")
            .to_string(),
        language: v["language"].as_str().unwrap_or("").to_string(),
        stars: v["stargazers_count"].as_u64().unwrap_or(0),
    })
}

pub async fn list_github_user_repos(saved: &GitHubConfig) -> Result<Vec<RemoteRepoItem>, String> {
    let saved_clone = saved.clone();
    let (token, _source) = tokio::task::spawn_blocking(move || resolve_github_token(&saved_clone))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
        .ok_or_else(|| {
            "Aucune authentification GitHub détectée. Connecte-toi avec `gh auth login` ou ajoute un token GitHub dans les Réglages."
                .to_string()
        })?;

    let client = reqwest::Client::new();
    let res = client
        .get("https://api.github.com/user/repos")
        .query(&[
            ("affiliation", "owner,collaborator,organization_member"),
            ("sort", "updated"),
            ("direction", "desc"),
            ("per_page", "100"),
        ])
        .header("User-Agent", "GitNook-Desktop")
        .header("Accept", "application/vnd.github+json")
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| format!("Connexion impossible à GitHub: {}", git::redact_secrets(&e.to_string())))?;

    if !res.status().is_success() {
        return Err(format!("GitHub a répondu HTTP {}", res.status()));
    }

    let arr: Vec<serde_json::Value> = res
        .json()
        .await
        .map_err(|e| format!("Réponse GitHub illisible: {e}"))?;

    Ok(arr.iter().filter_map(parse_github_repo_item).collect())
}

pub async fn search_github_repos(
    query: &str,
    saved: &GitHubConfig,
) -> Result<Vec<RemoteRepoItem>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }

    let saved_clone = saved.clone();
    let token_opt = tokio::task::spawn_blocking(move || resolve_github_token(&saved_clone))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
        .map(|(t, _)| t);

    let client = reqwest::Client::new();

    // Direct lookup if query looks like `owner/repo` (supports private repos too)
    let clean_slug = q
        .trim_start_matches("https://github.com/")
        .trim_start_matches("http://github.com/")
        .trim_end_matches(".git")
        .trim_matches('/');
    let parts: Vec<&str> = clean_slug.split('/').collect();
    if parts.len() == 2
        && !parts[0].is_empty()
        && !parts[1].is_empty()
        && !clean_slug.chars().any(char::is_whitespace)
    {
        let mut req = client
            .get(format!("https://api.github.com/repos/{}/{}", parts[0], parts[1]))
            .header("User-Agent", "GitNook-Desktop")
            .header("Accept", "application/vnd.github+json");
        if let Some(ref tok) = token_opt {
            req = req.bearer_auth(tok);
        }
        if let Ok(res) = req.send().await {
            if res.status().is_success() {
                if let Ok(val) = res.json::<serde_json::Value>().await {
                    if let Some(item) = parse_github_repo_item(&val) {
                        return Ok(vec![item]);
                    }
                }
            }
        }
    }

    let mut req = client
        .get("https://api.github.com/search/repositories")
        .query(&[("q", q), ("per_page", "30"), ("sort", "stars")])
        .header("User-Agent", "GitNook-Desktop")
        .header("Accept", "application/vnd.github+json");
    if let Some(ref tok) = token_opt {
        req = req.bearer_auth(tok);
    }

    let res = req
        .send()
        .await
        .map_err(|e| format!("Recherche GitHub impossible: {}", git::redact_secrets(&e.to_string())))?;

    if !res.status().is_success() {
        return Err(format!("Recherche GitHub a répondu HTTP {}", res.status()));
    }

    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse recherche GitHub illisible: {e}"))?;

    let items = val["items"]
        .as_array()
        .map(|arr| arr.iter().filter_map(parse_github_repo_item).collect())
        .unwrap_or_default();

    Ok(items)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_gh_auth_status_active_account() {
        let sample = "\
github.com
  ✓ Logged in to github.com account JessicaMalle (keyring)
  - Active account: true
  - Git operations protocol: https
  - Token: gho_************************************
  - Token scopes: 'gist', 'read:org', 'repo', 'workflow'
";
        let info = parse_gh_auth_status(sample).expect("should parse gh auth status");
        assert_eq!(info.username, "JessicaMalle");
        assert_eq!(info.protocol, "https");
    }

    #[test]
    fn parses_gh_auth_status_multiple_accounts_prefers_active() {
        let sample = "\
github.com
  ✓ Logged in to github.com account OldAccount (keyring)
  - Active account: false
  - Git operations protocol: https
  ✓ Logged in to github.com account ActiveDev (keyring)
  - Active account: true
  - Git operations protocol: ssh
";
        let info = parse_gh_auth_status(sample).expect("should parse active account");
        assert_eq!(info.username, "ActiveDev");
        assert_eq!(info.protocol, "ssh");
    }
}
