import { handle } from "@/lib/api";
import { CallAssistRequest } from "@/lib/schemas";
import { runCallAssist } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, CallAssistRequest, runCallAssist);
}
