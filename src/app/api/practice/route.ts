import { handle } from "@/lib/api";
import { PracticeRequest } from "@/lib/schemas";
import { runPractice } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, PracticeRequest, runPractice);
}
