use crate::config::{AiProvider, AppConfig};
use crate::git::{enriched_path, get_repo_status, run_git, PlannedCommit};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CliAvailability {
    pub agy_available: bool,
    pub claude_available: bool,
    pub agy_lightest_model: String,
    pub claude_lightest_model: String,
    pub gemini_lightest_model: String,
    pub anthropic_lightest_model: String,
    pub openai_lightest_model: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiPlanResponse {
    pub model_used: String,
    pub commits: Vec<PlannedCommit>,
}

#[derive(Debug, Deserialize)]
struct RawAiPlan {
    commits: Vec<PlannedCommit>,
}

fn find_binary(name: &str) -> Option<String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let local_bin = format!("{home}/.local/bin/{name}");
    if Path::new(&local_bin).is_file() {
        return Some(local_bin);
    }
    for dir in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
        let candidate = format!("{dir}/{name}");
        if Path::new(&candidate).is_file() {
            return Some(candidate);
        }
    }
    let path_var = std::env::var("PATH").unwrap_or_default();
    for dir in path_var.split(':') {
        if dir.is_empty() {
            continue;
        }
        let candidate = Path::new(dir).join(name);
        if candidate.is_file() {
            return Some(candidate.to_string_lossy().to_string());
        }
    }
    None
}

fn parse_agy_models_output(raw: &str) -> Vec<String> {
    raw.lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !l.starts_with("Fetching"))
        .map(|l| l.split('\t').next().unwrap_or(l).trim().to_string())
        .filter(|id| !id.is_empty())
        .collect()
}

fn model_lightness_score(model_name: &str) -> i32 {
    let lower = model_name.to_lowercase();
    let mut score = 500;
    if lower.contains("flash-lite") || lower.contains("flash_lite") || lower.contains("flash lite") {
        score = 10;
    } else if lower.contains("nano") {
        score = 20;
    } else if lower.contains("haiku") {
        score = 30;
    } else if lower.contains("hydrogen") {
        score = 35;
    } else if lower.contains("flash") {
        score = 40;
    } else if lower.contains("-mini") || lower.contains("_mini") || lower.contains(" mini") {
        score = 50;
    } else if lower.contains("carbon") {
        score = 80;
    } else if lower.contains("sonnet") {
        score = 100;
    } else if lower.contains("neon") {
        score = 200;
    } else if lower.contains("opus") || lower.contains("orchestrator") || lower.contains("pro") {
        score = 300;
    }

    if lower.contains("-xhigh") || lower.contains("(xhigh)") {
        score += 20;
    } else if lower.contains("-high") || lower.contains("(high)") {
        score += 10;
    } else if lower.contains("-low") || lower.contains("(low)") || lower.ends_with(" low") {
        score -= 10;
    } else if lower.contains("-medium") || lower.contains("(medium)") {
        score += 0;
    }
    score
}

pub fn pick_lightest_from_list(models: &[String]) -> String {
    models
        .iter()
        .map(|m| m.trim())
        .filter(|m| !m.is_empty())
        .min_by_key(|m| model_lightness_score(m))
        .map(|m| m.to_string())
        .unwrap_or_else(|| "gemini-4-hydrogen-low".to_string())
}

pub async fn detect_agy_lightest_model() -> String {
    let Some(bin) = find_binary("agy") else {
        return "gemini-4-hydrogen-low".to_string();
    };
    let home = std::env::var("HOME").unwrap_or_default();
    let out = Command::new(bin)
        .arg("models")
        .env("HOME", &home)
        .env("PATH", enriched_path())
        .output()
        .await;

    if let Ok(output) = out {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            let list = parse_agy_models_output(&text);
            if !list.is_empty() {
                return pick_lightest_from_list(&list);
            }
        }
    }
    "gemini-4-hydrogen-low".to_string()
}

pub async fn check_cli_availability() -> CliAvailability {
    let agy_available = find_binary("agy").is_some();
    let claude_available = find_binary("claude").is_some();
    let agy_lightest_model = if agy_available {
        detect_agy_lightest_model().await
    } else {
        "gemini-4-hydrogen-low".to_string()
    };

    CliAvailability {
        agy_available,
        claude_available,
        agy_lightest_model,
        claude_lightest_model: "haiku".to_string(),
        gemini_lightest_model: "gemini-2.5-flash-lite".to_string(),
        anthropic_lightest_model: "claude-haiku-4-5".to_string(),
        openai_lightest_model: "gpt-4.1-nano".to_string(),
    }
}

pub fn resolve_effective_model(
    provider: &AiProvider,
    custom_model: &str,
    agy_lightest: &str,
) -> String {
    let trimmed = custom_model.split('\t').next().unwrap_or(custom_model).trim();
    if !trimmed.is_empty() {
        return trimmed.to_string();
    }
    match provider {
        AiProvider::Agy => agy_lightest
            .split('\t')
            .next()
            .unwrap_or(agy_lightest)
            .trim()
            .to_string(),
        AiProvider::Claude => "haiku".to_string(),
        AiProvider::GeminiApi => "gemini-2.5-flash-lite".to_string(),
        AiProvider::AnthropicApi => "claude-haiku-4-5".to_string(),
        AiProvider::OpenAiApi => "gpt-4.1-nano".to_string(),
    }
}

fn truncate_utf8(mut text: String, max_bytes: usize, suffix: &str) -> String {
    if text.len() > max_bytes {
        let mut end = max_bytes;
        while !text.is_char_boundary(end) && end > 0 {
            end -= 1;
        }
        text.truncate(end);
        text.push_str(suffix);
    }
    text
}

fn summarize_changed_files_for_prompt(changed_files: &[String]) -> String {
    let mut by_dir: std::collections::BTreeMap<String, Vec<&String>> =
        std::collections::BTreeMap::new();
    for f in changed_files {
        let dir = match f.rfind('/') {
            Some(idx) => format!("{}/", &f[..idx]),
            None => String::new(),
        };
        by_dir.entry(dir).or_default().push(f);
    }

    let mut lines = Vec::new();
    for (dir, files) in by_dir {
        if !dir.is_empty() && files.len() > 6 {
            lines.push(format!("- {dir} ({} files)", files.len()));
        } else {
            for f in files {
                lines.push(format!("- {f}"));
            }
        }
    }
    lines.join("\n")
}

fn build_prompt(repo_path: &str, changed_files: &[String], lang: &str) -> Result<String, String> {
    let status = truncate_utf8(
        run_git(repo_path, &["status", "--porcelain=v1", "-uall"]).unwrap_or_default(),
        4_000,
        "\n... [status tronqué]",
    );
    let diff_stat = truncate_utf8(
        run_git(repo_path, &["diff", "HEAD", "--stat"])
            .unwrap_or_else(|_| run_git(repo_path, &["diff", "--stat"]).unwrap_or_default()),
        4_000,
        "\n... [diff stat tronqué]",
    );
    let diff_patch = truncate_utf8(
        run_git(repo_path, &["diff", "HEAD"])
            .unwrap_or_else(|_| run_git(repo_path, &["diff"]).unwrap_or_default()),
        16_000,
        "\n... [diff tronqué pour rester léger et rapide]",
    );

    let recent_log = run_git(repo_path, &["log", "-n", "8", "--oneline"]).unwrap_or_default();
    let lang_rule = if lang == "fr" {
        "Write commit messages in French using Conventional Commits (e.g. feat(...): ..., fix(...): ...)."
    } else {
        "Write concise English commit messages using Conventional Commits (e.g. feat(scope): ..., fix(scope): ...)."
    };

    let files_list = summarize_changed_files_for_prompt(changed_files);

    Ok(format!(
        "You are a precise Git commit planner. Analyze the repository changes and group them into 1 or more logical, coherent commits.\n\
        Rules:\n\
        1. Return ONLY valid JSON matching exactly: {{\"commits\":[{{\"message\":\"type(scope): summary\",\"files\":[\"path/to/file\",\"dir/prefix/\"]}}]}}\n\
        2. Every item listed under CHANGED ITEMS must be covered by exactly one commit's \"files\" array. Use exact file paths, or a directory prefix ending with '/' (e.g. \"assets/audio/sfx/combat/\") when matching a collapsed directory.\n\
        3. Group related files together; split unrelated themes (e.g. feature vs docs vs assets) into separate commits.\n\
        4. {lang_rule}\n\
        5. Do not include markdown fences or any text outside the JSON object.\n\n\
        RECENT COMMITS:\n{recent_log}\n\
        CHANGED ITEMS (must all be covered):\n{files_list}\n\n\
        GIT STATUS:\n{status}\n\
        GIT DIFF STAT:\n{diff_stat}\n\
        GIT DIFF:\n{diff_patch}"
    ))
}

pub fn extract_and_validate_plan(raw_text: &str, changed_files: &[String]) -> Result<Vec<PlannedCommit>, String> {
    let cleaned = raw_text
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    let start = cleaned
        .find('{')
        .ok_or_else(|| format!("Réponse IA sans JSON valide: {}", &cleaned.chars().take(180).collect::<String>()))?;
    let end = cleaned
        .rfind('}')
        .ok_or_else(|| "Réponse IA JSON incomplète".to_string())?;

    let slice = &cleaned[start..=end];
    let parsed: RawAiPlan = serde_json::from_str(slice)
        .map_err(|e| format!("Parsing JSON IA impossible: {e}"))?;

    let valid_set: HashSet<String> = changed_files.iter().cloned().collect();
    let mut assigned: HashSet<String> = HashSet::new();
    let mut result: Vec<PlannedCommit> = Vec::new();

    for c in parsed.commits {
        let msg = c.message.trim().to_string();
        if msg.is_empty() {
            continue;
        }
        let mut files = Vec::new();
        for f in c.files {
            if valid_set.contains(&f) {
                if assigned.insert(f.clone()) {
                    files.push(f);
                }
            } else {
                let prefix = if f.ends_with('/') {
                    f.clone()
                } else {
                    format!("{}/", f.trim_end_matches('/'))
                };
                for candidate in changed_files {
                    if candidate.starts_with(&prefix) && assigned.insert(candidate.clone()) {
                        files.push(candidate.clone());
                    }
                }
            }
        }
        if !files.is_empty() {
            result.push(PlannedCommit { message: msg, files });
        }
    }

    // Ensure every changed file is assigned even if the model missed one
    let missing: Vec<String> = changed_files
        .iter()
        .filter(|f| !assigned.contains(*f))
        .cloned()
        .collect();
    if !missing.is_empty() {
        if let Some(last) = result.last_mut() {
            last.files.extend(missing);
        } else {
            result.push(PlannedCommit {
                message: "chore: commit pending changes".to_string(),
                files: missing,
            });
        }
    }

    if result.is_empty() {
        return Err("L'IA n'a produit aucun commit exploitable".to_string());
    }

    // Merge duplicate commit messages if any
    let mut merged: Vec<PlannedCommit> = Vec::new();
    let mut msg_idx: HashMap<String, usize> = HashMap::new();
    for item in result {
        if let Some(&idx) = msg_idx.get(&item.message) {
            merged[idx].files.extend(item.files);
        } else {
            msg_idx.insert(item.message.clone(), merged.len());
            merged.push(item);
        }
    }

    Ok(merged)
}

async fn invoke_agy(prompt: &str, model: &str, repo_path: &str) -> Result<String, String> {
    let bin = find_binary("agy")
        .ok_or_else(|| "CLI `agy` introuvable dans ~/.local/bin ou PATH".to_string())?;
    let home = std::env::var("HOME").unwrap_or_default();

    let output = Command::new(bin)
        .current_dir(repo_path)
        .args(["--model", model, "-p", prompt])
        .env("HOME", home)
        .env("PATH", enriched_path())
        .output()
        .await
        .map_err(|e| format!("Échec exécution agy: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if output.status.success() && !stdout.is_empty() {
        Ok(stdout)
    } else {
        Err(format!(
            "agy a échoué ({}): {}",
            output.status,
            if !stderr.is_empty() { stderr } else { stdout }
        ))
    }
}

async fn invoke_claude(prompt: &str, model: &str, repo_path: &str) -> Result<String, String> {
    let bin = find_binary("claude")
        .ok_or_else(|| "CLI `claude` introuvable dans ~/.local/bin ou PATH".to_string())?;
    let home = std::env::var("HOME").unwrap_or_default();

    let output = Command::new(bin)
        .current_dir(repo_path)
        .args(["--model", model, "-p", prompt])
        .env("HOME", home)
        .env("PATH", enriched_path())
        .output()
        .await
        .map_err(|e| format!("Échec exécution claude: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if output.status.success() && !stdout.is_empty() {
        Ok(stdout)
    } else {
        Err(format!(
            "claude a échoué ({}): {}",
            output.status,
            if !stderr.is_empty() { stderr } else { stdout }
        ))
    }
}

async fn invoke_gemini_api(
    prompt: &str,
    model: &str,
    api_key: &str,
    json_mode: bool,
) -> Result<String, String> {
    if api_key.trim().is_empty() {
        return Err("Clé API Gemini manquante dans les réglages".to_string());
    }
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model,
        api_key.trim()
    );
    let gen_cfg = if json_mode {
        serde_json::json!({ "temperature": 0.1, "responseMimeType": "application/json" })
    } else {
        serde_json::json!({ "temperature": 0.2 })
    };
    let body = serde_json::json!({
        "contents": [{ "parts": [{ "text": prompt }] }],
        "generationConfig": gen_cfg
    });
    let client = reqwest::Client::new();
    let res = client
        .post(&url)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau Gemini API: {e}"))?;
    let status = res.status();
    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse Gemini illisible: {e}"))?;
    if !status.is_success() {
        return Err(format!("Gemini API ({status}): {val}"));
    }
    val["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| format!("Format réponse Gemini inattendu: {val}"))
}

async fn invoke_anthropic_api(prompt: &str, model: &str, api_key: &str) -> Result<String, String> {
    if api_key.trim().is_empty() {
        return Err("Clé API Anthropic manquante dans les réglages".to_string());
    }
    let body = serde_json::json!({
        "model": model,
        "max_tokens": 2048,
        "temperature": 0.1,
        "messages": [{ "role": "user", "content": prompt }]
    });
    let client = reqwest::Client::new();
    let res = client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key.trim())
        .header("anthropic-version", "2023-06-01")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau Anthropic API: {e}"))?;
    let status = res.status();
    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse Anthropic illisible: {e}"))?;
    if !status.is_success() {
        return Err(format!("Anthropic API ({status}): {val}"));
    }
    val["content"][0]["text"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| format!("Format réponse Anthropic inattendu: {val}"))
}

async fn invoke_openai_api(
    prompt: &str,
    model: &str,
    api_key: &str,
    json_mode: bool,
) -> Result<String, String> {
    if api_key.trim().is_empty() {
        return Err("Clé API OpenAI manquante dans les réglages".to_string());
    }
    let body = if json_mode {
        serde_json::json!({
            "model": model,
            "temperature": 0.1,
            "response_format": { "type": "json_object" },
            "messages": [{ "role": "user", "content": prompt }]
        })
    } else {
        serde_json::json!({
            "model": model,
            "temperature": 0.2,
            "messages": [{ "role": "user", "content": prompt }]
        })
    };
    let client = reqwest::Client::new();
    let res = client
        .post("https://api.openai.com/v1/chat/completions")
        .bearer_auth(api_key.trim())
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau OpenAI API: {e}"))?;
    let status = res.status();
    let val: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Réponse OpenAI illisible: {e}"))?;
    if !status.is_success() {
        return Err(format!("OpenAI API ({status}): {val}"));
    }
    val["choices"][0]["message"]["content"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| format!("Format réponse OpenAI inattendu: {val}"))
}

pub async fn run_lightweight_prompt(
    repo_path: &str,
    config: &AppConfig,
    prompt: &str,
    json_mode: bool,
) -> Result<(String, String), String> {
    let agy_lightest = if config.ai_provider == AiProvider::Agy && config.ai_model.trim().is_empty() {
        detect_agy_lightest_model().await
    } else {
        "gemini-4-hydrogen-low".to_string()
    };

    let model = resolve_effective_model(&config.ai_provider, &config.ai_model, &agy_lightest);

    let raw = match config.ai_provider {
        AiProvider::Agy => invoke_agy(prompt, &model, repo_path).await?,
        AiProvider::Claude => invoke_claude(prompt, &model, repo_path).await?,
        AiProvider::GeminiApi => invoke_gemini_api(prompt, &model, &config.api_key, json_mode).await?,
        AiProvider::AnthropicApi => invoke_anthropic_api(prompt, &model, &config.api_key).await?,
        AiProvider::OpenAiApi => invoke_openai_api(prompt, &model, &config.api_key, json_mode).await?,
    };

    Ok((model, raw))
}

pub async fn plan_ai_commits(repo_path: &str, config: &AppConfig) -> Result<AiPlanResponse, String> {
    let status = get_repo_status(repo_path)?;
    if status.files.is_empty() {
        return Err("Aucun changement à commiter dans ce projet".to_string());
    }

    let changed_files: Vec<String> = status.files.iter().map(|f| f.path.clone()).collect();
    let prompt = build_prompt(repo_path, &changed_files, &config.commit_language)?;
    let (model, raw) = run_lightweight_prompt(repo_path, config, &prompt, true).await?;

    let commits = extract_and_validate_plan(&raw, &changed_files)?;
    Ok(AiPlanResponse {
        model_used: model,
        commits,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_lightest_model_from_list() {
        let models = vec![
            "Claude Opus 5.5 (High)".to_string(),
            "Claude Sonnet 5.5 (Medium)".to_string(),
            "Claude Sonnet 5.5 (Low)".to_string(),
            "Claude Opus 5.5 (Low)".to_string(),
        ];
        assert_eq!(pick_lightest_from_list(&models), "Claude Sonnet 5.5 (Low)");

        let with_flash_lite = vec![
            "Claude Sonnet 5.5 (Low)".to_string(),
            "Gemini Flash Lite".to_string(),
            "GPT Mini".to_string(),
        ];
        assert_eq!(pick_lightest_from_list(&with_flash_lite), "Gemini Flash Lite");
    }

    #[test]
    fn enforces_lightest_defaults_when_model_blank() {
        assert_eq!(
            resolve_effective_model(&AiProvider::Claude, "", "Claude Sonnet 5.5 (Low)"),
            "haiku"
        );
        assert_eq!(
            resolve_effective_model(&AiProvider::GeminiApi, "  ", "Claude Sonnet 5.5 (Low)"),
            "gemini-2.5-flash-lite"
        );
        assert_eq!(
            resolve_effective_model(&AiProvider::AnthropicApi, "", "Claude Sonnet 5.5 (Low)"),
            "claude-haiku-4-5"
        );
        assert_eq!(
            resolve_effective_model(&AiProvider::OpenAiApi, "", "Claude Sonnet 5.5 (Low)"),
            "gpt-4.1-nano"
        );
        assert_eq!(
            resolve_effective_model(&AiProvider::Agy, "", "Claude Sonnet 5.5 (Low)"),
            "Claude Sonnet 5.5 (Low)"
        );
    }

    #[test]
    fn extracts_and_assigns_all_files() {
        let changed = vec!["src/a.rs".to_string(), "README.md".to_string(), "src/b.rs".to_string()];
        let raw = r#"```json
        {
          "commits": [
            {"message": "feat(core): update a", "files": ["src/a.rs", "nonexistent.txt"]},
            {"message": "docs: update readme", "files": ["README.md"]}
          ]
        }
        ```"#;
        let plan = extract_and_validate_plan(raw, &changed).unwrap();
        assert_eq!(plan.len(), 2);
        assert_eq!(plan[0].files, vec!["src/a.rs"]);
        // Missing src/b.rs gets safely attached so no file is dropped
        assert_eq!(plan[1].files, vec!["README.md", "src/b.rs"]);
    }

    #[test]
    fn expands_directory_prefixes_in_plan() {
        let changed = vec![
            "assets/audio/sfx/combat/a.ogg".to_string(),
            "assets/audio/sfx/combat/b.ogg".to_string(),
            "CREDITS.md".to_string(),
        ];
        let raw = r#"{
          "commits": [
            {"message": "feat(audio): update combat sfx", "files": ["assets/audio/sfx/combat/"]},
            {"message": "docs: update credits", "files": ["CREDITS.md"]}
          ]
        }"#;
        let plan = extract_and_validate_plan(raw, &changed).unwrap();
        assert_eq!(plan.len(), 2);
        assert_eq!(
            plan[0].files,
            vec![
                "assets/audio/sfx/combat/a.ogg",
                "assets/audio/sfx/combat/b.ogg"
            ]
        );
        assert_eq!(plan[1].files, vec!["CREDITS.md"]);
    }

    #[test]
    fn parses_tab_separated_agy_models_and_picks_hydrogen_low() {
        let raw = "Fetching available models...\n\
                   gemini-4-neon-low\tGemini 4 Neon (Low)\n\
                   gemini-4-carbon-low\tGemini 4 Carbon (Low)\n\
                   gemini-4-hydrogen-low\tGemini 4 Hydrogen (Low)\n\
                   claude-sonnet-5-5-low\tClaude Sonnet 5.5 (Low)\n";
        let ids = parse_agy_models_output(raw);
        assert_eq!(
            ids,
            vec![
                "gemini-4-neon-low",
                "gemini-4-carbon-low",
                "gemini-4-hydrogen-low",
                "claude-sonnet-5-5-low",
            ]
        );
        assert_eq!(pick_lightest_from_list(&ids), "gemini-4-hydrogen-low");
    }
}
