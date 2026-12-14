import { icons as ALL_LUCIDE_ICONS, type LucideIcon } from "lucide-react";

export const PROJECT_COLORS: Array<{ hex: string; label: string }> = [
  { hex: "#9333ea", label: "Violet" },
  { hex: "#db2777", label: "Rose" },
  { hex: "#6366f1", label: "Indigo" },
  { hex: "#a855f7", label: "Lavande" },
  { hex: "#ec4899", label: "Fuchsia" },
  { hex: "#f43f5e", label: "Corail" },
  { hex: "#f59e0b", label: "Ambre" },
  { hex: "#10b981", label: "Émeraude" },
  { hex: "#14b8a6", label: "Turquoise" },
  { hex: "#0ea5e9", label: "Ciel" },
  { hex: "#3b82f6", label: "Bleu" },
  { hex: "#64748b", label: "Ardoise" },
];

export type IconCategoryId =
  | "all"
  | "dev"
  | "gaming"
  | "creative"
  | "nature"
  | "knowledge"
  | "security"
  | "lifestyle"
  | "tools"
  | "symbols";

export const ICON_CATEGORIES: Array<{ id: IconCategoryId; label: string }> = [
  { id: "all", label: "Toutes" },
  { id: "dev", label: "Code & Tech" },
  { id: "gaming", label: "Jeux & Magie" },
  { id: "creative", label: "Création & Média" },
  { id: "nature", label: "Nature & Animaux" },
  { id: "knowledge", label: "Notes & Savoir" },
  { id: "security", label: "Sécurité & Réseau" },
  { id: "lifestyle", label: "Cosy & Vie" },
  { id: "tools", label: "Outils & Business" },
  { id: "symbols", label: "Symboles" },
];

export interface ProjectLucideIconEntry {
  id: string;
  label: string;
  keywords: string;
  category: Exclude<IconCategoryId, "all">;
  Icon: LucideIcon;
  curated: boolean;
}

const LEGACY_ICON_ALIASES: Record<string, string> = {
  "code-2": "code-xml",
  "test-tube-2": "test-tube-diagonal",
  palmtree: "tree-palm",
  home: "house",
  "pie-chart": "chart-pie",
};

function toKebabCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-zA-Z])(\d)/g, "$1-$2")
    .replace(/(\d)([a-zA-Z])/g, "$1-$2")
    .toLowerCase();
}

export function normalizeIconSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

interface CuratedMeta {
  label: string;
  keywords: string;
  category: Exclude<IconCategoryId, "all">;
}

// Curated priority icons with rich French labels & search tags (canonical Lucide kebab IDs)
const CURATED_LIST: Array<[string, CuratedMeta]> = [
  // Code & Tech
  ["folder-git-2", { label: "Dépôt Git", keywords: "git repo dossier folder code", category: "dev" }],
  ["git-branch", { label: "Branche Git", keywords: "git branch arbre workflow", category: "dev" }],
  ["git-commit-horizontal", { label: "Commit Git", keywords: "git commit snapshot", category: "dev" }],
  ["git-merge", { label: "Merge Git", keywords: "git merge fusion branche", category: "dev" }],
  ["git-pull-request", { label: "Pull Request", keywords: "git pr review merge", category: "dev" }],
  ["code", { label: "Balises code", keywords: "code html xml dev", category: "dev" }],
  ["code-xml", { label: "Code", keywords: "code dev programmation script", category: "dev" }],
  ["file-code-2", { label: "Fichier code", keywords: "source ts rust module file", category: "dev" }],
  ["braces", { label: "Accolades JSON", keywords: "json object braces code api", category: "dev" }],
  ["brackets", { label: "Crochets tableau", keywords: "array brackets code list", category: "dev" }],
  ["terminal", { label: "Terminal", keywords: "cli shell console bash zsh", category: "dev" }],
  ["square-terminal", { label: "Console", keywords: "terminal cli app shell", category: "dev" }],
  ["cpu", { label: "Processeur", keywords: "cpu rust hardware core systeme", category: "dev" }],
  ["microchip", { label: "Puce électronique", keywords: "chip jeton embedded wasm hardware", category: "dev" }],
  ["circuit-board", { label: "Circuit imprimé", keywords: "pcb electronic system kernel", category: "dev" }],
  ["binary", { label: "Binaire", keywords: "binary bit byte low level rust", category: "dev" }],
  ["database", { label: "Base de données", keywords: "db sql sqlite postgres donnees", category: "dev" }],
  ["server", { label: "Serveur", keywords: "vps backend infra hebergement", category: "dev" }],
  ["hard-drive", { label: "Disque / Stockage", keywords: "storage disk nas backup", category: "dev" }],
  ["cloud", { label: "Cloud", keywords: "nuage web sync deploy", category: "dev" }],
  ["cloud-cog", { label: "Cloud Ops", keywords: "devops cloud config k8s", category: "dev" }],
  ["container", { label: "Conteneur Docker", keywords: "docker container compose image", category: "dev" }],
  ["blocks", { label: "Blocs modulaires", keywords: "plugins modules architecture blocks", category: "dev" }],
  ["layers", { label: "Couches", keywords: "architecture stack modules layers", category: "dev" }],
  ["component", { label: "Composant UI", keywords: "react component ui design system", category: "dev" }],
  ["workflow", { label: "Workflow / Pipeline", keywords: "ci cd pipeline automation flow", category: "dev" }],
  ["webhook", { label: "Webhook / API", keywords: "api rest webhook event integration", category: "dev" }],
  ["plug", { label: "Plugin / Connecteur", keywords: "plugin extension addon connect", category: "dev" }],
  ["bug", { label: "Debug", keywords: "bug test insecte qa fix", category: "dev" }],
  ["test-tube-diagonal", { label: "Tests", keywords: "test unit qa vitest cargo", category: "dev" }],
  ["monitor", { label: "Desktop", keywords: "ecran macos desktop tauri", category: "dev" }],
  ["laptop", { label: "Portable / App", keywords: "macbook laptop client local", category: "dev" }],
  ["smartphone", { label: "Mobile", keywords: "ios android telephone app", category: "dev" }],
  ["tablet", { label: "Tablette", keywords: "ipad tablet responsive", category: "dev" }],

  // Jeux, Cartes & Magie
  ["gamepad-2", { label: "Jeu vidéo", keywords: "game godot voxel arkyl manette", category: "gaming" }],
  ["joystick", { label: "Arcade / Joystick", keywords: "arcade retro jeu game", category: "gaming" }],
  ["spade", { label: "Pique (carte)", keywords: "carte poker casino pique jeu cartes", category: "gaming" }],
  ["club", { label: "Trèfle (carte)", keywords: "carte poker casino trefle jeu cartes", category: "gaming" }],
  ["diamond", { label: "Carreau (carte)", keywords: "carte poker casino carreau losange cristal", category: "gaming" }],
  ["heart", { label: "Cœur (carte)", keywords: "carte poker casino coeur amour favori kawaii", category: "gaming" }],
  ["wallet-cards", { label: "Jeu de cartes / Cartes", keywords: "cartes poker deck wallet cards", category: "gaming" }],
  ["dices", { label: "Dés / JDR", keywords: "rpg dice hasard poker casino jeu plateau", category: "gaming" }],
  ["dice-1", { label: "Dé (1)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["dice-2", { label: "Dé (2)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["dice-3", { label: "Dé (3)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["dice-4", { label: "Dé (4)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["dice-5", { label: "Dé (5)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["dice-6", { label: "Dé (6)", keywords: "de dice hasard jeu casino", category: "gaming" }],
  ["coins", { label: "Jetons / Pièces", keywords: "jeton poker casino piece monnaie argent", category: "gaming" }],
  ["swords", { label: "RPG / Épées", keywords: "combat rpg aventure jeu", category: "gaming" }],
  ["sword", { label: "Épée", keywords: "hero quest lame arme rpg", category: "gaming" }],
  ["shield-half", { label: "Blason", keywords: "guilde defense blason rpg", category: "gaming" }],
  ["castle", { label: "Château / Donjon", keywords: "medieval fantasy world dungeon", category: "gaming" }],
  ["crown", { label: "Couronne", keywords: "principal roi reine flagship royal", category: "gaming" }],
  ["gem", { label: "Gemme", keywords: "cristal mana tresor aether poker", category: "gaming" }],
  ["sparkles", { label: "Étoiles / Magie", keywords: "magie ia ai sparkle violet", category: "gaming" }],
  ["wand-sparkles", { label: "Baguette magique", keywords: "magie sorcellerie fantaisie nook", category: "gaming" }],
  ["flame", { label: "Flamme", keywords: "feu energie rapide hot mana", category: "gaming" }],
  ["ghost", { label: "Fantôme", keywords: "mascotte mignon spooky jeu", category: "gaming" }],
  ["skull", { label: "Crâne / Boss", keywords: "dungeon boss spooky pirate", category: "gaming" }],
  ["bot", { label: "Robot / Agent", keywords: "ai bot automation assistant", category: "gaming" }],
  ["rocket", { label: "Fusée", keywords: "lancement deploy startup espace", category: "gaming" }],
  ["orbit", { label: "Orbite / Cosmos", keywords: "space planet cosmos sci-fi", category: "gaming" }],
  ["telescope", { label: "Télescope", keywords: "astronomie observation etoiles", category: "gaming" }],
  ["trophy", { label: "Trophée", keywords: "victoire succes challenge game", category: "gaming" }],
  ["medal", { label: "Médaille", keywords: "recompense classement achievement", category: "gaming" }],
  ["target", { label: "Cible / Jeton", keywords: "objectif focus fps jeton", category: "gaming" }],
  ["crosshair", { label: "Viseur", keywords: "fps aim shader precision", category: "gaming" }],
  ["bomb", { label: "Bombe", keywords: "explosion jeu action arcade", category: "gaming" }],
  ["scroll", { label: "Sortilège", keywords: "parchemin quete spell grimoire", category: "gaming" }],
  ["scroll-text", { label: "Parchemin", keywords: "changelog script texte lore", category: "gaming" }],
  ["flask-conical", { label: "Potion / Labo", keywords: "alchimie potion prototype test", category: "gaming" }],
  ["flask-round", { label: "Fiole de mana", keywords: "potion elixir magie mana", category: "gaming" }],
  ["puzzle", { label: "Puzzle / Logique", keywords: "enigme jeu plugin puzzle", category: "gaming" }],

  // Création & Média
  ["palette", { label: "Palette", keywords: "design couleur da theme ui", category: "creative" }],
  ["paintbrush", { label: "Brosse peinture", keywords: "art peinture texture graphisme", category: "creative" }],
  ["brush", { label: "Pinceau", keywords: "art dessin illustration shader", category: "creative" }],
  ["pen-tool", { label: "Plume vectorielle", keywords: "svg vecteur figma design", category: "creative" }],
  ["pencil", { label: "Crayon", keywords: "esquisse dessin notes sketch", category: "creative" }],
  ["highlighter", { label: "Surligneur", keywords: "annotation couleur texte", category: "creative" }],
  ["eraser", { label: "Gomme", keywords: "edition retouche clean", category: "creative" }],
  ["shapes", { label: "Formes géométriques", keywords: "vector icon geometry design", category: "creative" }],
  ["box", { label: "Cube / Voxel", keywords: "bloc 3d cube voxel paquet", category: "creative" }],
  ["boxes", { label: "Grille 3D / Assets", keywords: "voxels assets 3d monde", category: "creative" }],
  ["cuboid", { label: "Prisme 3D", keywords: "mesh geometry 3d godot", category: "creative" }],
  ["origami", { label: "Origami", keywords: "papier craft creation kawaii", category: "creative" }],
  ["scissors", { label: "Ciseaux / Montage", keywords: "cut montage craft editeur", category: "creative" }],
  ["ruler", { label: "Règle / Layout", keywords: "css grid mesure design", category: "creative" }],
  ["camera", { label: "Photo / Capture", keywords: "image capture media photo", category: "creative" }],
  ["film", { label: "Pellicule", keywords: "cinema animation film video", category: "creative" }],
  ["clapperboard", { label: "Clap cinéma", keywords: "studio video production", category: "creative" }],
  ["video", { label: "Caméra vidéo", keywords: "stream rec video media", category: "creative" }],
  ["image", { label: "Image / Galerie", keywords: "photo texture png svg", category: "creative" }],
  ["music", { label: "Musique", keywords: "audio son sfx melodie", category: "creative" }],
  ["music-2", { label: "Note de musique", keywords: "chanson ost audio rythme", category: "creative" }],
  ["headphones", { label: "Casque audio", keywords: "casque son podcast ost", category: "creative" }],
  ["mic", { label: "Microphone", keywords: "voix podcast audio rec", category: "creative" }],
  ["radio", { label: "Radio", keywords: "stream ambiance broadcast", category: "creative" }],
  ["guitar", { label: "Guitare", keywords: "instrument musique rock ost", category: "creative" }],
  ["drum", { label: "Tambour / Rythme", keywords: "percussion musique jeu", category: "creative" }],
  ["disc-3", { label: "Vinyle / Jeton", keywords: "musique playlist jeton disque", category: "creative" }],
  ["tv", { label: "Télévision / Stream", keywords: "ecran stream media show", category: "creative" }],

  // Nature & Animaux
  ["cat", { label: "Chat", keywords: "animal mignon kawaii mascotte cat", category: "nature" }],
  ["dog", { label: "Chien", keywords: "animal compagnon mascotte dog", category: "nature" }],
  ["bird", { label: "Oiseau", keywords: "animal plume nature bird", category: "nature" }],
  ["fish", { label: "Poisson", keywords: "mer ocean aquarium eau fish", category: "nature" }],
  ["rabbit", { label: "Lapin", keywords: "animal mignon kawaii foret", category: "nature" }],
  ["turtle", { label: "Tortue", keywords: "animal mer lent zen nature", category: "nature" }],
  ["snail", { label: "Escargot", keywords: "animal jardin shell cosy", category: "nature" }],
  ["squirrel", { label: "Écureuil", keywords: "foret tanuki animal mignon", category: "nature" }],
  ["paw-print", { label: "Empreinte", keywords: "patte animal mascotte nooki", category: "nature" }],
  ["feather", { label: "Plume", keywords: "leger oiseau ecriture plume", category: "nature" }],
  ["leaf", { label: "Feuille", keywords: "nature flore plante eco leaf", category: "nature" }],
  ["sprout", { label: "Pousse", keywords: "graine croissance jardin debut", category: "nature" }],
  ["flower", { label: "Fleur / Lotus", keywords: "fleur zen sakura rose", category: "nature" }],
  ["flower-2", { label: "Fleur kawaii", keywords: "jardin nature rose sakura", category: "nature" }],
  ["clover", { label: "Trèfle", keywords: "chance plante carte nature vert", category: "nature" }],
  ["tree-pine", { label: "Sapin", keywords: "foret biome arbre pin", category: "nature" }],
  ["tree-deciduous", { label: "Arbre", keywords: "foret parc nature arbre", category: "nature" }],
  ["tree-palm", { label: "Palmier", keywords: "ile vacances plage ete", category: "nature" }],
  ["trees", { label: "Forêt", keywords: "biome bois nature monde", category: "nature" }],
  ["mountain", { label: "Montagne", keywords: "relief terrain biome aventure", category: "nature" }],
  ["mountain-snow", { label: "Sommet enneigé", keywords: "montagne neige pic terrain relief", category: "nature" }],
  ["waves", { label: "Vagues", keywords: "mer eau ocean shader", category: "nature" }],
  ["sun", { label: "Soleil", keywords: "jour lumiere clair sun", category: "nature" }],
  ["moon", { label: "Lune", keywords: "nuit sombre velours ciel moon", category: "nature" }],
  ["moon-star", { label: "Nuit étoilée", keywords: "soir magie reve cosmos nuit", category: "nature" }],
  ["cloud-sun", { label: "Éclaircie", keywords: "meteo ciel nuage soleil", category: "nature" }],
  ["snowflake", { label: "Flocon", keywords: "hiver glace froid neige", category: "nature" }],
  ["rainbow", { label: "Arc-en-ciel", keywords: "couleurs pastel magie joie", category: "nature" }],
  ["droplets", { label: "Gouttes d'eau", keywords: "eau pluie fluide ocean", category: "nature" }],
  ["wind", { label: "Vent", keywords: "air meteo vitesse planeur", category: "nature" }],

  // Notes & Savoir
  ["book-open", { label: "Grimoire", keywords: "livre docs wiki codex guide", category: "knowledge" }],
  ["book", { label: "Livre", keywords: "manuel lecture histoire roman", category: "knowledge" }],
  ["book-marked", { label: "Livre marqué", keywords: "reference guide documentation", category: "knowledge" }],
  ["library", { label: "Bibliothèque", keywords: "collection savoir archive docs", category: "knowledge" }],
  ["notebook", { label: "Carnet", keywords: "journal notes agenda cahier", category: "knowledge" }],
  ["notebook-pen", { label: "Carnet & stylo", keywords: "notenook notes ecriture markdown", category: "knowledge" }],
  ["file-text", { label: "Document texte", keywords: "markdown readme doc note", category: "knowledge" }],
  ["files", { label: "Fichiers", keywords: "documents dossier archive", category: "knowledge" }],
  ["folder", { label: "Dossier", keywords: "repertoire workspace fichiers", category: "knowledge" }],
  ["folder-open", { label: "Dossier ouvert", keywords: "projet explorer fichiers", category: "knowledge" }],
  ["archive", { label: "Archive", keywords: "sauvegarde ancien stock", category: "knowledge" }],
  ["bookmark", { label: "Marque-page", keywords: "favori lien note sauver", category: "knowledge" }],
  ["graduation-cap", { label: "Études / Apprendre", keywords: "cours formation tuto diplome", category: "knowledge" }],
  ["brain", { label: "Cerveau / Mémoire", keywords: "ia llm reflexion mindmap", category: "knowledge" }],
  ["lightbulb", { label: "Idée", keywords: "inspiration astuce concept", category: "knowledge" }],
  ["atom", { label: "Atome", keywords: "science react physique chimie", category: "knowledge" }],
  ["dna", { label: "ADN / Bio", keywords: "biologie genetique science", category: "knowledge" }],
  ["microscope", { label: "Microscope", keywords: "recherche analyse science labo", category: "knowledge" }],
  ["compass", { label: "Boussole", keywords: "exploration carte guide nord", category: "knowledge" }],
  ["map", { label: "Carte", keywords: "monde niveau exploration map", category: "knowledge" }],
  ["map-pin", { label: "Repère", keywords: "lieu position carte voyage", category: "knowledge" }],
  ["signpost", { label: "Panneau direction", keywords: "roadmap route guide choix", category: "knowledge" }],
  ["newspaper", { label: "Journal / Veille", keywords: "actualite blog article news", category: "knowledge" }],
  ["languages", { label: "Langues / Traduction", keywords: "i18n locale traduction texte", category: "knowledge" }],

  // Sécurité & Réseau
  ["shield", { label: "Bouclier", keywords: "securite protection auth defense", category: "security" }],
  ["shield-check", { label: "Sécurité vérifiée", keywords: "audit valide protection ok", category: "security" }],
  ["shield-alert", { label: "Alerte sécurité", keywords: "firewall intrusion garde ban", category: "security" }],
  ["lock", { label: "Cadenas", keywords: "prive secret chiffrement 2fa", category: "security" }],
  ["key-round", { label: "Clé d'accès", keywords: "token ssh cle pat acces", category: "security" }],
  ["key", { label: "Clé classique", keywords: "mot de passe ssh cle secret", category: "security" }],
  ["fingerprint", { label: "Empreinte biométrique", keywords: "auth passkey totp identite", category: "security" }],
  ["scan-face", { label: "Reconnaissance faciale", keywords: "faceid auth securite biometrie", category: "security" }],
  ["eye", { label: "Surveillance / Audit", keywords: "logs audit observation veille", category: "security" }],
  ["radar", { label: "Radar", keywords: "scan monitoring detection reseau", category: "security" }],
  ["wifi", { label: "Wi-Fi", keywords: "reseau sans fil connexion", category: "security" }],
  ["router", { label: "Routeur", keywords: "homelab reseau box proxy", category: "security" }],
  ["radio-tower", { label: "Antenne", keywords: "signal diffusion relais reseau", category: "security" }],
  ["satellite", { label: "Satellite", keywords: "liaison espace signal telemetrie", category: "security" }],
  ["globe", { label: "Web", keywords: "site internet reseau globe app", category: "security" }],
  ["earth", { label: "Planète Terre", keywords: "monde international public web", category: "security" }],
  ["network", { label: "Topologie réseau", keywords: "noeuds cluster maillage graph", category: "security" }],
  ["share-2", { label: "Partage", keywords: "sync social lien reseau", category: "security" }],
  ["link-2", { label: "Lien URL", keywords: "url webhook route raccourci", category: "security" }],
  ["cable", { label: "Câble / Pont", keywords: "usb connexion bridge tunnel", category: "security" }],
  ["rss", { label: "Flux RSS", keywords: "feed veille actualite flux", category: "security" }],
  ["send", { label: "Envoi / Push", keywords: "message push deploy envoyer", category: "security" }],

  // Cosy & Vie
  ["coffee", { label: "Café", keywords: "pause cosy bureau matin", category: "lifestyle" }],
  ["cup-soda", { label: "Boisson / Bubble tea", keywords: "boisson fraiche soda cosy", category: "lifestyle" }],
  ["beer", { label: "Bière", keywords: "soiree detente boisson bar", category: "lifestyle" }],
  ["wine", { label: "Vin / Fête", keywords: "verre celebration diner", category: "lifestyle" }],
  ["cake", { label: "Gâteau", keywords: "anniversaire patisserie fete", category: "lifestyle" }],
  ["cake-slice", { label: "Part de gâteau", keywords: "dessert sucrerie gouter", category: "lifestyle" }],
  ["cookie", { label: "Cookie", keywords: "biscuit snack gourmand", category: "lifestyle" }],
  ["pizza", { label: "Pizza", keywords: "repas soiree dev food", category: "lifestyle" }],
  ["apple", { label: "Pomme", keywords: "fruit sante macos food", category: "lifestyle" }],
  ["cherry", { label: "Cerises", keywords: "fruit rouge kawaii mignon", category: "lifestyle" }],
  ["citrus", { label: "Agrume", keywords: "citron orange fruit frais", category: "lifestyle" }],
  ["candy", { label: "Bonbon", keywords: "sucre doux kawaii confiserie", category: "lifestyle" }],
  ["ice-cream-cone", { label: "Glace", keywords: "cornet ete dessert sucrerie", category: "lifestyle" }],
  ["utensils", { label: "Cuisine / Recettes", keywords: "restaurant repas menu food", category: "lifestyle" }],
  ["house", { label: "Maison / Nook", keywords: "accueil homelab refuge chalet cosy", category: "lifestyle" }],
  ["lamp", { label: "Lampe cosy", keywords: "bureau lumiere ambiance chambre", category: "lifestyle" }],
  ["armchair", { label: "Fauteuil", keywords: "salon detente lecture cosy", category: "lifestyle" }],
  ["bed", { label: "Chambre / Repos", keywords: "sommeil nuit hotel detente", category: "lifestyle" }],
  ["gift", { label: "Cadeau", keywords: "surprise paquet anniversaire", category: "lifestyle" }],
  ["shopping-bag", { label: "Boutique", keywords: "shop courses ecommerce sac", category: "lifestyle" }],
  ["shopping-cart", { label: "Panier / Courses", keywords: "liste courses shopnest supermarche", category: "lifestyle" }],
  ["umbrella", { label: "Parapluie", keywords: "pluie protection cosy meteo", category: "lifestyle" }],
  ["bike", { label: "Vélo", keywords: "sport balade transport ecologie", category: "lifestyle" }],
  ["car", { label: "Voiture", keywords: "trajet route transport auto", category: "lifestyle" }],
  ["plane", { label: "Avion / Voyage", keywords: "voyage vol vacances deplacement", category: "lifestyle" }],
  ["train-front", { label: "Train", keywords: "voyage rail transport", category: "lifestyle" }],
  ["ship", { label: "Bateau", keywords: "mer croisiere docker ship", category: "lifestyle" }],
  ["luggage", { label: "Valise", keywords: "voyage bagage vacances", category: "lifestyle" }],

  // Outils & Business
  ["briefcase", { label: "Travail", keywords: "pro projet client emploi", category: "tools" }],
  ["building-2", { label: "Entreprise", keywords: "societe bureau startup corp", category: "tools" }],
  ["store", { label: "Magasin / Vitrine", keywords: "commerce site vitrine boutique", category: "tools" }],
  ["landmark", { label: "Banque / Institution", keywords: "finance administration public", category: "tools" }],
  ["wallet", { label: "Portefeuille", keywords: "budget argent finances", category: "tools" }],
  ["credit-card", { label: "Carte bancaire", keywords: "stripe carte paiement facture abonnement", category: "tools" }],
  ["id-card", { label: "Carte d'identité", keywords: "carte badge profil identite", category: "tools" }],
  ["piggy-bank", { label: "Épargne", keywords: "tirelire budget economie", category: "tools" }],
  ["chart-bar", { label: "Statistiques", keywords: "graphique analytics data", category: "tools" }],
  ["chart-line", { label: "Courbe", keywords: "metriques evolution performance", category: "tools" }],
  ["trending-up", { label: "Croissance", keywords: "hausse croissance succes", category: "tools" }],
  ["chart-pie", { label: "Camembert", keywords: "repartition stats rapport", category: "tools" }],
  ["calendar", { label: "Calendrier", keywords: "planning date evenement agenda", category: "tools" }],
  ["clock", { label: "Horloge", keywords: "heure temps planning cron", category: "tools" }],
  ["timer", { label: "Minuteur", keywords: "chrono pomodoro temps focus", category: "tools" }],
  ["hourglass", { label: "Sablier", keywords: "attente duree chargement", category: "tools" }],
  ["alarm-clock", { label: "Réveil", keywords: "rappel alerte notification", category: "tools" }],
  ["bell", { label: "Notifications", keywords: "alerte cloche rappel", category: "tools" }],
  ["megaphone", { label: "Annonce", keywords: "marketing lancement release", category: "tools" }],
  ["mail", { label: "E-mail", keywords: "courrier newsletter smtp contact", category: "tools" }],
  ["message-square", { label: "Chat / Discussion", keywords: "message commentaire forum", category: "tools" }],
  ["users", { label: "Équipe", keywords: "communaute utilisateurs groupe", category: "tools" }],
  ["wrench", { label: "Clé à molette", keywords: "outil config maintenance util", category: "tools" }],
  ["hammer", { label: "Marteau / Build", keywords: "build compilation forge outil", category: "tools" }],
  ["cog", { label: "Engrenage", keywords: "mecanique moteur systeme reglage", category: "tools" }],
  ["settings", { label: "Paramètres", keywords: "options config reglages", category: "tools" }],
  ["package", { label: "Paquet / Release", keywords: "release bundle crate npm", category: "tools" }],
  ["magnet", { label: "Aimant", keywords: "attraction utilitaire lien", category: "tools" }],

  // Symboles
  ["star", { label: "Étoile", keywords: "favori important top star", category: "symbols" }],
  ["zap", { label: "Éclair", keywords: "vitesse foudre vite fast", category: "symbols" }],
  ["infinity", { label: "Infini", keywords: "boucle loop sans fin eternel", category: "symbols" }],
  ["flag", { label: "Drapeau", keywords: "milestone etape objectif", category: "symbols" }],
  ["anchor", { label: "Ancre", keywords: "stable lien base port", category: "symbols" }],
  ["scale", { label: "Balance", keywords: "equilibre licence droit legal", category: "symbols" }],
  ["hash", { label: "Dièse / Tag", keywords: "tag channel numero categorie", category: "symbols" }],
  ["at-sign", { label: "Arobase", keywords: "mention compte identifiant", category: "symbols" }],
  ["percent", { label: "Pourcentage", keywords: "promo stats taux ratio", category: "symbols" }],
  ["smile", { label: "Sourire", keywords: "content sympa emoji fun", category: "symbols" }],
  ["laugh", { label: "Rire", keywords: "joie humour fun lol", category: "symbols" }],
  ["party-popper", { label: "Fête / Confettis", keywords: "celebration release lancement", category: "symbols" }],
  ["ribbon", { label: "Ruban", keywords: "soutien badge elegance", category: "symbols" }],
  ["award", { label: "Distinction", keywords: "prix qualite badge", category: "symbols" }],
  ["hexagon", { label: "Hexagone", keywords: "tuile nid abeille forme", category: "symbols" }],
  ["triangle", { label: "Triangle", keywords: "alerte delta forme", category: "symbols" }],
  ["circle-dot", { label: "Cible / Jeton", keywords: "focus statut jeton point", category: "symbols" }],
  ["asterisk", { label: "Astérisque", keywords: "etoile note wildcard", category: "symbols" }],
];

const CURATED_MAP = new Map<string, CuratedMeta>(CURATED_LIST);
const CURATED_ORDER = new Map<string, number>(CURATED_LIST.map(([id], idx) => [id, idx]));

function inferCategory(id: string): Exclude<IconCategoryId, "all"> {
  if (
    /(^|-)(git|code|terminal|cpu|chip|circuit|binary|database|server|hard-drive|cloud|container|webhook|plug|bug|braces|brackets|regex|variable|workflow|component|layers|blocks|monitor|laptop|tablet|smartphone|usb|bluetooth|nfc|qr|barcode|square-code|file-code|folder-code|folder-git)/.test(
      id,
    ) ||
    /^(git|code|file-json|file-terminal|file-sliders|file-cog|app-window|layout|panel|sidebar)/.test(
      id,
    )
  ) {
    return "dev";
  }
  if (
    /(gamepad|joystick|dice|spade|club|sword|shield-half|castle|crown|gem|sparkle|wand|flame|ghost|skull|bot|rocket|orbit|telescope|trophy|medal|target|crosshair|bomb|scroll|flask|puzzle|chess|ticket|drama|venetian)/.test(
      id,
    )
  ) {
    return "gaming";
  }
  if (
    /(palette|paint|brush|pen-|pencil|highlighter|eraser|shapes|box|cuboid|origami|scissors|ruler|camera|film|clapperboard|video|image|music|headphone|mic|radio|guitar|drum|disc|speaker|volume|piano|gallery|aperture|crop|blend|swatch|layers)/.test(
      id,
    )
  ) {
    return "creative";
  }
  if (
    /(cat|dog|bird|fish|rabbit|turtle|snail|squirrel|paw|feather|leaf|sprout|flower|clover|tree|palm|mountain|wave|sun|moon|snow|rainbow|droplet|wind|bug|worm|rat|shrimp|panda|deer|egg|shell|cloud-rain|cloud-snow|cloud-lightning|tornado|thermometer)/.test(
      id,
    )
  ) {
    return "nature";
  }
  if (
    /(book|library|notebook|journal|file-text|files|folder|archive|bookmark|graduation|brain|lightbulb|atom|dna|microscope|compass|map|signpost|newspaper|language|alphabet|spell|quote|heading|text|pilcrow|list)/.test(
      id,
    )
  ) {
    return "knowledge";
  }
  if (
    /(shield|lock|unlock|key|fingerprint|scan|eye|radar|wifi|router|antenna|satellite|globe|earth|network|share|link|cable|rss|send|siren|cctv|vault|venetian|user-check|badge-check)/.test(
      id,
    )
  ) {
    return "security";
  }
  if (
    /(heart|coffee|cup|beer|wine|cake|cookie|pizza|apple|cherry|citrus|candy|ice-cream|utensil|chef|croissant|sandwich|soup|salad|ham|beef|egg-fried|milk|martini|house|home|lamp|armchair|bed|sofa|bath|gift|shopping|umbrella|bike|car|plane|train|ship|luggage|bus|truck|tent|footprints|shirt|glasses|watch)/.test(
      id,
    )
  ) {
    return "lifestyle";
  }
  if (
    /(briefcase|building|store|landmark|factory|warehouse|wallet|credit-card|coin|piggy|banknote|dollar|euro|pound|yen|bitcoin|chart|trending|calendar|clock|timer|hourglass|alarm|bell|megaphone|mail|inbox|message|user|users|wrench|hammer|axe|shovel|pickaxe|cog|settings|sliders|package|magnet|paperclip|printer|calculator|clipboard)/.test(
      id,
    )
  ) {
    return "tools";
  }
  return "symbols";
}

function formatFallbackLabel(id: string): string {
  const spaced = id.replace(/-/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// French → English search synonyms so French searches work across all 1,594 Lucide icons
const FRENCH_SYNONYMS: Record<string, string[]> = {
  carte: ["spade", "club", "diamond", "heart", "card", "map", "badge"],
  cartes: ["spade", "club", "diamond", "heart", "cards", "map"],
  poker: ["spade", "club", "diamond", "heart", "dice", "coins"],
  casino: ["spade", "club", "diamond", "heart", "dice", "coins"],
  jeton: ["coins", "circle-dot", "disc", "badge", "chip"],
  jetons: ["coins", "disc", "badge", "chip"],
  pique: ["spade"],
  carreau: ["diamond"],
  trefle: ["club", "clover"],
  coeur: ["heart"],
  de: ["dice", "dices"],
  des: ["dice", "dices"],
  jeu: ["game", "dice", "spade", "club", "sword", "joystick", "puzzle", "trophy"],
  jeux: ["game", "dice", "spade", "club", "sword", "joystick", "puzzle", "trophy"],
  magie: ["wand", "sparkle", "gem", "flask", "moon", "star"],
  epee: ["sword"],
  epe: ["sword"],
  maison: ["house", "home"],
  chat: ["cat", "message", "speech"],
  chien: ["dog"],
  oiseau: ["bird", "feather"],
  poisson: ["fish"],
  lapin: ["rabbit"],
  tortue: ["turtle"],
  musique: ["music", "guitar", "drum", "disc", "audio", "headphone", "mic"],
  son: ["volume", "audio", "headphone", "music", "mic"],
  livre: ["book", "library", "scroll"],
  dossier: ["folder"],
  fichier: ["file"],
  fleche: ["arrow", "chevron", "move"],
  etoile: ["star", "sparkle", "asterisk"],
  fleur: ["flower", "clover", "sprout"],
  arbre: ["tree", "trees"],
  foret: ["trees", "tree"],
  montagne: ["mountain"],
  cle: ["key", "wrench"],
  cadenas: ["lock"],
  bouclier: ["shield"],
  securite: ["shield", "lock", "key", "fingerprint", "scan", "eye"],
  reseau: ["wifi", "router", "network", "globe", "earth", "server"],
  voiture: ["car", "truck"],
  avion: ["plane"],
  train: ["train"],
  bateau: ["ship", "anchor"],
  velo: ["bike"],
  cadeau: ["gift"],
  feu: ["flame", "fire"],
  eau: ["wave", "droplet", "glass"],
  soleil: ["sun"],
  lune: ["moon"],
  nuage: ["cloud"],
  neige: ["snow"],
  cafe: ["coffee", "cup"],
  gateau: ["cake"],
  pomme: ["apple"],
  temps: ["clock", "timer", "hourglass", "alarm", "calendar"],
  heure: ["clock", "watch"],
  argent: ["coin", "wallet", "banknote", "dollar", "euro", "piggy", "credit-card"],
  utilisateur: ["user"],
  equipe: ["users"],
  photo: ["camera", "image", "aperture"],
  video: ["video", "film", "clapperboard", "tv"],
  outil: ["wrench", "hammer", "cog", "settings", "sliders", "axe"],
  outils: ["wrench", "hammer", "cog", "settings", "sliders", "axe"],
  courrier: ["mail", "inbox", "send"],
  graphique: ["chart", "trending"],
  croissance: ["trending-up", "sprout"],
  couronne: ["crown"],
  fantome: ["ghost"],
  fusee: ["rocket"],
  planete: ["globe", "earth", "orbit"],
  croix: ["x", "plus", "cross"],
  cercle: ["circle"],
  carre: ["square"],
};

const ALL_ENTRIES: ProjectLucideIconEntry[] = Object.entries(ALL_LUCIDE_ICONS).map(
  ([pascalName, Icon]) => {
    const id = toKebabCase(pascalName);
    const meta = CURATED_MAP.get(id);
    if (meta) {
      return {
        id,
        label: meta.label,
        keywords: `${id} ${id.replace(/-/g, " ")} ${meta.keywords}`,
        category: meta.category,
        Icon,
        curated: true,
      };
    }
    return {
      id,
      label: formatFallbackLabel(id),
      keywords: `${id} ${id.replace(/-/g, " ")}`,
      category: inferCategory(id),
      Icon,
      curated: false,
    };
  },
);

ALL_ENTRIES.sort((a, b) => {
  const oa = CURATED_ORDER.get(a.id);
  const ob = CURATED_ORDER.get(b.id);
  if (oa !== undefined && ob !== undefined) return oa - ob;
  if (oa !== undefined) return -1;
  if (ob !== undefined) return 1;
  return a.id.localeCompare(b.id);
});

export const PROJECT_LUCIDE_ICONS: ProjectLucideIconEntry[] = ALL_ENTRIES;

const ICON_MAP = new Map<string, LucideIcon>(
  PROJECT_LUCIDE_ICONS.map((entry) => [entry.id, entry.Icon]),
);

export function resolveCanonicalIconId(id?: string | null): string | null {
  if (!id) return null;
  if (ICON_MAP.has(id)) return id;
  return LEGACY_ICON_ALIASES[id] ?? null;
}

export function getLucideIconById(id?: string | null): LucideIcon | null {
  const canonical = resolveCanonicalIconId(id);
  if (!canonical) return null;
  return ICON_MAP.get(canonical) ?? null;
}

export function matchesIconSearch(entry: ProjectLucideIconEntry, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const hay = normalizeIconSearchText(`${entry.label} ${entry.keywords}`);
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    if (hay.includes(tok)) return true;
    const syns = FRENCH_SYNONYMS[tok];
    return syns ? syns.some((s) => hay.includes(s)) : false;
  });
}

/**
 * Returns dark foreground text/icon color when the background hex color is bright enough
 * that white would lose contrast, otherwise returns crisp white.
 */
export function getContrastForeground(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#ffffff";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.62 ? "#1e1629" : "#ffffff";
}
