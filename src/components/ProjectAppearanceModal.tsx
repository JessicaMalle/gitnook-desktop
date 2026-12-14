import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Palette, Pipette, Search, Sparkles, Trash2, Type, X } from "lucide-react";
import type { InitialsMode, ProjectEntry } from "../types";
import { computeProjectInitials } from "../utils/initials";
import {
  ICON_CATEGORIES,
  type IconCategoryId,
  PROJECT_COLORS,
  PROJECT_LUCIDE_ICONS,
  getContrastForeground,
  getLucideIconById,
  matchesIconSearch,
  normalizeIconSearchText,
  resolveCanonicalIconId,
} from "../utils/projectIcons";

const PAGE_SIZE = 180;

type VisualTab = "lucide" | "initials" | "image";

interface ProjectAppearanceModalProps {
  open: boolean;
  project: ProjectEntry | null;
  initialsMode: InitialsMode;
  iconUrl?: string;
  onClose: () => void;
  onSetColor: (projectId: string, color: string) => void;
  onSetLucideIcon: (projectId: string, iconName: string | null) => void;
  onPickImage: (projectId: string) => void;
  onClearImage: (projectId: string) => void;
}

export function ProjectAppearanceModal({
  open,
  project,
  initialsMode,
  iconUrl,
  onClose,
  onSetColor,
  onSetLucideIcon,
  onPickImage,
  onClearImage,
}: ProjectAppearanceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const colorTimerRef = useRef<number | null>(null);

  const [tab, setTab] = useState<VisualTab>("lucide");
  const [category, setCategory] = useState<IconCategoryId>("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [colorInput, setColorInput] = useState(project?.color ?? "#9333ea");

  useEffect(() => {
    if (open && project) {
      if (!wasOpenRef.current) {
        setSearch("");
        setCategory("all");
        setVisibleCount(PAGE_SIZE);
        setTab(iconUrl ? "image" : project.lucide_icon ? "lucide" : "lucide");
      }
      setColorInput(project.color);
    }
    wasOpenRef.current = open;
  }, [open, project, iconUrl]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, search]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && project && !dialog.open) {
      dialog.showModal();
    } else if ((!open || !project) && dialog.open) {
      dialog.close();
    }
  }, [open, project]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = e.target === dialog && isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (colorTimerRef.current !== null) {
        window.clearTimeout(colorTimerRef.current);
      }
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: PROJECT_LUCIDE_ICONS.length };
    for (const item of PROJECT_LUCIDE_ICONS) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const filteredIcons = useMemo(() => {
    const q = normalizeIconSearchText(search.trim());
    return PROJECT_LUCIDE_ICONS.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      return matchesIconSearch(item, q);
    });
  }, [category, search]);

  if (!project) {
    return <dialog ref={dialogRef} onClose={onClose} />;
  }

  const visibleIcons = filteredIcons.slice(0, visibleCount);
  const hasMore = visibleCount < filteredIcons.length;
  const canonicalActiveId = resolveCanonicalIconId(project.lucide_icon);
  const ActiveLucideIcon = getLucideIconById(project.lucide_icon);
  const initials = computeProjectInitials(project.name, initialsMode);
  const fgColor = getContrastForeground(colorInput);
  const isUsingInitials = !iconUrl && !project.lucide_icon;

  const scheduleColorSave = (hex: string) => {
    setColorInput(hex);
    if (colorTimerRef.current !== null) {
      window.clearTimeout(colorTimerRef.current);
    }
    colorTimerRef.current = window.setTimeout(() => {
      colorTimerRef.current = null;
      onSetColor(project.id, hex);
    }, 140);
  };

  const commitPresetColor = (hex: string) => {
    if (colorTimerRef.current !== null) {
      window.clearTimeout(colorTimerRef.current);
      colorTimerRef.current = null;
    }
    setColorInput(hex);
    onSetColor(project.id, hex);
  };

  return (
    <dialog
      ref={dialogRef}
      className="appearance-dialog"
      aria-labelledby="appearance-title"
      onClose={onClose}
    >
      <div className="dialog-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div
            className={`appearance-preview-tile ${iconUrl ? "has-icon" : ""}`}
            style={{
              backgroundColor: iconUrl ? "var(--bg-surface)" : colorInput,
              color: iconUrl ? undefined : fgColor,
            }}
          >
            {iconUrl ? (
              <img src={iconUrl} alt="" className="rail-tile-img" draggable={false} />
            ) : ActiveLucideIcon ? (
              <ActiveLucideIcon size={21} strokeWidth={2.1} />
            ) : (
              initials
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 id="appearance-title" style={{ marginBottom: 2 }}>
              <Palette size={16} style={{ color: "var(--accent)" }} />
              {project.name}
            </h1>
            <div
              className="provider-sub"
              style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
              title={project.path}
            >
              {project.path}
            </div>
          </div>
        </div>
        <button type="button" className="icon-btn-sm" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body scroller">
        {/* Couleur de tuile */}
        <div className="section-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="field-label">Couleur de la tuile</span>
            <code style={{ fontSize: 11, color: "var(--text-muted)" }}>{colorInput.toUpperCase()}</code>
          </div>
          <div className="color-swatch-grid">
            {PROJECT_COLORS.map((swatch) => {
              const selected = colorInput.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  className={`color-swatch ${selected ? "selected" : ""}`}
                  style={{ backgroundColor: swatch.hex }}
                  title={`${swatch.label} (${swatch.hex})`}
                  aria-label={`Couleur ${swatch.label}`}
                  onClick={() => commitPresetColor(swatch.hex)}
                >
                  {selected && (
                    <Check size={14} strokeWidth={3} color={getContrastForeground(swatch.hex)} />
                  )}
                </button>
              );
            })}
            <label
              className="color-custom-wrap"
              title="Choisir une couleur libre"
              aria-label="Couleur personnalisée"
            >
              <span
                className="color-custom-dot"
                style={{ backgroundColor: colorInput, color: fgColor }}
              >
                <Pipette size={13} />
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 550 }}>Libre</span>
              <input
                type="color"
                className="color-native-input"
                value={colorInput}
                onChange={(e) => scheduleColorSave(e.target.value)}
                onBlur={(e) => commitPresetColor(e.target.value)}
              />
            </label>
          </div>
        </div>

        {/* Visuel : Bibliothèque / Initiales / Image locale */}
        <div className="section-card">
          <div className="appearance-tabs" role="tablist" aria-label="Type de visuel">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "lucide"}
              className={`tab-btn ${tab === "lucide" ? "active" : ""}`}
              onClick={() => setTab("lucide")}
            >
              <Sparkles size={14} />
              Bibliothèque
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "initials"}
              className={`tab-btn ${tab === "initials" ? "active" : ""}`}
              onClick={() => setTab("initials")}
            >
              <Type size={14} />
              Initiales
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "image"}
              className={`tab-btn ${tab === "image" ? "active" : ""}`}
              onClick={() => setTab("image")}
            >
              <ImagePlus size={14} />
              Image locale
            </button>
          </div>

          {tab === "lucide" && (
            <>
              <div className="lucide-search-wrap">
                <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                <input
                  type="text"
                  className="lucide-search-input"
                  placeholder={`Rechercher parmi ${categoryCounts.all} icônes (ex. poker, pique, jeu, chat, code)…`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="icon-btn-sm"
                    style={{ width: 22, height: 22 }}
                    aria-label="Effacer la recherche"
                    onClick={() => setSearch("")}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <div className="icon-category-bar" role="tablist" aria-label="Filtrer par thème">
                {ICON_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`icon-category-pill ${active ? "active" : ""}`}
                      onClick={() => setCategory(cat.id)}
                    >
                      {cat.label}
                      {cat.id === "all" && ` (${categoryCounts.all})`}
                    </button>
                  );
                })}
              </div>

              <div className="icon-grid-meta">
                <span>
                  {filteredIcons.length} icône{filteredIcons.length > 1 ? "s" : ""}
                </span>
                {category !== "all" && search.trim() && filteredIcons.length === 0 && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setCategory("all")}
                  >
                    Chercher dans toutes les catégories
                  </button>
                )}
              </div>

              {filteredIcons.length === 0 ? (
                <div className="provider-sub" style={{ padding: "14px 4px", textAlign: "center" }}>
                  Aucune icône trouvée pour « {search} ».
                </div>
              ) : (
                <div
                  className="lucide-grid scroller"
                  onScroll={(e) => {
                    if (!hasMore) return;
                    const el = e.currentTarget;
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
                      setVisibleCount((c) => Math.min(filteredIcons.length, c + PAGE_SIZE));
                    }
                  }}
                >
                  {visibleIcons.map(({ id, label, Icon }) => {
                    const selected = !iconUrl && canonicalActiveId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`lucide-cell ${selected ? "selected" : ""}`}
                        title={`${label} (${id})`}
                        aria-label={label}
                        onClick={() => onSetLucideIcon(project.id, id)}
                      >
                        <Icon size={18} strokeWidth={2} />
                      </button>
                    );
                  })}
                  {hasMore && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ gridColumn: "1 / -1", marginTop: 4 }}
                      onClick={() =>
                        setVisibleCount((c) => Math.min(filteredIcons.length, c + PAGE_SIZE))
                      }
                    >
                      Afficher plus ({filteredIcons.length - visibleCount} restantes)
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "initials" && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  className="project-icon-preview"
                  style={{ backgroundColor: colorInput, color: fgColor }}
                >
                  {initials}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 12.5 }}>Initiales : {initials}</div>
                  <div className="provider-sub">
                    Le mode d'initiales global est configurable dans Réglages.
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={isUsingInitials}
                onClick={() => onSetLucideIcon(project.id, null)}
              >
                {isUsingInitials ? "Actif" : "Utiliser les initiales"}
              </button>
            </div>
          )}

          {tab === "image" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="provider-sub">
                PNG, JPG, WebP, GIF ou SVG (max 5 Mo), copiée localement dans{" "}
                <code>~/.config/gitnook-desktop/icons/</code> sans synchronisation de compte.
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onPickImage(project.id)}
                >
                  <ImagePlus size={14} />
                  Choisir une image…
                </button>
                {iconUrl && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => onClearImage(project.id)}
                  >
                    <Trash2 size={14} />
                    Retirer l'image
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn-primary" onClick={onClose}>
          <Check size={14} />
          Terminé
        </button>
      </div>
    </dialog>
  );
}
