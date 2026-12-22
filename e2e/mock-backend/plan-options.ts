/**
 * What a plan can include, as `GET /plan/options` of the backend answers it: the lists of the plan editor. A short catalog, in
 * English, with one of each kind. Test-only.
 */

const option = (name: string, description: string, group: string, available = true) => ({
  name,
  description,
  group,
  declared: true,
  available,
});

export const planOptions = () => ({
  groups: [
    { key: "company", name: "The company and its brand" },
    { key: "connections", name: "Its customers and its other tools" },
    { key: "files", name: "Files" },
    { key: "app", name: "Of your app" },
  ],
  features: [
    {
      code: "branding",
      ...option(
        "Its logo and its colors",
        "The company sees the app with its logo, its color and its name.",
        "company",
      ),
    },
    {
      code: "white_label",
      ...option("White label", "Hides the brand of your app.", "company"),
    },
    {
      code: "custom_domain",
      ...option(
        "Its own domain",
        "The company opens the app at its own address.",
        "company",
        false,
      ),
    },
    {
      code: "webhooks",
      ...option(
        "Automatic notices to other tools (webhooks)",
        "When something happens in the app, it tells the other tools of the customer.",
        "connections",
      ),
    },
  ],
  limits: [
    {
      metric: "members",
      period: "lifetime",
      ...option("People in the company", "Members and pending invitations count.", "company"),
      when_empty: "unlimited",
      default_value: null,
      max: null,
    },
    {
      metric: "client_workspaces",
      period: "lifetime",
      ...option("Client workspaces", "For an agency: how many clients it manages.", "company"),
      when_empty: "none",
      default_value: null,
      max: null,
    },
    {
      metric: "exports_per_month",
      period: "month",
      ...option("Exports", "An example of something that is counted.", "app"),
      when_empty: "unlimited",
      default_value: null,
      max: null,
    },
    {
      metric: "uploads.max_file_mb",
      period: "lifetime",
      ...option("Largest file, in MB", "The size of each file a person uploads.", "files"),
      when_empty: "default",
      default_value: 25,
      max: null,
    },
  ],
  credit_types: [
    {
      type: "ai",
      ...option("AI credits", "What the AI spends each time it answers or works.", "ai"),
    },
  ],
});
