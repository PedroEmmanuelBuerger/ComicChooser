import { useContext } from "react";
import {
  BacklogContext,
  type BacklogApi,
} from "@/context/backlog-context";

export function useBacklogContext(): BacklogApi {
  const value = useContext(BacklogContext);

  if (!value) {
    throw new Error("useBacklogContext must be used within BacklogProvider");
  }

  return value;
}
