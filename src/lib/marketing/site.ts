/**
 * Marketing site configuration: canonical URL, navigation and footer.
 * Page copy lives next to each page; shared catalog content lives in ./content.
 */

export const site = {
  name: "Wexley",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://wexleyhq.com").replace(/\/$/, ""),
  tagline: "Hiring that starts with a resume, not a form.",
  description:
    "Wexley is the applicant tracking system where candidates apply in seconds. Claude reads each resume and fills in the application for the candidate to review, so you get more complete applications from the people you actually want to hire.",
  email: "hello@wexleyhq.com",
} as const;

export type NavLink = { href: string; label: string; description?: string };
export type NavGroup = { label: string; href?: string; items: NavLink[] };

export const productNav: NavLink[] = [
  {
    href: "/product/resume-autofill",
    label: "Resume autofill",
    description: "Candidates upload a resume and review a finished application.",
  },
  {
    href: "/product/careers-pages",
    label: "Careers pages",
    description: "A fast, branded jobs page that ranks in Google for Jobs.",
  },
  {
    href: "/product/pipeline",
    label: "Pipeline & stages",
    description: "Move every candidate from applied to hired in one view.",
  },
  {
    href: "/product/interviews",
    label: "Interviews & scorecards",
    description: "Structured feedback that keeps decisions fair and fast.",
  },
];

export const solutionsNav: NavLink[] = [
  {
    href: "/solutions/startups",
    label: "Startups",
    description: "Your first ATS, set up in an afternoon.",
  },
  {
    href: "/solutions/growing-teams",
    label: "Growing teams",
    description: "Process and permissions for hiring across departments.",
  },
  {
    href: "/solutions/high-volume",
    label: "High-volume hiring",
    description: "Handle hundreds of applicants per role without the backlog.",
  },
];

export const resourcesNav: NavLink[] = [
  { href: "/guides", label: "Hiring guides", description: "Practical playbooks for modern recruiting." },
  { href: "/responsible-ai", label: "Responsible AI", description: "What Claude does in Wexley, and what it never does." },
  { href: "/security", label: "Security", description: "Tenant isolation, access control and data handling." },
];

export const mainNav: NavGroup[] = [
  { label: "Product", href: "/product", items: productNav },
  { label: "Solutions", items: solutionsNav },
  { label: "Resources", items: resourcesNav },
];

export const footerNav: NavGroup[] = [
  {
    label: "Product",
    items: [{ href: "/product", label: "Platform overview" }, ...productNav, { href: "/pricing", label: "Pricing" }],
  },
  { label: "Solutions", items: solutionsNav },
  { label: "Resources", items: resourcesNav },
  {
    label: "Company",
    items: [
      { href: "/about", label: "About" },
      { href: "/demo", label: "Book a demo" },
      { href: "/signup", label: "Start free" },
      { href: "/login", label: "Sign in" },
    ],
  },
];

export function absoluteUrl(path = "/") {
  return `${site.url}${path === "/" ? "" : path}`;
}
