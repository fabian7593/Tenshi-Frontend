/**
 * The colors the brand form offers with one click. Each one reads well in both themes (the rule of `checkAccent`, held
 * by the test), so whoever picks from here never sees a warning. The names are `branding.color.names.<name>`.
 */
export const ACCENT_CHOICES = [
  { name: "blue", value: "#2563eb" },
  { name: "sky", value: "#0284c7" },
  { name: "teal", value: "#0d9488" },
  { name: "green", value: "#16a34a" },
  { name: "purple", value: "#9333ea" },
  { name: "pink", value: "#db2777" },
  { name: "red", value: "#dc2626" },
  { name: "orange", value: "#ea580c" },
] as const;
