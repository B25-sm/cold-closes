import { handle } from "@/lib/api";
import { OfferCheckRequest } from "@/lib/schemas";
import { runOfferCheck } from "@/lib/ai/generate";

export const maxDuration = 120;

export async function POST(req: Request) {
  return handle(req, OfferCheckRequest, runOfferCheck);
}
