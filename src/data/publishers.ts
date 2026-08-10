import type { ComicPublisher } from "@/types/publisher";

export const COMIC_PUBLISHERS: readonly ComicPublisher[] = [
  {
    id: "marvel",
    name: "Marvel",
    accent: "#ED1D24",
    accentSoft: "rgba(237, 29, 36, 0.18)",
    gcdPublisherId: 78,
  },
  {
    id: "dc",
    name: "DC",
    accent: "#0476F2",
    accentSoft: "rgba(4, 118, 242, 0.18)",
    gcdPublisherId: 54,
  },
  {
    id: "image",
    name: "Image Comics",
    accent: "#F15A29",
    accentSoft: "rgba(241, 90, 41, 0.18)",
    gcdPublisherId: 480,
  },
  {
    id: "dark-horse",
    name: "Dark Horse",
    accent: "#1A1A1A",
    accentSoft: "rgba(255, 255, 255, 0.12)",
    gcdPublisherId: 97,
  },
  {
    id: "boom",
    name: "Boom Studios",
    accent: "#FF6B00",
    accentSoft: "rgba(255, 107, 0, 0.18)",
    gcdPublisherId: 2517,
  },
  {
    id: "idw",
    name: "IDW",
    accent: "#00A3E0",
    accentSoft: "rgba(0, 163, 224, 0.18)",
    gcdPublisherId: 2116,
  },
  {
    id: "dynamite",
    name: "Dynamite",
    accent: "#C41E3A",
    accentSoft: "rgba(196, 30, 58, 0.18)",
    gcdPublisherId: 2069,
  },
  {
    id: "archie",
    name: "Archie",
    accent: "#E31C23",
    accentSoft: "rgba(227, 28, 35, 0.18)",
    gcdPublisherId: 67,
  },
  {
    id: "vertigo",
    name: "Vertigo",
    accent: "#6B2D5B",
    accentSoft: "rgba(107, 45, 91, 0.18)",
    gcdPublisherId: 1192,
  },
  {
    id: "all",
    name: "Todas",
    accent: "#A3A3A3",
    accentSoft: "rgba(163, 163, 163, 0.18)",
  },
] as const;

export function getPublisherGcdIds(
  publisher: ComicPublisher,
): number[] {
  if (publisher.id === "all") {
    return COMIC_PUBLISHERS.flatMap((item) =>
      item.gcdPublisherId !== undefined ? [item.gcdPublisherId] : [],
    );
  }

  return publisher.gcdPublisherId !== undefined
    ? [publisher.gcdPublisherId]
    : [];
}
