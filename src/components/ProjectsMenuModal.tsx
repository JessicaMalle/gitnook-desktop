import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  FolderGit2,
  LayoutGrid,
  List,
  Loader2,
  Palette,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { InitialsMode, ProjectEntry, ProjectOpState } from "../types";
import { computeProjectInitials } from "../utils/initials";
import { getContrastForeground, getLucideIconById } from "../utils/projectIcons";

type ViewMode = "list" | "grid";

interface ProjectsMenuModalProps {
  open: boolean;
  projects: ProjectEntry[];
  activeProjectId: string | null;
  opsByProject: Record<string, ProjectOpState>;
  initialsMode: InitialsMode;
  projectIcons: Record<string, string>;
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  onCustomizeProject: (id: string) => void;
  onRemoveProject: (id: string) => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatCompactPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, "~").replace(/^\/home\/[^/]+/, "~");
}

function getOpLabel(op?: ProjectOpState): { text: string; tone: "ai" | "net" | "done" | "error" } | null {
  if (!op) return null;
  if (op.committing) return { text: "Commit IA…", tone: "ai" };
  if (op.pushing) return { text: "Push…", tone: "net" };
  if (op.pulling) return { text: "Pull…", tone: "net" };
  if (op.fetching) return { text: "Fetch…", tone: "net" };
  if (op.badge === "done") return { text: "Terminé", tone: "done" };
  if (op.badge === "error") return { text: "Erreur", tone: "error" };
  return null;
}

export function ProjectsMenuModal({
  open,
  projects,
  activeProjectId,
  opsByProject,
  initialsMode,
  projectIcons,
  onClose,
  onSelectProject,
  onAddProject,
  onCustomizeProject,
  onRemoveProject,
}: ProjectsMenuModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const filteredProjects = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return projects;
    return projects.filter((proj) => {
      const hay = normalizeSearch(`${proj.name} ${proj.path}`);
      return hay.includes(q);
    });
  }, [projects, query]);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setQuery("");
      const activeIdx = projects.findIndex((p) => p.id === activeProjectId);
      setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
    wasOpenRef.current = open;
  }, [open, projects, activeProjectId]);

  useEffect(() => {
    setHighlightedIndex((prev) => {
      if (filteredProjects.length === 0) return 0;
      if (prev >= filteredProjects.length) return filteredProjects.length - 1;
      return prev;
    });
  }, [filteredProjects.length]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback when <dialog closedby="any"> is not natively supported (e.g. WebKit/Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = e.target === dialog && isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) {
        dialog.close();
      }
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-repo-idx="${highlightedIndex}"]`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, open]);

  const handleChoose = (id: string) => {
    onSelectProject(id);
    onClose();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredProjects.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filteredProjects.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + filteredProjects.length) % filteredProjects.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredProjects[highlightedIndex];
      if (target) handleChoose(target.id);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="projects-menu-dialog"
      aria-labelledby="projects-menu-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="projects-menu-title">
          <FolderGit2 size={17} style={{ color: "var(--accent)" }} />
          <span>Tous les dépôts</span>
          <span className="version-badge">{projects.length}</span>
        </h1>
        <div className="projects-menu-header-actions">
          <div className="view-mode-toggle" role="group" aria-label="Mode d'affichage">
            <button
              type="button"
              className={`view-mode-btn ${viewMode === "list" ? "active" : ""}`}
              title="Vue liste"
              aria-label="Vue liste"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              <List size={14} />
            </button>
            <button
              type="button"
              className={`view-mode-btn ${viewMode === "grid" ? "active" : ""}`}
              title="Vue grille"
              aria-label="Vue grille"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid size={14} />
            </button>
          </div>
          <button
            type="button"
            className="icon-btn-sm"
            aria-label="Fermer"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="projects-menu-searchbar">
        <div className="lucide-search-wrap projects-menu-search-wrap">
          <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          <input
            ref={searchInputRef}
            type="search"
            className="lucide-search-input"
            placeholder="Rechercher un dépôt par nom ou chemin…"
            aria-label="Rechercher un dépôt"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleSearchKeyDown}
            autoFocus
          />
          {query && (
            <button
              type="button"
              className="icon-btn-sm"
              aria-label="Effacer la recherche"
              onClick={() => {
                setQuery("");
                setHighlightedIndex(0);
                searchInputRef.current?.focus();
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div
        ref={listRef}
        className={`projects-menu-body scroller ${viewMode === "grid" ? "is-grid" : "is-list"}`}
      >
        {projects.length === 0 ? (
          <div className="projects-menu-empty">
            <FolderGit2 size={28} style={{ color: "var(--text-muted)", opacity: 0.7 }} />
            <div className="projects-menu-empty-title">Aucun dépôt configuré</div>
            <div className="projects-menu-empty-sub">
              Ajoute un dépôt Git local pour commencer à suivre ses changements.
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onClose();
                onAddProject();
              }}
            >
              <Plus size={15} />
              <span>Ajouter un dépôt Git</span>
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="projects-menu-empty">
            <Search size={24} style={{ color: "var(--text-muted)", opacity: 0.7 }} />
            <div className="projects-menu-empty-title">Aucun dépôt trouvé</div>
            <div className="projects-menu-empty-sub">
              Aucun dépôt ne correspond à « {query.trim()} ».
            </div>
          </div>
        ) : (
          filteredProjects.map((proj, idx) => {
            const isActive = proj.id === activeProjectId;
            const isHighlighted = idx === highlightedIndex;
            const op = opsByProject[proj.id];
            const opInfo = getOpLabel(op);
            const initials = computeProjectInitials(proj.name, initialsMode);
            const iconUrl = projectIcons[proj.id];
            const LucideIcon = iconUrl ? null : getLucideIconById(proj.lucide_icon);
            const compactPath = formatCompactPath(proj.path);

            return (
              <div
                key={proj.id}
                data-repo-idx={idx}
                className={`repo-menu-item ${isActive ? "active" : ""} ${isHighlighted ? "highlighted" : ""}`}
                onMouseEnter={() => setHighlightedIndex(idx)}
              >
                <button
                  type="button"
                  className="repo-menu-select"
                  onClick={() => handleChoose(proj.id)}
                  title={`${proj.name} — ${proj.path}`}
                >
                  <span
                    className={`repo-menu-avatar ${iconUrl ? "has-icon" : ""}`}
                    style={{
                      backgroundColor: iconUrl ? "var(--bg-surface)" : proj.color,
                      color: iconUrl ? undefined : getContrastForeground(proj.color),
                    }}
                  >
                    {iconUrl ? (
                      <img src={iconUrl} alt="" className="rail-tile-img" draggable={false} />
                    ) : LucideIcon ? (
                      <LucideIcon size={17} strokeWidth={2.1} />
                    ) : (
                      initials
                    )}
                  </span>

                  <span className="repo-menu-info">
                    <span className="repo-menu-title-row">
                      <span className="repo-menu-name">{proj.name}</span>
                      {isActive && (
                        <span className="repo-menu-active-pill">
                          <Check size={11} strokeWidth={2.8} />
                          Actif
                        </span>
                      )}
                      {opInfo && (
                        <span className={`repo-menu-op-pill tone-${opInfo.tone}`}>
                          {(opInfo.tone === "ai" || opInfo.tone === "net") && (
                            <Loader2 size={10} className="spin" />
                          )}
                          {opInfo.tone === "done" && <Check size={10} strokeWidth={2.8} />}
                          {opInfo.tone === "error" && <AlertCircle size={10} />}
                          {opInfo.text}
                        </span>
                      )}
                    </span>
                    <span className="repo-menu-path" title={proj.path}>
                      {compactPath}
                    </span>
                  </span>
                </button>

                <div className="repo-menu-actions">
                  <button
                    type="button"
                    className="icon-btn-sm"
                    title="Personnaliser icône et couleur"
                    aria-label={`Personnaliser ${proj.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose();
                      onCustomizeProject(proj.id);
                    }}
                  >
                    <Palette size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm repo-menu-danger-btn"
                    title="Retirer ce dépôt de la liste"
                    aria-label={`Retirer ${proj.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveProject(proj.id);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="dialog-footer projects-menu-footer">
        <div className="projects-menu-hints">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> naviguer
          </span>
          <span>
            <kbd>↵</kbd> ouvrir
          </span>
          <span>
            <kbd>Échap</kbd> fermer
          </span>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            onClose();
            onAddProject();
          }}
        >
          <Plus size={14} />
          <span>Ajouter un dépôt</span>
        </button>
      </div>
    </dialog>
  );
}
