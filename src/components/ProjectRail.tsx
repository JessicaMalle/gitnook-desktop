import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Settings,
  Sun,
} from "lucide-react";
import type { InitialsMode, ProjectEntry, ProjectOpState } from "../types";
import { computeProjectInitials } from "../utils/initials";
import { getContrastForeground, getLucideIconById } from "../utils/projectIcons";

interface ProjectRailProps {
  projects: ProjectEntry[];
  activeProjectId: string | null;
  opsByProject: Record<string, ProjectOpState>;
  initialsMode: InitialsMode;
  projectIcons: Record<string, string>;
  theme: "system" | "light" | "dark";
  version: string;
  onSelectProject: (id: string) => void;
  onOpenProjectsMenu: () => void;
  onAddProject: () => void;
  onCustomizeProject: (id: string) => void;
  onPickProjectIcon: (id: string) => void;
  onResetProjectVisual: (id: string) => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
}

interface ContextMenuState {
  projectId: string;
  projectName: string;
  hasCustomVisual: boolean;
  x: number;
  y: number;
}

export function ProjectRail({
  projects,
  activeProjectId,
  opsByProject,
  initialsMode,
  projectIcons,
  theme,
  version,
  onSelectProject,
  onOpenProjectsMenu,
  onAddProject,
  onCustomizeProject,
  onPickProjectIcon,
  onResetProjectVisual,
  onCycleTheme,
  onOpenSettings,
}: ProjectRailProps) {
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const railListRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = railListRef.current;
    if (!el) return;
    setCanScrollUp(el.scrollTop > 2);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = railListRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [projects.length, updateScrollState]);

  useEffect(() => {
    if (!activeProjectId || !railListRef.current) return;
    const activeTile = railListRef.current.querySelector<HTMLElement>(
      `[data-project-id="${CSS.escape(activeProjectId)}"]`,
    );
    activeTile?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    window.requestAnimationFrame(updateScrollState);
  }, [activeProjectId, updateScrollState]);

  const scrollRailBy = (delta: number) => {
    railListRef.current?.scrollBy({ top: delta, behavior: "smooth" });
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  return (
    <aside className="project-rail" aria-label="Projets">
      <div className="rail-header">
        <button
          type="button"
          className="rail-icon-btn rail-menu-btn"
          title="Tous les dépôts (⌘K)"
          aria-label="Ouvrir le menu de tous les dépôts"
          onClick={onOpenProjectsMenu}
        >
          <LayoutGrid size={17} />
          {projects.length > 0 && (
            <span className="rail-count-badge" aria-hidden="true">
              {projects.length > 99 ? "99+" : projects.length}
            </span>
          )}
        </button>
        <div className="rail-divider" aria-hidden="true" />
      </div>

      <div className="rail-scroll-area">
        {canScrollUp && (
          <button
            type="button"
            className="rail-scroll-btn rail-scroll-btn-up"
            title="Défiler vers le haut"
            aria-label="Défiler les dépôts vers le haut"
            onClick={() => scrollRailBy(-140)}
          >
            <ChevronUp size={14} />
          </button>
        )}

        <div
          ref={railListRef}
          className="rail-list"
          onScroll={updateScrollState}
        >
          {projects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          const op = opsByProject[proj.id];
          const isAiBusy = Boolean(op?.committing);
          const isNetBusy = Boolean(op && (op.pushing || op.pulling || op.fetching));
          const initials = computeProjectInitials(proj.name, initialsMode);
          const iconUrl = projectIcons[proj.id];
          const LucideIcon = iconUrl ? null : getLucideIconById(proj.lucide_icon);
          const hasCustomVisual = Boolean(iconUrl || LucideIcon);

          let statusText = proj.path;
          if (isAiBusy) statusText = "Commit IA en cours…";
          else if (op?.pushing) statusText = "Push en cours…";
          else if (op?.pulling) statusText = "Pull en cours…";
          else if (op?.fetching) statusText = "Fetch en cours…";
          else if (op?.badge === "done") statusText = "Opération terminée ✓";
          else if (op?.badge === "error") statusText = "Dernière opération en erreur";

          const busyClass = isAiBusy ? "busy-ai" : isNetBusy ? "busy-push" : "";

          return (
            <div key={proj.id} className="rail-item-wrap" data-project-id={proj.id}>
              {isActive && <span className="rail-indicator" aria-hidden="true" />}
              <button
                type="button"
                className={`rail-tile ${isActive ? "active" : ""} ${iconUrl ? "has-icon" : ""} ${busyClass}`}
                style={{
                  backgroundColor: iconUrl ? "var(--bg-surface)" : proj.color,
                  color: iconUrl ? undefined : getContrastForeground(proj.color),
                }}
                title={`${proj.name} — ${statusText} (clic droit : personnaliser)`}
                aria-label={`Projet ${proj.name}`}
                aria-pressed={isActive}
                onClick={() => onSelectProject(proj.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenu({
                    projectId: proj.id,
                    projectName: proj.name,
                    hasCustomVisual,
                    x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)),
                    y: Math.max(8, Math.min(e.clientY, window.innerHeight - 160)),
                  });
                }}
              >
                {iconUrl ? (
                  <img src={iconUrl} alt="" className="rail-tile-img" draggable={false} />
                ) : LucideIcon ? (
                  <LucideIcon size={18} strokeWidth={2.1} />
                ) : (
                  initials
                )}
                {isAiBusy ? (
                  <span className="rail-badge busy-ai" aria-label="Commit IA en cours">
                    <Loader2 size={10} className="spin" />
                  </span>
                ) : isNetBusy ? (
                  <span className="rail-badge busy-push" aria-label="Synchronisation en cours">
                    <Loader2 size={10} className="spin" />
                  </span>
                ) : op?.badge === "done" ? (
                  <span className="rail-badge done" aria-label="Terminé">
                    <Check size={10} strokeWidth={3} />
                  </span>
                ) : op?.badge === "error" ? (
                  <span className="rail-badge error" aria-label="Erreur">
                    <AlertCircle size={10} strokeWidth={2.8} />
                  </span>
                ) : null}
              </button>
            </div>
          );
          })}
        </div>

        {canScrollDown && (
          <button
            type="button"
            className="rail-scroll-btn rail-scroll-btn-down"
            title="Défiler vers le bas"
            aria-label="Défiler les dépôts vers le bas"
            onClick={() => scrollRailBy(140)}
          >
            <ChevronDown size={14} />
          </button>
        )}
      </div>

      <div className="rail-footer">
        <div className="rail-divider" aria-hidden="true" />
        <button
          type="button"
          className="rail-icon-btn"
          title="Ajouter un dépôt Git"
          aria-label="Ajouter un dépôt Git"
          onClick={onAddProject}
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          className="rail-icon-btn"
          title={`Thème : ${theme}`}
          aria-label="Changer de thème"
          onClick={onCycleTheme}
        >
          <ThemeIcon size={17} />
        </button>
        <button
          type="button"
          className="rail-icon-btn"
          title="Réglages GitNook Desktop"
          aria-label="Réglages"
          onClick={onOpenSettings}
        >
          <Settings size={17} />
        </button>
        <span className="rail-version" title={`GitNook Desktop v${version}`}>
          v{version}
        </span>
      </div>

      {menu && (
        <div
          className="rail-context-menu"
          role="menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rail-context-header">{menu.projectName}</div>
          <button
            type="button"
            className="rail-context-item"
            role="menuitem"
            onClick={() => {
              const id = menu.projectId;
              setMenu(null);
              onCustomizeProject(id);
            }}
          >
            <Palette size={14} />
            <span>Personnaliser icône & couleur…</span>
          </button>
          <button
            type="button"
            className="rail-context-item"
            role="menuitem"
            onClick={() => {
              const id = menu.projectId;
              setMenu(null);
              onPickProjectIcon(id);
            }}
          >
            <ImagePlus size={14} />
            <span>Choisir une image…</span>
          </button>
          {menu.hasCustomVisual && (
            <button
              type="button"
              className="rail-context-item danger"
              role="menuitem"
              onClick={() => {
                const id = menu.projectId;
                setMenu(null);
                onResetProjectVisual(id);
              }}
            >
              <RotateCcw size={14} />
              <span>Revenir aux initiales</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
