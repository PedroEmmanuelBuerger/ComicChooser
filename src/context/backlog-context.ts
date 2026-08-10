import { createContext } from "react";
import type { useBacklog } from "@/hooks/useBacklog";

export type BacklogApi = ReturnType<typeof useBacklog>;

export const BacklogContext = createContext<BacklogApi | null>(null);
