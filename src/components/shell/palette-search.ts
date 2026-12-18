"use client";

import { createContext, useContext } from "react";
import type { CommandFound } from "@/components/ui";

/**
 * What somebody adds to the palette (Ctrl+K) over and under the screens. The shell knows nothing of who searches: a feature
 * puts this provider around it (`features/ai-search`), and without one the palette only lists the screens.
 */
export interface PaletteSearch {
  /** The palette was opened. */
  onOpen: () => void;
  /** What is written now; empty when the palette closes. */
  onQuery: (query: string) => void;
  found: CommandFound | null;
}

const PaletteSearchContext = createContext<PaletteSearch | null>(null);

export const PaletteSearchProvider = PaletteSearchContext.Provider;
export const usePaletteSearch = (): PaletteSearch | null => useContext(PaletteSearchContext);
