use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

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

fn default_initials_mode() -> String {
    "smart".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectEntry {
    pub id: String,
    pub name: String,
    pub path: String,
    pub color: String,
    #[serde(default = "default_push_target")]
    pub push_target: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub lucide_icon: Option<String>,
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

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct GitHubConfig {
    pub username: String,
    pub token: String,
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
    #[serde(default = "default_initials_mode")]
    pub initials_mode: String,
    pub gitnook: GitNookServerConfig,
    #[serde(default)]
    pub github: GitHubConfig,
    #[serde(default)]
    pub default_clone_dir: String,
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
            initials_mode: default_initials_mode(),
            gitnook: GitNookServerConfig::default(),
            github: GitHubConfig::default(),
            default_clone_dir: String::new(),
        }
    }
}

pub fn resolve_default_clone_dir(configured: &str) -> String {
    let trimmed = configured.trim();
    if !trimmed.is_empty() && Path::new(trimmed).is_dir() {
        return trimmed.to_string();
    }
    if let Ok(home) = home_dir() {
        let projects = home.join("Projects");
        if projects.is_dir() {
            return projects.to_string_lossy().to_string();
        }
        return home.to_string_lossy().to_string();
    }
    String::new()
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

const MAX_ICON_BYTES: u64 = 5 * 1024 * 1024;

pub fn icons_dir() -> Result<PathBuf, String> {
    Ok(home_dir()?
        .join(".config")
        .join("gitnook-desktop")
        .join("icons"))
}

pub fn mime_for_extension(ext: &str) -> Option<&'static str> {
    match ext.to_ascii_lowercase().as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "gif" => Some("image/gif"),
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

pub fn validate_icon_filename(name: &str) -> Result<&str, String> {
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
        return Err("Nom de fichier d'icône invalide".to_string());
    }
    Ok(name)
}

pub fn save_project_icon_file(project_id: &str, source_path: &str) -> Result<String, String> {
    if project_id.is_empty()
        || !project_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Identifiant de projet invalide".to_string());
    }

    let src = Path::new(source_path);
    let meta = fs::metadata(src).map_err(|_| "Fichier image introuvable".to_string())?;
    if !meta.is_file() {
        return Err("Le chemin sélectionné n'est pas un fichier".to_string());
    }
    if meta.len() > MAX_ICON_BYTES {
        return Err("L'image dépasse la limite de 5 Mo".to_string());
    }

    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .filter(|e| mime_for_extension(e).is_some())
        .ok_or_else(|| {
            "Format d'image non supporté (PNG, JPG, WebP, GIF ou SVG requis)".to_string()
        })?;

    let dir = icons_dir()?;
    fs::create_dir_all(&dir).map_err(|e| format!("Création dossier icônes impossible: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&dir, fs::Permissions::from_mode(0o700));
    }

    let bytes = fs::read(src).map_err(|e| format!("Lecture image impossible: {e}"))?;
    let filename = format!("{project_id}.{ext}");
    let dest = dir.join(&filename);
    let tmp_path = dir.join(format!("{filename}.tmp"));

    let mut file = {
        let mut opts = fs::OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        opts.open(&tmp_path)
            .map_err(|e| format!("Écriture icône impossible: {e}"))?
    };
    file.write_all(&bytes)
        .map_err(|e| format!("Écriture icône impossible: {e}"))?;
    drop(file);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp_path, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp_path, &dest).map_err(|e| format!("Sauvegarde icône impossible: {e}"))?;

    Ok(filename)
}

pub fn delete_icon_file(filename: &str) {
    if let Ok(clean) = validate_icon_filename(filename) {
        if let Ok(dir) = icons_dir() {
            let _ = fs::remove_file(dir.join(clean));
        }
    }
}

pub fn read_icon_as_data_url(filename: &str) -> Option<String> {
    let clean = validate_icon_filename(filename).ok()?;
    let path = icons_dir().ok()?.join(clean);
    let meta = fs::metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > MAX_ICON_BYTES {
        return None;
    }
    let ext = path.extension().and_then(|e| e.to_str())?;
    let mime = mime_for_extension(ext)?;
    let bytes = fs::read(&path).ok()?;
    let b64 = STANDARD.encode(bytes);
    Some(format!("data:{mime};base64,{b64}"))
}

pub fn validate_hex_color(color: &str) -> Result<String, String> {
    let trimmed = color.trim();
    if trimmed.len() != 7
        || !trimmed.starts_with('#')
        || !trimmed[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err("Couleur invalide (format #RRGGBB requis)".to_string());
    }
    Ok(trimmed.to_ascii_lowercase())
}

pub fn validate_lucide_icon_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.len() > 40
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
    {
        return Err("Nom d'icône invalide".to_string());
    }
    Ok(trimmed.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_config_defaults_are_backward_compatible() {
        let legacy_json = r##"{
            "projects": [
                {
                    "id": "proj-1",
                    "name": "gitnook",
                    "path": "/tmp/gitnook",
                    "color": "#9333ea"
                }
            ]
        }"##;
        let cfg: AppConfig = serde_json::from_str(legacy_json).expect("deserialize legacy config");
        assert_eq!(cfg.initials_mode, "smart");
        assert_eq!(cfg.projects.len(), 1);
        assert_eq!(cfg.projects[0].icon, None);
        assert_eq!(cfg.projects[0].lucide_icon, None);
    }

    #[test]
    fn validate_hex_color_checks_strict_rrggbb() {
        assert_eq!(validate_hex_color("#9333ea").unwrap(), "#9333ea");
        assert_eq!(validate_hex_color(" #AABBCC ").unwrap(), "#aabbcc");
        assert!(validate_hex_color("red").is_err());
        assert!(validate_hex_color("#fff").is_err());
        assert!(validate_hex_color("#12345g").is_err());
        assert!(validate_hex_color("javascript:alert(1)").is_err());
    }

    #[test]
    fn validate_lucide_icon_name_checks_kebab_case() {
        assert_eq!(validate_lucide_icon_name("gamepad-2").unwrap(), "gamepad-2");
        assert_eq!(validate_lucide_icon_name(" sparkles ").unwrap(), "sparkles");
        assert!(validate_lucide_icon_name("").is_err());
        assert!(validate_lucide_icon_name("../evil").is_err());
        assert!(validate_lucide_icon_name("Code_2").is_err());
    }

    #[test]
    fn validate_icon_filename_rejects_traversal_and_accepts_safe_names() {
        assert!(validate_icon_filename("../a.png").is_err());
        assert!(validate_icon_filename("a/b.png").is_err());
        assert!(validate_icon_filename("a\\b.png").is_err());
        assert!(validate_icon_filename("").is_err());
        assert!(validate_icon_filename("..").is_err());
        assert_eq!(validate_icon_filename("proj-123.png").unwrap(), "proj-123.png");
    }

    #[test]
    fn mime_for_extension_allows_safe_images_only() {
        assert_eq!(mime_for_extension("png"), Some("image/png"));
        assert_eq!(mime_for_extension("JPG"), Some("image/jpeg"));
        assert_eq!(mime_for_extension("jpeg"), Some("image/jpeg"));
        assert_eq!(mime_for_extension("webp"), Some("image/webp"));
        assert_eq!(mime_for_extension("gif"), Some("image/gif"));
        assert_eq!(mime_for_extension("svg"), Some("image/svg+xml"));
        assert_eq!(mime_for_extension("html"), None);
        assert_eq!(mime_for_extension("exe"), None);
    }
}
