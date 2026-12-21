"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { cn, Sheet, VScroll } from "@/components/ui";
import { SIDEBAR_COOKIE } from "@/lib/session/cookies";
import { CommandCenter } from "./command-center";
import { frontendConfig } from "../../../tenshi-web.config";
import { LanguageMenu } from "./language-menu";
import { Logo } from "./logo";
import { NavFoldProvider, NavList } from "./nav-list";
import { PhoneBar } from "./phone-bar";
import { placementOf } from "./placement";
import { SearchEntry } from "./search-entry";
import { SpaceLine } from "./space-line";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { Topbar } from "./topbar";
import { ShellThemeContext } from "./theme-menu";
import type { ShellProps, ShellTheme } from "./types";
import { UserMenu } from "./user-menu";

/**
 * The shell of every signed-in page (specs/040-design-system.md, section 4): sidebar on computers, drawer on
 * tablets (768 to 1024 px), and the phone structure under 768 px (colored header block, content in cards, bottom tab
 * bar with "More"). The three layouts are one tree; CSS shows the one that fits the width.
 */
export function AppShell({ props, children }: { props: ShellProps; children: ReactNode }) {
  const t = useTranslations("shell");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<ShellTheme>(props.theme);
  const { LAYOUT } = frontendConfig;
  const drawerMode = LAYOUT.MOBILE_NAVIGATION === "drawer";
  const [collapsedState, setCollapsed] = useState(props.sidebarCollapsed === true);
  const collapsed = LAYOUT.SIDEBAR.COLLAPSIBLE && collapsedState;
  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    // The choice is remembered for the next visit (a plain cookie, it holds no secret)
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  };
  return (
    <CommandCenter groups={props.groups} signOut={props.actions.signOut}>
      <ShellThemeContext.Provider value={{ theme, setTheme }}>
        <NavFoldProvider initial={props.foldedGroups ?? []}>
          <a
            href="#main"
            className="sr-only z-[70] rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
          >
            {t("skipToContent")}
          </a>
          <div
            className={cn(
              "min-h-dvh lg:grid",
              collapsed
                ? "lg:grid-cols-[76px_minmax(0,1fr)]"
                : "lg:grid-cols-[256px_minmax(0,1fr)]",
            )}
          >
            <Sidebar props={props} collapsed={collapsed} onToggle={toggleSidebar} />
            <div className="flex min-w-0 flex-col">
              <Topbar
                props={props}
                theme={theme}
                onThemeChange={setTheme}
                onOpenDrawer={() => {
                  setDrawerOpen(true);
                }}
              />
              <PhoneBar
                props={props}
                theme={theme}
                onThemeChange={setTheme}
                onOpenDrawer={
                  drawerMode
                    ? () => {
                        setDrawerOpen(true);
                      }
                    : undefined
                }
              />
              <main
                id="main"
                tabIndex={-1}
                className={cn(
                  "mx-auto flex w-full min-w-0 max-w-[1400px] flex-1 flex-col gap-5 px-4 pt-4 outline-none md:px-7 md:py-7",
                  drawerMode ? "pb-8" : "pb-28",
                )}
              >
                {children}
              </main>
            </div>
          </div>
          {drawerMode ? null : <TabBar props={props} />}
          <Sheet
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            side="left"
            title={t("mainMenu")}
            hideTitle
          >
            <div className="shrink-0">
              <Logo
                brand={props.companyBrand?.name ?? props.brand}
                image={props.companyBrand?.logo ?? null}
              />
            </div>
            <SpaceLine
              space={props.space}
              beside={props.companyBrand?.name ?? props.brand}
              className="shrink-0"
            />
            <SearchEntry
              onOpen={() => {
                setDrawerOpen(false);
              }}
            />
            <VScroll className="-mx-1 px-1 py-1">
              <nav aria-label={t("mainMenu")}>
                <NavList
                  groups={props.groups}
                  companyName={props.space?.name ?? null}
                  onNavigate={() => {
                    setDrawerOpen(false);
                  }}
                />
              </nav>
            </VScroll>
            {drawerMode ? (
              // Without the "More" sheet of the tab bar, language and account live at the foot of the drawer
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border pt-4 md:hidden">
                {placementOf("language") === "bar" ? (
                  <LanguageMenu
                    locale={props.locale}
                    locales={props.locales}
                    setPreference={props.actions.setPreference}
                  />
                ) : (
                  <span />
                )}
                <UserMenu
                  user={props.user}
                  actions={props.actions}
                  locale={props.locale}
                  locales={props.locales}
                />
              </div>
            ) : null}
          </Sheet>
        </NavFoldProvider>
      </ShellThemeContext.Provider>
    </CommandCenter>
  );
}
