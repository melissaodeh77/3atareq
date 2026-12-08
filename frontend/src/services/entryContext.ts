export type EntryContext = { readonly source: "cup-qr" };

export function readEntryContext(search: string): EntryContext | undefined {
  const sources = new URLSearchParams(search).getAll("source");
  return sources.length === 1 && sources[0] === "cup-qr"
    ? { source: "cup-qr" }
    : undefined;
}

export function onboardingDestination(context?: EntryContext): string {
  return context?.source === "cup-qr"
    ? "/onboarding?source=cup-qr"
    : "/onboarding";
}
