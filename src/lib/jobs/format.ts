export const EMPLOYMENT_LABELS: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  temporary: "Temporary",
};

export const REMOTE_LABELS: Record<string, string> = {
  onsite: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
};

export function jobMeta(job: {
  location: string | null;
  remote_type: string | null;
  employment_type: string | null;
  department?: string | null;
}): string[] {
  return [
    job.department ?? null,
    job.location,
    job.remote_type ? REMOTE_LABELS[job.remote_type] : null,
    job.employment_type ? EMPLOYMENT_LABELS[job.employment_type] : null,
  ].filter((v): v is string => Boolean(v));
}

export function formatSalary(min: number | null, max: number | null, currency: string): string | null {
  if (min === null && max === null) return null;
  const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
  if (min !== null && max !== null) return `${fmt.format(min)} – ${fmt.format(max)}`;
  return min !== null ? `From ${fmt.format(min)}` : `Up to ${fmt.format(max!)}`;
}
