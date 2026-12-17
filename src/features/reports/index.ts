/** The reports and the dashboards (step 6): what other features draw of them in the browser. The pages are in `server.ts`. */
export { reportsNav } from "./nav";
export { ReportCard } from "./components/report-card";
/** The period of a whole dashboard: its fields, and how it is read and checked (a schedule keeps one too). */
export { PeriodFields } from "./components/period-fields";
export { periodReady, readBoardPeriod, type BoardPeriod } from "./rules";
