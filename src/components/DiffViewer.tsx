import { EyeOff, FileCode2, FileText, FolderGit2, GitCommitHorizontal, Loader2, Sparkles } from "lucide-react";
import type { ChangedFile, CommitInfo } from "../types";

interface DiffViewerProps {
  title: string;
  subtitle?: string;
  diffText: string;
  loading: boolean;
  selectedFile: ChangedFile | null;
  selectedCommit: CommitInfo | null;
  nonGitRepo?: { name: string; path: string } | null;
  initializing?: boolean;
  onInitGit?: () => void;
  onOpenGenerator?: (kind: "readme" | "gitignore") => void;
}

interface ParsedLine {
  kind: "add" | "del" | "hunk" | "ctx" | "meta";
  oldNum: string;
  newNum: string;
  sign: string;
  text: string;
}

function parseUnifiedDiff(raw: string): ParsedLine[] {
  const rows: ParsedLine[] = [];
  let oldLine = 0;
  let newLine = 0;

  for (const line of raw.split("\n")) {
    if (
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file mode") ||
      line.startsWith("deleted file mode")
    ) {
      rows.push({ kind: "meta", oldNum: "", newNum: "", sign: "", text: line });
      continue;
    }

    if (line.startsWith("@@")) {
      const m = /@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (m) {
        oldLine = Number(m[1]);
        newLine = Number(m[2]);
      }
      rows.push({ kind: "hunk", oldNum: "···", newNum: "···", sign: "@@", text: line });
      continue;
    }

    if (line.startsWith("+")) {
      rows.push({
        kind: "add",
        oldNum: "",
        newNum: String(newLine++),
        sign: "+",
        text: line.slice(1),
      });
      continue;
    }

    if (line.startsWith("-")) {
      rows.push({
        kind: "del",
        oldNum: String(oldLine++),
        newNum: "",
        sign: "-",
        text: line.slice(1),
      });
      continue;
    }

    if (line.startsWith(" ")) {
      rows.push({
        kind: "ctx",
        oldNum: String(oldLine++),
        newNum: String(newLine++),
        sign: " ",
        text: line.slice(1),
      });
      continue;
    }

    rows.push({ kind: "meta", oldNum: "", newNum: "", sign: "", text: line });
  }

  return rows;
}

export function DiffViewer({
  title,
  subtitle,
  diffText,
  loading,
  selectedFile,
  selectedCommit,
  nonGitRepo,
  initializing,
  onInitGit,
  onOpenGenerator,
}: DiffViewerProps) {
  const hasSelection = Boolean(selectedFile || selectedCommit);
  const rows = hasSelection && diffText ? parseUnifiedDiff(diffText) : [];

  return (
    <main className="workspace">
      <div className="diff-card">
        {nonGitRepo ? (
          <div className="empty-state">
            <div className="empty-icon">
              <FolderGit2 size={24} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 650, color: "var(--text-primary)" }}>
              Ce dossier n'est pas encore un dépôt Git
            </div>
            <div style={{ maxWidth: 440 }}>
              <code>{nonGitRepo.path}</code> ne contient pas encore de dépôt Git. Tu peux
              l'initialiser en 1 clic et générer son <code>.gitignore</code> ou son{" "}
              <code>README.md</code> avant ton premier commit.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 6 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={initializing}
                onClick={onInitGit}
              >
                {initializing ? <Loader2 size={15} className="spin" /> : <FolderGit2 size={15} />}
                {initializing ? "Initialisation…" : "Initialiser le dépôt Git (main)"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onOpenGenerator?.("gitignore")}
              >
                <EyeOff size={14} />
                Générer .gitignore
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onOpenGenerator?.("readme")}
              >
                <FileText size={14} />
                Générer README.md
              </button>
            </div>
          </div>
        ) : !hasSelection ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Sparkles size={22} />
            </div>
            <div style={{ fontSize: 15, fontWeight: 650, color: "var(--text-primary)" }}>
              GitNook Desktop prêt
            </div>
            <div style={{ maxWidth: 420 }}>
              Sélectionne un fichier modifié ou un commit dans l'historique pour inspecter son diff,
              ou clique sur <strong>Commit IA</strong> pour laisser le modèle léger découper et
              commiter tes changements.
            </div>
          </div>
        ) : (
          <>
            <header className="diff-header">
              <div className="diff-title">
                {selectedCommit ? <GitCommitHorizontal size={16} /> : <FileCode2 size={16} />}
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {title}
                </span>
              </div>
              {subtitle && (
                <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0 }}>
                  {subtitle}
                </span>
              )}
            </header>

            <div className="diff-body scroller">
              {loading ? (
                <div className="empty-state">Chargement du diff…</div>
              ) : rows.length === 0 ? (
                <div className="empty-state">Aucun contenu diff à afficher.</div>
              ) : (
                <table className="diff-table">
                  <tbody>
                    {rows.map((row, idx) => {
                      const cls =
                        row.kind === "add"
                          ? "diff-line-add"
                          : row.kind === "del"
                            ? "diff-line-del"
                            : row.kind === "hunk"
                              ? "diff-line-hunk"
                              : "";
                      return (
                        <tr key={idx} className={cls}>
                          <td className="diff-num">{row.oldNum}</td>
                          <td className="diff-num">{row.newNum}</td>
                          <td className="diff-sign">{row.sign}</td>
                          <td className="diff-code">{row.text}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
