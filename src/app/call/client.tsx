"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LiveAssist } from "@/components/live-assist";
import { Practice } from "@/components/practice";

export default function CallClient({ prospectId }: { prospectId: string }) {
  const [tab, setTab] = useState<"live" | "practice">("live");
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-xl font-bold">Call</h1>
      <div className="grid grid-cols-2 gap-2">
        <Button variant={tab === "live" ? "default" : "outline"} className="h-12" onClick={() => setTab("live")}>Live assist</Button>
        <Button variant={tab === "practice" ? "default" : "outline"} className="h-12" onClick={() => setTab("practice")}>Practice</Button>
      </div>
      {tab === "live" ? <LiveAssist initialProspectId={prospectId} /> : <Practice />}
    </main>
  );
}
