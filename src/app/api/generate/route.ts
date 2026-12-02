import { handle } from "@/lib/api";
import { GenerateRequest } from "@/lib/schemas";
import { runOutreach } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, GenerateRequest, runOutreach);
}
