import { AlertCircle, Check, Loader2, Monitor, Moon, Plus, Settings, Sun } from "lucide-react";
import type { ProjectEntry, ProjectOpState } from "../types";

interface ProjectRailProps {
  projects: ProjectEntry[];
  activeProjectId: string | null;
  opsByProject: Record<string, ProjectOpState>;
  theme: "system" | "light" | "dark";
  version: string;
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
}

export function ProjectRail({
  projects,
  activeProjectId,
  opsByProject,
  theme,
  version,
  onSelectProject,
  onAddProject,
  onCycleTheme,
  onOpenSettings,
}: ProjectRailProps) {
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <aside className="project-rail" aria-label="Projets">
      <div className="rail-list scroller">
        {projects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          const op = opsByProject[proj.id];
          const isAiBusy = Boolean(op?.committing);
          const isNetBusy = Boolean(op && (op.pushing || op.pulling || op.fetching));
          const initials =
            proj.name
              .replace(/[^a-zA-Z0-9]/g, "")
              .slice(0, 2)
              .toUpperCase() || "GN";

          let statusText = proj.path;
          if (isAiBusy) statusText = "Commit IA en cours…";
          else if (op?.pushing) statusText = "Push en cours…";
          else if (op?.pulling) statusText = "Pull en cours…";
          else if (op?.fetching) statusText = "Fetch en cours…";
          else if (op?.badge === "done") statusText = "Opération terminée ✓";
          else if (op?.badge === "error") statusText = "Dernière opération en erreur";

          const busyClass = isAiBusy ? "busy-ai" : isNetBusy ? "busy-push" : "";

          return (
            <div key={proj.id} className="rail-item-wrap">
              {isActive && <span className="rail-indicator" aria-hidden="true" />}
              <button
                type="button"
                className={`rail-tile ${isActive ? "active" : ""} ${busyClass}`}
                style={{ backgroundColor: proj.color }}
                title={`${proj.name} — ${statusText}`}
                aria-label={`Projet ${proj.name}`}
                aria-pressed={isActive}
                onClick={() => onSelectProject(proj.id)}
              >
                {initials}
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
        <button
          type="button"
          className="rail-icon-btn"
          title="Ajouter un dépôt Git"
          aria-label="Ajouter un dépôt Git"
          onClick={onAddProject}
        >
          <Plus size={18} />
        </button>
      </div>

      <div className="rail-footer">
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
    </aside>
  );
}
