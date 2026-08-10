import type { ComicTypeId } from "@/types/comic-type";
import type { ComicPublisherId } from "@/types/publisher";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

export type ComicSearchMode = "title" | "character" | "publisher" | "author";

export interface SearchComicResult {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  publisher: string;
  publisherId: ComicPublisherId;
  type: ComicTypeId;
  genres: string[];
  creators: string[];
  characters: string[];
  releaseYear?: number;
  pageCount?: number;
  communityRating?: number;
  seriesId?: number;
  seriesName?: string;
}

export interface SearchComicDetails extends SearchComicResult {
  editing: string;
}

export interface ComicSearchInput {
  mode: ComicSearchMode;
  query: string;
  limit?: number;
  signal?: AbortSignal;
}

export interface SimilarComicsInput {
  seed: SearchComicResult;
  excludeIds?: ReadonlySet<string> | readonly string[];
  tasteSignals?: readonly RatedTasteSignal[];
  limit?: number;
  signal?: AbortSignal;
}

export const COMIC_SEARCH_MODES: readonly {
  id: ComicSearchMode;
  label: string;
  placeholder: string;
}[] = [
  {
    id: "title",
    label: "Título",
    placeholder: "Ex.: Watchmen, Sandman, Saga",
  },
  {
    id: "character",
    label: "Personagem",
    placeholder: "Ex.: Batman, Spider-Man, Hellboy",
  },
  {
    id: "publisher",
    label: "Editora",
    placeholder: "Ex.: Marvel, DC, Image",
  },
  {
    id: "author",
    label: "Autor",
    placeholder: "Ex.: Alan Moore, Neil Gaiman",
  },
] as const;
