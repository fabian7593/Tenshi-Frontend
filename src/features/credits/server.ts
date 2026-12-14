/** What the notices of the app read from the credits (the wallet and the last pack bought). */
export { loadCreditsNoticeSource } from "./dal/notice-source";
export type { CreditsNoticeSource } from "./dal/notice-source";
/** Who has a wallet to show: the module is on and, with companies, one is entered. */
export { hasWallet } from "./access";
/** The packs a person may buy: the AI settings of a company name the pack its automatic payment buys. */
export { getMyCredits, getMyPacks } from "./dal/wallet";
/** What happens when the credits run out: the AI settings of a company show it, the wallet screen changes it. */
export { getAutoPay } from "./dal/auto-pay";
export type { AutoPayView } from "./auto-pay";
