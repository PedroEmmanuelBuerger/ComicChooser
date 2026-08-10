import { type ReactNode, useMemo } from "react";
import { LibraryContext } from "@/context/library-context";
import { useHistory } from "@/hooks/useHistory";
import { useLibraryItems } from "@/hooks/useLibraryItems";

export function LibraryProvider({ children }: { children: ReactNode }) {
  const history = useHistory();
  const library = useLibraryItems();
  const value = useMemo(
    () => ({ history, library }),
    [history, library],
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}
