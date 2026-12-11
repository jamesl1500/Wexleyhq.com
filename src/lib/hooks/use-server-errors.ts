"use client";

import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

/**
 * Copy field errors returned by a Server Function onto the form, focusing the
 * first one. Returns true when there were any.
 */
export function applyServerErrors<T extends FieldValues>(
  fieldErrors: Record<string, string> | undefined,
  setError: UseFormSetError<T>,
): boolean {
  const entries = Object.entries(fieldErrors ?? {});
  entries.forEach(([name, message], i) => {
    setError(name as FieldPath<T>, { type: "server", message }, { shouldFocus: i === 0 });
  });
  return entries.length > 0;
}
