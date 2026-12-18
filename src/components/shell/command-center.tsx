"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CommandPalette, type CommandGroup, type CommandItem } from "@/components/ui";
import { frontendConfig } from "../../../tenshi-web.config";
import type { ShellGroup } from "./types";
import { iconFor } from "./icons";
import { usePaletteSearch } from "./palette-search";

interface PaletteControl {
  open: () => void;
}

const PaletteContext = createContext<PaletteControl | null>(null);

/** Opens the palette from any button of the shell. */
export function usePalette(): PaletteControl {
  const control = useContext(PaletteContext);
  if (control === null) throw new Error("usePalette needs <CommandCenter>");
  return control;
}

/** True for Ctrl+K and Cmd+K (any case). */
export function isPaletteShortcut(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey">,
): boolean {
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
}

/**
 * The command palette of the shell: it lists the screens the user can open (the same filtered menu) and the
 * sign-out action, and listens to Ctrl/Cmd + K. A feature may add what it finds (`PaletteSearchProvider`).
 */
export function CommandCenter({
  groups,
  signOut,
  children,
}: {
  groups: readonly ShellGroup[];
  signOut: () => Promise<void>;
  children: ReactNode;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const search = usePaletteSearch();
  const onOpen = search?.onOpen;
  const onQuery = search?.onQuery;

  useEffect(() => {
    if (!frontendConfig.LAYOUT.COMMAND_PALETTE) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Every way of opening and closing it passes here: the shortcut, the buttons, Escape and a chosen row
  useEffect(() => {
    if (open) onOpen?.();
    else onQuery?.("");
  }, [open, onOpen, onQuery]);

  const commandGroups = useMemo<CommandGroup[]>(
    () => [
      ...groups.map((group) => ({
        id: group.area,
        heading: t(`shell.areas.${group.area}`),
        // The tabs inside a page are screens too: the palette lists them after their entry
        items: group.entries
          .flatMap((entry) => [entry, ...(entry.pageTabs ?? [])])
          .map((entry) => ({
            id: entry.href,
            label: t(entry.labelKey),
            icon: iconFor(entry.icon),
          })),
      })),
      {
        id: "actions",
        heading: t("shell.actions"),
        items: [{ id: "sign-out", label: t("shell.signOut"), icon: LogOut }],
      },
    ],
    [groups, t],
  );

  const control = useMemo<PaletteControl>(
    () => ({
      open: () => {
        setOpen(true);
      },
    }),
    [],
  );

  const select = useCallback(
    (item: CommandItem) => {
      setOpen(false);
      if (item.run !== undefined) item.run();
      else if (item.id === "sign-out") void signOut();
      else router.push(item.id);
    },
    [router, signOut],
  );

  return (
    <PaletteContext.Provider value={control}>
      {children}
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        groups={commandGroups}
        onSelect={select}
        onQuery={onQuery}
        found={search?.found ?? null}
      />
    </PaletteContext.Provider>
  );
}
