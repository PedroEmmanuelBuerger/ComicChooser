import type { BacklogComic, ReadingStatus } from "@/types/backlog";
import { isReadingStatus } from "@/types/backlog";
import type { Comic } from "@/types/comic";

export function normalizeBacklogComic(
  raw: Partial<BacklogComic> & { comic?: Comic; status?: string },
): BacklogComic | null {
  if (!raw.comic || typeof raw.comic.id !== "string" || raw.comic.id.length === 0) {
    return null;
  }

  if (!raw.status || !isReadingStatus(raw.status)) {
    return null;
  }

  const now = new Date().toISOString();

  return {
    comic: raw.comic,
    status: raw.status,
    addedAt:
      typeof raw.addedAt === "string" && raw.addedAt.length > 0
        ? raw.addedAt
        : now,
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length > 0
        ? raw.updatedAt
        : now,
  };
}

export function upsertBacklogItem(
  items: readonly BacklogComic[],
  comic: Comic,
  status: ReadingStatus,
  now: Date = new Date(),
): { items: BacklogComic[]; added: boolean; item: BacklogComic } {
  const iso = now.toISOString();
  const index = items.findIndex((entry) => entry.comic.id === comic.id);

  if (index >= 0) {
    const previous = items[index];
    if (!previous) {
      const item: BacklogComic = {
        comic,
        status,
        addedAt: iso,
        updatedAt: iso,
      };
      return { items: [item, ...items], added: true, item };
    }

    const item: BacklogComic = {
      comic,
      status,
      addedAt: previous.addedAt,
      updatedAt: iso,
    };
    const next = [...items];
    next[index] = item;
    return { items: next, added: false, item };
  }

  const item: BacklogComic = {
    comic,
    status,
    addedAt: iso,
    updatedAt: iso,
  };

  return { items: [item, ...items], added: true, item };
}

export function updateBacklogStatus(
  items: readonly BacklogComic[],
  comicId: string,
  status: ReadingStatus,
  now: Date = new Date(),
): BacklogComic[] {
  const iso = now.toISOString();

  return items.map((item) => {
    if (item.comic.id !== comicId) {
      return item;
    }

    return {
      ...item,
      status,
      updatedAt: iso,
    };
  });
}

export function removeBacklogItem(
  items: readonly BacklogComic[],
  comicId: string,
): BacklogComic[] {
  return items.filter((item) => item.comic.id !== comicId);
}

export function findBacklogItem(
  items: readonly BacklogComic[],
  comicId: string,
): BacklogComic | undefined {
  return items.find((item) => item.comic.id === comicId);
}
