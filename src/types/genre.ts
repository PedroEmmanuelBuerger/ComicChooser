import type { ComicTypeId } from "@/types/comic-type";

export type GenreId =
  | "action"
  | "adventure"
  | "fantasy"
  | "scienceFiction"
  | "horror"
  | "mystery"
  | "romance"
  | "drama"
  | "superhero"
  | "crime"
  | "comedy";

export interface GenreOption {
  id: GenreId;
  name: string;
  comicType: ComicTypeId;
  gcdKeywords: readonly string[];
}

export interface SurpriseGenreOption {
  id: "random";
  name: string;
  isSurprise: true;
}

export type GenreSelection = GenreOption | SurpriseGenreOption;

export const SURPRISE_GENRE: SurpriseGenreOption = {
  id: "random",
  name: "Surpreenda-me",
  isSurprise: true,
};

export function isSurpriseGenre(
  selection: GenreSelection,
): selection is SurpriseGenreOption {
  return selection.id === "random";
}
