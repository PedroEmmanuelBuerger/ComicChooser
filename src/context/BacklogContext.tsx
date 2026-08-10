import { type ReactNode, useMemo } from "react";
import { BacklogContext } from "@/context/backlog-context";
import { useBacklog } from "@/hooks/useBacklog";
import { useLibrary } from "@/hooks/useLibrary";
import type { UserRating } from "@/types/library";

export function BacklogProvider({ children }: { children: ReactNode }) {
  const { library } = useLibrary();

  const ratingsByComicId = useMemo(() => {
    const map = new Map<string, UserRating | null>();

    for (const item of library.items) {
      map.set(item.comic.id, item.userRating);
    }

    return map;
  }, [library.items]);

  const backlog = useBacklog({ ratingsByComicId });

  return (
    <BacklogContext.Provider value={backlog}>{children}</BacklogContext.Provider>
  );
}
