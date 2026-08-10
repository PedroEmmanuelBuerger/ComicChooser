import type { ComicTypeOption } from "@/types/comic-type";

export const COMIC_TYPE_OPTIONS: readonly ComicTypeOption[] = [
  {
    id: "hq",
    name: "HQ",
    description: "Histórias em quadrinhos periódicas e séries",
  },
  {
    id: "graphic-novel",
    name: "Graphic Novel",
    description: "Obras longas e edições especiais",
  },
  {
    id: "manga",
    name: "Mangá",
    description: "Quadrinhos de origem japonesa",
  },
] as const;
