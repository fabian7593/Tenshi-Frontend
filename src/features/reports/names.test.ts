import { describe, expect, it } from "vitest";
import auditEn from "../audit/messages/en.json";
import auditEs from "../audit/messages/es.json";
import auditJa from "../audit/messages/ja.json";
import auditPt from "../audit/messages/pt-BR.json";
import auditZh from "../audit/messages/zh-CN.json";
import rolesEn from "../roles/messages/en.json";
import rolesEs from "../roles/messages/es.json";
import rolesJa from "../roles/messages/ja.json";
import rolesPt from "../roles/messages/pt-BR.json";
import rolesZh from "../roles/messages/zh-CN.json";
import en from "./messages/en.json";
import es from "./messages/es.json";
import ja from "./messages/ja.json";
import pt from "./messages/pt-BR.json";
import zh from "./messages/zh-CN.json";

/** A report has one name: the menu, the permissions of a role and the activity log say the same word. */
const LANGUAGES = {
  en: { reports: en, roles: rolesEn, audit: auditEn },
  es: { reports: es, roles: rolesEs, audit: auditEs },
  "pt-BR": { reports: pt, roles: rolesPt, audit: auditPt },
  ja: { reports: ja, roles: rolesJa, audit: auditJa },
  "zh-CN": { reports: zh, roles: rolesZh, audit: auditZh },
};

describe("the name of a report", () => {
  for (const [language, { reports, roles, audit }] of Object.entries(LANGUAGES))
    it(`is the same everywhere (${language})`, () => {
      expect(roles.roles.permissions.modules.reports).toBe(reports.reports.nav);
      // The activity says "Created: report": the word of "New report"
      expect(reports.reports.boards.new.toLocaleLowerCase(language)).toContain(
        audit.audit.things.report_dashboard.toLocaleLowerCase(language),
      );
    });
});
