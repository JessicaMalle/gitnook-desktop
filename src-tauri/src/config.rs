use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AiProvider {
    Agy,
    Claude,
    GeminiApi,
    AnthropicApi,
    OpenAiApi,
}

impl Default for AiProvider {
    fn default() -> Self {
        Self::Agy
    }
}

fn default_push_target() -> String {
    "__all__".to_string()
}

fn default_ssh_port() -> u16 {
    2222
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectEntry {
    pub id: String,
    pub name: String,
    pub path: String,
    pub color: String,
    #[serde(default = "default_push_target")]
    pub push_target: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct GitNookServerConfig {
    pub url: String,
    pub username: String,
    pub token: String,
    pub ssh_host: String,
    #[serde(default = "default_ssh_port")]
    pub ssh_port: u16,
}

impl Default for GitNookServerConfig {
    fn default() -> Self {
        Self {
            url: String::new(),
            username: String::new(),
            token: String::new(),
            ssh_host: String::new(),
            ssh_port: 2222,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub projects: Vec<ProjectEntry>,
    pub active_project_id: Option<String>,
    pub ai_provider: AiProvider,
    /// Empty string = automatically enforce the lightest model for the chosen provider.
    pub ai_model: String,
    pub api_key: String,
    pub commit_language: String,
    pub preview_before_commit: bool,
    pub theme: String,
    pub gitnook: GitNookServerConfig,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            projects: Vec::new(),
            active_project_id: None,
            ai_provider: AiProvider::Agy,
            ai_model: String::new(),
            api_key: String::new(),
            commit_language: "en".to_string(),
            preview_before_commit: false,
            theme: "system".to_string(),
            gitnook: GitNookServerConfig::default(),
        }
    }
}

const PALETTE: [&str; 6] = [
    "#9333ea", "#db2777", "#6366f1", "#a855f7", "#ec4899", "#14b8a6",
];

pub fn pick_project_color(index: usize) -> String {
    PALETTE[index % PALETTE.len()].to_string()
}

fn home_dir() -> Result<PathBuf, String> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .map_err(|_| "Impossible de localiser le répertoire personnel".to_string())?;
    Ok(PathBuf::from(home))
}

pub fn config_path() -> Result<PathBuf, String> {
    Ok(home_dir()?
        .join(".config")
        .join("gitnook-desktop")
        .join("config.json"))
}

fn legacy_config_path() -> Result<PathBuf, String> {
    Ok(home_dir()?
        .join(".config")
        .join("git-pilot")
        .join("config.json"))
}

pub fn load_config_from_disk() -> Result<AppConfig, String> {
    let path = config_path()?;
    if !path.exists() {
        // Seamless migration from ~/.config/git-pilot/config.json if present
        if let Ok(legacy) = legacy_config_path() {
            if legacy.exists() {
                if let Ok(raw) = fs::read_to_string(&legacy) {
                    if let Ok(cfg) = serde_json::from_str::<AppConfig>(&raw) {
                        save_config_to_disk(&cfg)?;
                        return Ok(cfg);
                    }
                }
            }
        }

        let cfg = AppConfig::default();
        save_config_to_disk(&cfg)?;
        return Ok(cfg);
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }

    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Lecture config impossible: {e}"))?;
    let cfg: AppConfig = serde_json::from_str(&raw)
        .map_err(|e| format!("Config JSON invalide: {e}"))?;
    Ok(cfg)
}

pub fn save_config_to_disk(config: &AppConfig) -> Result<(), String> {
    let path = config_path()?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Création dossier config impossible: {e}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(parent, fs::Permissions::from_mode(0o700));
        }
    }
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Sérialisation config impossible: {e}"))?;

    let tmp_path = path.with_extension("json.tmp");
    let mut file = {
        let mut opts = fs::OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        opts.open(&tmp_path)
            .map_err(|e| format!("Écriture config impossible: {e}"))?
    };
    file.write_all(json.as_bytes())
        .map_err(|e| format!("Écriture config impossible: {e}"))?;
    drop(file);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp_path, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp_path, &path).map_err(|e| format!("Sauvegarde config impossible: {e}"))
}

pub fn resolve_active_repo_path(config: &AppConfig, repo_path: Option<String>) -> Result<String, String> {
    if let Some(p) = repo_path {
        if !p.trim().is_empty() {
            return Ok(p);
        }
    }
    if let Some(active_id) = &config.active_project_id {
        if let Some(proj) = config.projects.iter().find(|p| &p.id == active_id) {
            return Ok(proj.path.clone());
        }
    }
    config
        .projects
        .first()
        .map(|p| p.path.clone())
        .ok_or_else(|| "Aucun projet actif sélectionné".to_string())
}
