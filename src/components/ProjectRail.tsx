import { Monitor, Moon, Plus, Settings, Sun } from "lucide-react";
import type { ProjectEntry } from "../types";

interface ProjectRailProps {
  projects: ProjectEntry[];
  activeProjectId: string | null;
  theme: "system" | "light" | "dark";
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
}

export function ProjectRail({
  projects,
  activeProjectId,
  theme,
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
          const initials = proj.name
            .replace(/[^a-zA-Z0-9]/g, "")
            .slice(0, 2)
            .toUpperCase() || "GP";
          return (
            <div key={proj.id} className="rail-item-wrap">
              {isActive && <span className="rail-indicator" aria-hidden="true" />}
              <button
                type="button"
                className={`rail-tile ${isActive ? "active" : ""}`}
                style={{ backgroundColor: proj.color }}
                title={`${proj.name} (${proj.path})`}
                aria-label={`Projet ${proj.name}`}
                aria-pressed={isActive}
                onClick={() => onSelectProject(proj.id)}
              >
                {initials}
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
          title="Réglages IA & GitPilot"
          aria-label="Réglages"
          onClick={onOpenSettings}
        >
          <Settings size={17} />
        </button>
      </div>
    </aside>
  );
}
