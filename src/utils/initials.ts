import type { InitialsMode } from "../types";

export const INITIALS_MODES: Array<{
  id: InitialsMode;
  label: string;
  description: string;
  example: string;
}> = [
  {
    id: "smart",
    label: "Syllabe / 2e mot",
    description: "2e mot si composé, sinon syllabe médiane",
    example: "gitnook → GN • aetherloom → AL",
  },
  {
    id: "first_two",
    label: "2 premières lettres",
    description: "Classique (les 2 premiers caractères)",
    example: "gitnook → GI • aetherloom → AE",
  },
  {
    id: "first_last",
    label: "1re & dernière lettre",
    description: "Début et fin du nom du projet",
    example: "gitnook → GK • aetherloom → AM",
  },
];

const DIGRAPH_ONSETS = new Set(["ch", "sh", "th", "ph", "wh", "qu"]);

const isVowel = (ch: string) => "aeiouy".includes(ch);
const isConsonant = (ch: string) => ch >= "a" && ch <= "z" && !isVowel(ch);

function splitProjectWords(stripped: string): string[] {
  const spaced = stripped
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-zA-Z])/g, "$1 $2");
  return spaced.split(/[^a-zA-Z0-9]+/).filter(Boolean);
}

/**
 * Computes two-character project initials for the left rail according to the selected mode.
 */
export function computeProjectInitials(name: string, mode: InitialsMode = "smart"): string {
  const stripped = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (mode === "first_two") {
    return (
      stripped
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 2)
        .toUpperCase() || "GN"
    );
  }

  const words = splitProjectWords(stripped);
  if (words.length === 0) return "GN";

  if (mode === "first_last") {
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    const w = words[0];
    if (w.length <= 1) return w.toUpperCase();
    return (w[0] + w[w.length - 1]).toUpperCase();
  }

  // "smart": compound words use first letter of first & second word;
  // single words pick the consonant-vowel syllable onset closest to the middle.
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  const w = words[0].toLowerCase();
  if (w.length <= 2) return w.toUpperCase();

  const onsets: number[] = [];
  for (let i = 2; i <= w.length - 2; i++) {
    if (isConsonant(w[i]) && isVowel(w[i + 1])) {
      let onset = i;
      if (i - 1 >= 2 && DIGRAPH_ONSETS.has(w[i - 1] + w[i])) {
        onset = i - 1;
      }
      if (!onsets.includes(onset)) {
        onsets.push(onset);
      }
    }
  }

  let idx: number;
  if (onsets.length > 0) {
    const mid = w.length / 2;
    let best = onsets[0];
    let bestDist = Math.abs(best - mid);
    for (let k = 1; k < onsets.length; k++) {
      const candidate = onsets[k];
      const dist = Math.abs(candidate - mid);
      if (dist < bestDist || (dist === bestDist && candidate > best)) {
        best = candidate;
        bestDist = dist;
      }
    }
    idx = best;
  } else {
    idx = Math.min(w.length - 1, Math.max(1, Math.floor(w.length / 2)));
  }

  return (w[0] + w[idx]).toUpperCase();
}
