/** The pages of the reports, and the file of a dashboard that the route `POST /reports/download` hands over. */
export { DashboardPage, DashboardsPage } from "./pages";
/** The dashboards a person sees: the schedules send them by themselves. */
export { getDashboards } from "./dal/reports";
export { handleReportDownload } from "./download-handler";
