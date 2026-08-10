export type ComicTypeId = "hq" | "graphic-novel" | "manga";

export interface ComicTypeOption {
  id: ComicTypeId;
  name: string;
  description: string;
}

export function getComicTypeLabel(type: ComicTypeId): string {
  if (type === "hq") {
    return "HQ";
  }

  if (type === "manga") {
    return "Mangá";
  }

  return "Graphic Novel";
}
