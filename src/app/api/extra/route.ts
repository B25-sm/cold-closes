import { handle } from "@/lib/api";
import { ExtraRequest } from "@/lib/schemas";
import { runExtra } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, ExtraRequest, runExtra);
}
