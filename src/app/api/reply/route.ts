import { handle } from "@/lib/api";
import { ReplyRequest } from "@/lib/schemas";
import { runReply } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, ReplyRequest, runReply);
}
