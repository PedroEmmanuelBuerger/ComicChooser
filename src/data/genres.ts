import type { ComicTypeId } from "@/types/comic-type";
import type { GenreOption } from "@/types/genre";

const SHARED_GENRES: readonly Omit<GenreOption, "comicType">[] = [
  {
    id: "action",
    name: "Ação",
    gcdKeywords: ["action"],
  },
  {
    id: "adventure",
    name: "Aventura",
    gcdKeywords: ["adventure"],
  },
  {
    id: "fantasy",
    name: "Fantasia",
    gcdKeywords: ["fantasy"],
  },
  {
    id: "scienceFiction",
    name: "Ficção Científica",
    gcdKeywords: ["science fiction", "sci-fi", "sf"],
  },
  {
    id: "horror",
    name: "Terror",
    gcdKeywords: ["horror"],
  },
  {
    id: "mystery",
    name: "Mistério",
    gcdKeywords: ["mystery", "detective"],
  },
  {
    id: "romance",
    name: "Romance",
    gcdKeywords: ["romance"],
  },
  {
    id: "drama",
    name: "Drama",
    gcdKeywords: ["drama"],
  },
  {
    id: "superhero",
    name: "Super Herói",
    gcdKeywords: ["superhero", "super-hero"],
  },
  {
    id: "crime",
    name: "Crime",
    gcdKeywords: ["crime"],
  },
  {
    id: "comedy",
    name: "Humor",
    gcdKeywords: ["humor", "humour", "comedy", "satire", "satire-parody"],
  },
] as const;

function withType(comicType: ComicTypeId): GenreOption[] {
  return SHARED_GENRES.map((genre) => ({
    ...genre,
    comicType,
  }));
}

export const HQ_GENRES: readonly GenreOption[] = withType("hq");
export const GRAPHIC_NOVEL_GENRES: readonly GenreOption[] =
  withType("graphic-novel");
export const MANGA_GENRES: readonly GenreOption[] = withType("manga");

export function getGenresForComicType(type: ComicTypeId): GenreOption[] {
  if (type === "hq") {
    return [...HQ_GENRES];
  }

  if (type === "manga") {
    return [...MANGA_GENRES];
  }

  return [...GRAPHIC_NOVEL_GENRES];
}
