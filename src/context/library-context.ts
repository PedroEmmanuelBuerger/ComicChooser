import { createContext } from "react";
import type { useHistory } from "@/hooks/useHistory";
import type { useLibraryItems } from "@/hooks/useLibraryItems";

type HistoryApi = ReturnType<typeof useHistory>;
type LibraryItemsApi = ReturnType<typeof useLibraryItems>;

export interface LibraryContextValue {
  history: HistoryApi;
  library: LibraryItemsApi;
}

export const LibraryContext = createContext<LibraryContextValue | null>(null);
