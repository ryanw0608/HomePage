// Imported directly by astro.config.mjs under Node: do not use import.meta.env,
// astro:* virtual modules, @/ aliases, or TypeScript syntax requiring transpilation
// (such as enum or parameter properties).
export const site = {
  // site-api Worker base URL (first-party analytics).
  // Empty string disables the traffic beacon and leaves /stats/ in its
  // unconfigured state. Setup steps: docs/admin-setup.md.
  siteApi: "",
  title: "Yongzhe (Ryan) Wang",
  description: "Academic homepage of Yongzhe (Ryan) Wang: publications, research, and paper reading notes."
};

export type ContentLanguage = "zh" | "en" | "mixed";
export type PrimaryLanguage = "zh" | "en";

export function htmlLang(language: ContentLanguage, primaryLanguage?: PrimaryLanguage): "zh-CN" | "en" {
  if (language === "zh") return "zh-CN";
  if (language === "en") return "en";
  return primaryLanguage === "zh" ? "zh-CN" : "en";
}
