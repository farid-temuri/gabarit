// One input after inspect. Pages of a PDF are [width, height, rotation] in points; an image is one page.
export type Input = {
  file: string;
  kind: "pdf" | "image";
  pages: number;
  sizes: [number, number, number][];
  image?: { width: number; height: number; upright_rotation: number };
};

export type PlanPage = { file: string; page: number; rotate?: 0 | 90 | 180 | 270 };
export type Bookmark = { title: string; page: number };
export type Plan = { pages: PlanPage[]; title?: string; bookmarks?: Bookmark[] };

// What each script gets on stdin from the engine.
export type Ctx = {
  input: { files: string[]; output: string };
  steps: { inspect?: { files: Input[]; skipped: string[] }; plan?: Plan; merge?: { output: string } };
};
