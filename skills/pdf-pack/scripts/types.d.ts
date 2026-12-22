// One input file after inspection. Pages of a PDF are [width, height, rotation] in points; an image is one page.
export type Input = {
  file: string;
  kind: "pdf" | "image";
  pages: number;
  sizes: [number, number, number][];
  image?: { width: number; height: number; upright_rotation: number };
};

export type Part = { file: string; pages?: string; rotate?: 90 | 180 | 270; bookmark?: string };
export type Bookmark = { title: string; page: number };

// One output page: which file and page (from 1) it comes from, and the extra rotation asked for.
export type OutPage = { file: string; page: number; rotate: number };

// What each script gets on stdin from the engine.
export type Ctx = {
  input: { parts: Part[]; collate?: boolean; bookmark_files?: boolean; title?: string; output: string };
  steps: { merge?: { pages: OutPage[]; bookmarks: Bookmark[]; inputs: Input[] } };
};
