mod ai;
mod config;
mod git;
mod github;

use ai::{AiPlanResponse, CliAvailability};
use config::{
    delete_icon_file, load_config_from_disk, pick_project_color, read_icon_as_data_url,
    resolve_active_repo_path, save_config_to_disk, save_project_icon_file, validate_hex_color,
    validate_lucide_icon_name, AppConfig, GitNookServerConfig, ProjectEntry,
};
use git::{CommitInfo, ExecutedCommit, MultiPushResult, PlannedCommit, RepoStatus};
use github::{GitHubLinkResult, GitHubLocalConfig};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiCommitResult {
    pub model_used: String,
    pub commits: Vec<ExecutedCommit>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitNookConnectionInfo {
    pub username: String,
    pub ssh_host: String,
    pub ssh_port: u16,
}

#[tauri::command]
fn load_config() -> Result<AppConfig, String> {
    load_config_from_disk()
}

#[tauri::command]
fn save_config(config: AppConfig) -> Result<AppConfig, String> {
    save_config_to_disk(&config)?;
    Ok(config)
}

#[tauri::command]
fn add_project(path: String) -> Result<AppConfig, String> {
    git::validate_git_repo(&path)?;
    let mut cfg = load_config_from_disk()?;
    if let Some(existing) = cfg.projects.iter().find(|p| p.path == path) {
        cfg.active_project_id = Some(existing.id.clone());
        save_config_to_disk(&cfg)?;
        return Ok(cfg);
    }

    let name = Path::new(&path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.clone());
    let id = format!(
        "proj-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    );
    let color = pick_project_color(cfg.projects.len());
    cfg.projects.push(ProjectEntry {
        id: id.clone(),
        name,
        path,
        color,
        push_target: "__all__".to_string(),
        icon: None,
        lucide_icon: None,
    });
    cfg.active_project_id = Some(id);
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn remove_project(id: String) -> Result<AppConfig, String> {
    let mut cfg = load_config_from_disk()?;
    if let Some(removed_icon) = cfg
        .projects
        .iter()
        .find(|p| p.id == id)
        .and_then(|p| p.icon.clone())
    {
        delete_icon_file(&removed_icon);
    }
    cfg.projects.retain(|p| p.id != id);
    if cfg.active_project_id.as_deref() == Some(id.as_str()) {
        cfg.active_project_id = cfg.projects.first().map(|p| p.id.clone());
    }
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn set_project_icon(id: String, source_path: String) -> Result<AppConfig, String> {
    let mut cfg = load_config_from_disk()?;
    if !cfg.projects.iter().any(|p| p.id == id) {
        return Err("Projet introuvable".to_string());
    }
    let filename = save_project_icon_file(&id, &source_path)?;
    if let Some(proj) = cfg.projects.iter_mut().find(|p| p.id == id) {
        if let Some(old) = proj.icon.take() {
            if old != filename {
                delete_icon_file(&old);
            }
        }
        proj.icon = Some(filename);
        proj.lucide_icon = None;
    }
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn clear_project_icon(id: String) -> Result<AppConfig, String> {
    let mut cfg = load_config_from_disk()?;
    if let Some(proj) = cfg.projects.iter_mut().find(|p| p.id == id) {
        if let Some(old) = proj.icon.take() {
            delete_icon_file(&old);
        }
    }
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn set_project_color(id: String, color: String) -> Result<AppConfig, String> {
    let clean_color = validate_hex_color(&color)?;
    let mut cfg = load_config_from_disk()?;
    let proj = cfg
        .projects
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or_else(|| "Projet introuvable".to_string())?;
    proj.color = clean_color;
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn set_project_lucide_icon(id: String, icon_name: Option<String>) -> Result<AppConfig, String> {
    let validated = match icon_name {
        Some(raw) => Some(validate_lucide_icon_name(&raw)?),
        None => None,
    };
    let mut cfg = load_config_from_disk()?;
    let proj = cfg
        .projects
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or_else(|| "Projet introuvable".to_string())?;
    if let Some(old) = proj.icon.take() {
        delete_icon_file(&old);
    }
    proj.lucide_icon = validated;
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn get_project_icons() -> Result<HashMap<String, String>, String> {
    let cfg = load_config_from_disk()?;
    let mut icons = HashMap::new();
    for proj in &cfg.projects {
        if let Some(filename) = &proj.icon {
            if let Some(data_url) = read_icon_as_data_url(filename) {
                icons.insert(proj.id.clone(), data_url);
            }
        }
    }
    Ok(icons)
}

#[tauri::command]
fn set_project_push_target(id: String, target: String) -> Result<AppConfig, String> {
    let mut cfg = load_config_from_disk()?;
    if let Some(proj) = cfg.projects.iter_mut().find(|p| p.id == id) {
        proj.push_target = target;
    }
    save_config_to_disk(&cfg)?;
    Ok(cfg)
}

#[tauri::command]
async fn get_repo_status(repo_path: String) -> Result<RepoStatus, String> {
    tokio::task::spawn_blocking(move || git::get_repo_status(&repo_path))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn get_file_diff(
    repo_path: String,
    file_path: String,
    status: String,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || git::get_file_diff(&repo_path, &file_path, &status))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn get_commit_history(
    repo_path: String,
    limit: Option<usize>,
) -> Result<Vec<CommitInfo>, String> {
    tokio::task::spawn_blocking(move || git::get_commit_history(&repo_path, limit.unwrap_or(40)))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn get_commit_diff(repo_path: String, hash: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || git::get_commit_diff(&repo_path, &hash))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn plan_ai_commits(repo_path: Option<String>) -> Result<AiPlanResponse, String> {
    let cfg = load_config_from_disk()?;
    let target = resolve_active_repo_path(&cfg, repo_path)?;
    ai::plan_ai_commits(&target, &cfg).await
}

#[tauri::command]
async fn execute_commit_plan(
    repo_path: String,
    commits: Vec<PlannedCommit>,
) -> Result<Vec<ExecutedCommit>, String> {
    tokio::task::spawn_blocking(move || git::execute_commit_plan(&repo_path, &commits))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn ai_commit_now(repo_path: Option<String>) -> Result<AiCommitResult, String> {
    let cfg = load_config_from_disk()?;
    let target = resolve_active_repo_path(&cfg, repo_path)?;
    let plan = ai::plan_ai_commits(&target, &cfg).await?;
    let commits_to_run = plan.commits.clone();
    let executed =
        tokio::task::spawn_blocking(move || git::execute_commit_plan(&target, &commits_to_run))
            .await
            .map_err(|e| format!("Tâche interrompue: {e}"))??;
    Ok(AiCommitResult {
        model_used: plan.model_used,
        commits: executed,
    })
}

#[tauri::command]
fn add_remote(repo_path: String, name: String, url: String) -> Result<(), String> {
    git::add_remote(&repo_path, &name, &url)
}

#[tauri::command]
fn set_remote_url(repo_path: String, name: String, url: String) -> Result<(), String> {
    git::set_remote_url(&repo_path, &name, &url)
}

#[tauri::command]
fn remove_remote(repo_path: String, name: String) -> Result<(), String> {
    git::remove_remote(&repo_path, &name)
}

#[tauri::command]
async fn git_fetch_all(repo_path: String) -> Result<String, String> {
    let cfg = load_config_from_disk()?;
    tokio::task::spawn_blocking(move || git::git_fetch_all(&repo_path, &cfg.gitnook, &cfg.github))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn git_push(
    repo_path: Option<String>,
    target: Option<String>,
) -> Result<MultiPushResult, String> {
    let cfg = load_config_from_disk()?;
    let path = resolve_active_repo_path(&cfg, repo_path)?;
    let chosen_target = target.unwrap_or_else(|| {
        cfg.projects
            .iter()
            .find(|p| p.path == path)
            .map(|p| p.push_target.clone())
            .unwrap_or_else(|| "__all__".to_string())
    });
    tokio::task::spawn_blocking(move || {
        git::git_push(&path, &chosen_target, &cfg.gitnook, &cfg.github)
    })
    .await
    .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn git_pull(repo_path: Option<String>, remote: Option<String>) -> Result<String, String> {
    let cfg = load_config_from_disk()?;
    let path = resolve_active_repo_path(&cfg, repo_path)?;
    tokio::task::spawn_blocking(move || {
        git::git_pull(&path, remote.as_deref(), &cfg.gitnook, &cfg.github)
    })
    .await
    .map_err(|e| format!("Tâche interrompue: {e}"))?
}

#[tauri::command]
async fn test_gitnook_connection(url: String, token: String) -> Result<GitNookConnectionInfo, String> {
    let base = url.trim().trim_end_matches('/').to_string();
    if base.is_empty() || token.trim().is_empty() {
        return Err("URL du serveur GitNook et token requis".to_string());
    }
    let client = reqwest::Client::new();
    let res = client
        .get(format!("{base}/api/auth/me"))
        .bearer_auth(token.trim())
        .send()
        .await
        .map_err(|e| format!("Connexion impossible à {base}: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("GitNook a répondu HTTP {}", res.status()));
    }
    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse GitNook illisible: {e}"))?;

    let username = val["user"]["username"]
        .as_str()
        .ok_or_else(|| "Token invalide ou non reconnu par GitNook".to_string())?
        .to_string();
    let ssh_host = val["ssh_host"]
        .as_str()
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            base.trim_start_matches("https://")
                .trim_start_matches("http://")
                .split(':')
                .next()
                .unwrap_or("localhost")
                .to_string()
        });
    let ssh_port = val["ssh_port"].as_u64().unwrap_or(2222) as u16;

    Ok(GitNookConnectionInfo {
        username,
        ssh_host,
        ssh_port,
    })
}

#[tauri::command]
async fn link_gitnook_repo(
    repo_path: String,
    remote_name: String,
    repo_name: String,
    description: String,
    is_private: bool,
    protocol: String,
) -> Result<String, String> {
    git::validate_git_repo(&repo_path)?;
    let mut cfg = load_config_from_disk()?;
    let server: &GitNookServerConfig = &cfg.gitnook;
    let base = server.url.trim().trim_end_matches('/').to_string();
    let tok = server.token.trim().to_string();
    if base.is_empty() || tok.is_empty() {
        return Err("Configure d'abord ton serveur GitNook et ton token dans les Réglages".to_string());
    }

    let info = test_gitnook_connection(base.clone(), tok.clone()).await?;
    if cfg.gitnook.username != info.username
        || cfg.gitnook.ssh_host != info.ssh_host
        || cfg.gitnook.ssh_port != info.ssh_port
    {
        cfg.gitnook.username = info.username.clone();
        cfg.gitnook.ssh_host = info.ssh_host.clone();
        cfg.gitnook.ssh_port = info.ssh_port;
        let _ = save_config_to_disk(&cfg);
    }

    let clean_repo = repo_name.trim().trim_end_matches(".git");
    if clean_repo.is_empty() {
        return Err("Nom du dépôt GitNook requis".to_string());
    }

    let client = reqwest::Client::new();
    let res = client
        .post(format!("{base}/api/repos"))
        .bearer_auth(&tok)
        .json(&serde_json::json!({
            "name": clean_repo,
            "description": description.trim(),
            "is_private": is_private,
        }))
        .send()
        .await
        .map_err(|e| format!("Erreur réseau GitNook: {e}"))?;

    if !res.status().is_success() {
        let txt = res.text().await.unwrap_or_default();
        // If repo already exists on GitNook, link remote cleanly anyway
        if !txt.contains("UNIQUE") && !txt.contains("existe") && !txt.contains("impossible") {
            return Err(format!("Création dépôt GitNook impossible: {txt}"));
        }
    }

    let remote_url = if protocol == "ssh" {
        if info.ssh_port == 22 {
            format!("ssh://git@{}/{}/{}.git", info.ssh_host, info.username, clean_repo)
        } else {
            format!(
                "ssh://git@{}:{}/{}/{}.git",
                info.ssh_host, info.ssh_port, info.username, clean_repo
            )
        }
    } else {
        format!("{base}/{}/{}.git", info.username, clean_repo)
    };

    let clean_remote = remote_name.trim();
    if git::add_remote(&repo_path, clean_remote, &remote_url).is_err() {
        git::set_remote_url(&repo_path, clean_remote, &remote_url)?;
    }
    Ok(remote_url)
}

#[tauri::command]
async fn detect_github_config() -> Result<GitHubLocalConfig, String> {
    let cfg = load_config_from_disk()?;
    tokio::task::spawn_blocking(move || github::detect_github_local_config(&cfg.github))
        .await
        .map_err(|e| format!("Tâche interrompue: {e}"))
}

#[tauri::command]
async fn test_github_connection(token: String) -> Result<String, String> {
    github::fetch_github_username(&token).await
}

#[tauri::command]
async fn link_github_repo(
    repo_path: String,
    remote_name: String,
    repo_name: String,
    description: String,
    is_private: bool,
    protocol: String,
) -> Result<GitHubLinkResult, String> {
    let mut cfg = load_config_from_disk()?;
    let result = github::link_github_repo(
        &repo_path,
        &remote_name,
        &repo_name,
        &description,
        is_private,
        &protocol,
        &cfg.github,
    )
    .await?;
    if !cfg.github.token.trim().is_empty() && cfg.github.username != result.username {
        cfg.github.username = result.username.clone();
        let _ = save_config_to_disk(&cfg);
    }
    Ok(result)
}

#[tauri::command]
async fn check_cli_availability() -> CliAvailability {
    ai::check_cli_availability().await
}

fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let show_i =
                MenuItem::with_id(app, "show", "Ouvrir GitNook Desktop", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let ai_commit_i = MenuItem::with_id(
                app,
                "ai_commit",
                "Commit IA (modèle léger)",
                true,
                None::<&str>,
            )?;
            let push_i = MenuItem::with_id(app, "push", "Push", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_i =
                MenuItem::with_id(app, "quit", "Quitter GitNook Desktop", true, None::<&str>)?;
            let menu =
                Menu::with_items(app, &[&show_i, &sep1, &ai_commit_i, &push_i, &sep2, &quit_i])?;

            let tray_icon_bytes = include_bytes!("../icons/tray-icon.png");
            let tray_img = Image::from_bytes(tray_icon_bytes)?;

            TrayIconBuilder::new()
                .icon_templated(tray_img)
                .tooltip("GitNook Desktop")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "ai_commit" => {
                        show_main_window(app);
                        let _ = app.emit("tray-ai-commit", ());
                    }
                    "push" => {
                        show_main_window(app);
                        let _ = app.emit("tray-push", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false)
                                && win.is_focused().unwrap_or(false)
                            {
                                let _ = win.hide();
                            } else {
                                show_main_window(app);
                            }
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_config,
            save_config,
            add_project,
            remove_project,
            set_project_push_target,
            set_project_icon,
            clear_project_icon,
            set_project_color,
            set_project_lucide_icon,
            get_project_icons,
            get_repo_status,
            get_file_diff,
            get_commit_history,
            get_commit_diff,
            plan_ai_commits,
            execute_commit_plan,
            ai_commit_now,
            add_remote,
            set_remote_url,
            remove_remote,
            git_fetch_all,
            git_push,
            git_pull,
            test_gitnook_connection,
            link_gitnook_repo,
            detect_github_config,
            test_github_connection,
            link_github_repo,
            check_cli_availability,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GitNook Desktop");
}
