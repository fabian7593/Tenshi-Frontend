import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InlineAlert,
  LoadError,
  PageHeader,
} from "@/components/ui";
import { capabilityList } from "@/lib/capabilities";
import { hasModule, can } from "@/lib/session";
import { loadCapabilities, requireContext } from "@/features/auth/server";
import { canManageBilling, formatMoney } from "@/features/billing/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { ActionPrices } from "./components/action-prices";
import { AgencyPaysCard } from "./components/agency-pays-card";
import { AutoPayCard } from "./components/auto-pay-card";
import { ClientsUseCard } from "./components/clients-use-card";
import { PackCards } from "./components/pack-cards";
import { HistoryList } from "./components/history-list";
import { WalletRing } from "./components/wallet-ring";
import { PacksAdmin } from "./components/packs-admin";
import { PricesAdmin } from "./components/prices-admin";
import { RatesAdmin } from "./components/rates-admin";
import { getAutoPay } from "./dal/auto-pay";
import { getClientsUse, getMyCredits, getMyHistory, getMyPacks, getMyPrices } from "./dal/wallet";
import { listActionPrices, listPacks, listRateOptions, listRates } from "./dal/platform";
import { HISTORY_SIZE, parseHistoryQuery, type ActionPriceView } from "./rules";
import { CREDIT_PERMISSIONS as P } from "./state";

type Params = Record<string, string | string[] | undefined>;

/** `/credits`: the wallet of the customer. It exists only where the module `credits` is on (anywhere else: 404). */
export async function CreditsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { context } = await requireContext();
  if (!hasModule(context, "credits")) notFound();
  const access = await openPage("/credits");
  if (access === null) return <NoAccess />;
  const query = parseHistoryQuery(await searchParams);
  const [t, locale, wallet, history, packs, costs] = await Promise.all([
    getTranslations("credits.wallet"),
    getLocale(),
    getMyCredits(access.session),
    getMyHistory(access.session, {
      page: query.page,
      size: HISTORY_SIZE,
      ...(query.type === null ? {} : { type: query.type }),
    }),
    getMyPacks(access.session),
    getMyPrices(access.session),
  ]);
  if (!wallet.ok) return <LoadError />;
  const pays = wallet.value.paidByAgency;
  if (pays !== null)
    return (
      <>
        <PageHeader
          title={t("title")}
          description={t("agencyPays.description")}
          crumbs={await pageCrumbs("/credits")}
        />
        <AgencyPaysCard pays={pays} />
        <PriceList prices={costs.ok ? costs.value : []} title={t("prices.title")} />
        <History title={t("agencyPays.history")}>
          {history.ok ? (
            <HistoryList
              page={history.value}
              type={null}
              prices={costs.ok ? costs.value : []}
              clientUse
            />
          ) : (
            <LoadError />
          )}
        </History>
      </>
    );
  const packList = packs.ok ? packs.value : [];
  // Without the price list the wallet still works: the card is not drawn and the history says the code of the action
  const actionPrices = costs.ok ? costs.value : [];
  const prices = packList.map((pack) => formatMoney(pack.price, pack.currency, locale));
  // Buying a pack goes through the billing checkout: without the module there is nothing to press
  const billingOn = hasModule(access.context, "billing");
  const canBuy = billingOn && canManageBilling(access.context);
  // What happens when the credits run out: only who pays chooses it, and only when the platform offers a way
  const agency = access.context.organization?.kind === "agency";
  const [loaded, clients] = await Promise.all([
    canBuy ? getAutoPay(access.session) : null,
    // Only an agency has clients that use its credits, and only who manages its billing reads how much
    agency && canManageBilling(access.context) ? getClientsUse(access.session) : null,
  ]);
  const autoPay =
    loaded?.ok === true &&
    (loaded.value.topUpAvailable || loaded.value.overageAvailable || loaded.value.active)
      ? loaded.value
      : null;
  const fresh = wallet.value.balance === 0 && wallet.value.reserved === 0;
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/credits")}
      />
      <div className="grid w-full gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("ring.available")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <WalletRing wallet={wallet.value} />
            {fresh ? (
              <InlineAlert tone="info">
                <p className="m-0 font-semibold" data-testid="wallet-empty">
                  {t("emptyTitle")}
                </p>
                <p className="m-0">{t("emptyBody")}</p>
              </InlineAlert>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("packs.title")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="m-0 text-sm text-muted">{t("packs.description")}</p>
            {canBuy ? null : (
              <InlineAlert tone="info">
                <p className="m-0" data-testid="packs-read-only">
                  {!billingOn
                    ? t("packs.noBilling")
                    : access.context.tenancy === "single"
                      ? t("packs.readOnlySingle")
                      : t("packs.readOnly")}
                </p>
              </InlineAlert>
            )}
            <PackCards packs={packList} prices={prices} canBuy={canBuy} />
          </CardContent>
        </Card>
      </div>
      {autoPay === null ? null : <AutoPayCard initial={autoPay} packs={packList} />}
      {clients?.ok === true && clients.value.shared ? <ClientsUseCard use={clients.value} /> : null}
      <PriceList prices={actionPrices} title={t("prices.title")} />
      {hasModule(access.context, "ai") ? (
        // How the AI charges (phase 3): the chat links here from the cost of each answer
        <Card className="mt-6 scroll-mt-24" id="ai-cost" data-testid="ai-cost">
          <CardHeader>
            <CardTitle>{t("aiCost.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="m-0 flex list-disc flex-col gap-2 ps-5 text-sm">
              <li>{t("aiCost.tokens")}</li>
              <li>{t("aiCost.read")}</li>
              <li>{t("aiCost.hold")}</li>
              <li>{t("aiCost.where")}</li>
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <History title={t("history.title")}>
        {history.ok ? (
          <HistoryList
            page={{
              ...history.value,
              // What a purchase cost, written in the language of the page like the prices of the packs
              rows: history.value.rows.map((row) => ({
                ...row,
                paid:
                  row.payment === null
                    ? null
                    : formatMoney(row.payment.amount, row.payment.currency, locale),
              })),
            }}
            type={query.type}
            prices={actionPrices}
          />
        ) : (
          <LoadError />
        )}
      </History>
    </>
  );
}

/** What each action of the app costs; nothing when the app charges none. */
function PriceList({ prices, title }: { prices: readonly ActionPriceView[]; title: string }) {
  if (prices.length === 0) return null;
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ActionPrices prices={[...prices]} />
      </CardContent>
    </Card>
  );
}

function History({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function openPlatform(href: string, module: string = "credits") {
  const { context } = await requireContext();
  if (!hasModule(context, module)) notFound();
  return openPage(href);
}

/** `/platform/credit-packs`: the packs customers can buy (`credit_pack.*`). */
export async function CreditPacksPage() {
  const access = await openPlatform("/platform/credit-packs");
  if (access === null) return <NoAccess />;
  const [t, locale, list, capabilities] = await Promise.all([
    getTranslations("credits.platform.packs"),
    getLocale(),
    listPacks(access.session),
    loadCapabilities(),
  ]);
  const permissions = Object.values(P).filter((key) => can(access.context, key));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/credit-packs")}
      />
      {list.ok ? (
        <PacksAdmin
          packs={list.value.map((pack) => ({
            ...pack,
            priceText: formatMoney(pack.price, pack.currency, locale),
          }))}
          languages={capabilityList(capabilities, "languages")}
          permissions={permissions}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}

/** `/platform/credit-prices`: what each action of the app costs in credits (`credit_action_price.*`). */
export async function CreditPricesPage() {
  const access = await openPlatform("/platform/credit-prices");
  if (access === null) return <NoAccess />;
  const [t, list, capabilities] = await Promise.all([
    getTranslations("credits.platform.prices"),
    listActionPrices(access.session),
    loadCapabilities(),
  ]);
  const permissions = Object.values(P).filter((key) => can(access.context, key));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/credit-prices")}
      />
      {list.ok ? (
        <PricesAdmin
          prices={list.value}
          languages={capabilityList(capabilities, "languages")}
          permissions={permissions}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}

/** `/platform/credit-rates`: what the tokens cost in credits (`ai_credit_rate.*`); used from phase 3 on. */
export async function CreditRatesPage() {
  const access = await openPlatform("/platform/credit-rates");
  if (access === null) return <NoAccess />;
  const [t, list, options] = await Promise.all([
    getTranslations("credits.platform.rates"),
    listRates(access.session),
    listRateOptions(access.session),
  ]);
  const permissions = Object.values(P).filter((key) => can(access.context, key));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/credit-rates")}
      />
      <InlineAlert tone="info">
        <p className="m-0" data-testid="rates-notice">
          {t("notice")}
        </p>
      </InlineAlert>
      {list.ok ? (
        <RatesAdmin
          rates={list.value}
          options={options.ok ? options.value : []}
          permissions={permissions}
        />
      ) : (
        <LoadError />
      )}
    </>
  );
}
