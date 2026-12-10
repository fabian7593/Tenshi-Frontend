/** What the notices of the app read from the credits (the wallet and the last pack bought). */
export { loadCreditsNoticeSource } from "./dal/notice-source";
export type { CreditsNoticeSource } from "./dal/notice-source";
/** Who has a wallet to show: the module is on and, with companies, one is entered. */
export { hasWallet } from "./access";
/** What the person can spend now, read when the browser asks (the chip of the top bar, the sheet of a 402). */
export { loadChipAction as loadAvailableAction } from "./actions/wallet";
