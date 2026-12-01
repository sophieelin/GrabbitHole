/**
 * The categorical palette for research groups: muted colors that sit quietly beside the violet
 * interface accent, which stays reserved for selection and active states. Groups take them in the
 * order they were made, wrapping after the last.
 *
 * Each entry has three shades:
 * - `color`: borders, dots, and links inside a group.
 * - `tint`: a light fill, the background of a source in the group.
 * - `ink`: the color darkened toward the text color, for group names written in their color, so small
 *   text stays readable on white (at least 4.5:1).
 */
export interface GroupColor {
  color: string;
  tint: string;
  ink: string;
}

const TEXT = "#242438";

/** `color` moved `amount` of the way toward `other`. */
function mix(color: string, other: string, amount: number): string {
  const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [channels(color), channels(other)];
  return `#${a.map((value, index) => Math.round(value + (b[index]! - value) * amount).toString(16).padStart(2, "0")).join("")}`;
}

const palette: [color: string, tint: string][] = [
  ["#5479c7", "#edf2fc"], // Blue
  ["#348f88", "#e8f5f2"], // Teal
  ["#609268", "#edf5ed"], // Sage
  ["#b58a36", "#fbf5e6"], // Amber
  ["#c17b50", "#fbf0e8"], // Terracotta
  ["#b66b91", "#faedf3"], // Rose
  ["#9273c4", "#f3eefa"], // Lavender
  ["#748296", "#edf1f5"], // Slate
];

export const GROUP_COLORS: GroupColor[] = palette.map(([color, tint]) => ({ color, tint, ink: mix(color, TEXT, 0.32) }));

/** The colors for the group at `index` in the order groups were made. */
export function groupColor(index: number): GroupColor {
  return GROUP_COLORS[index % GROUP_COLORS.length]!;
}
