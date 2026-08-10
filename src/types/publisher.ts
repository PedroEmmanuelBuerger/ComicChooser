export type ComicPublisherId =
  | "marvel"
  | "dc"
  | "image"
  | "dark-horse"
  | "boom"
  | "idw"
  | "dynamite"
  | "archie"
  | "vertigo"
  | "all";

export type PublisherId = ComicPublisherId | "search";

export interface ComicPublisher {
  id: ComicPublisherId;
  name: string;
  accent: string;
  accentSoft: string;
  gcdPublisherId?: number;
}
