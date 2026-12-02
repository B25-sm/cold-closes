import { Suspense } from "react";
import CallClient from "./client";

export default function CallPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-sm text-muted-foreground">Loading…</p>}>
      <Inner searchParams={searchParams} />
    </Suspense>
  );
}

async function Inner({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  const { prospect } = await searchParams;
  return <CallClient prospectId={prospect ?? ""} />;
}
