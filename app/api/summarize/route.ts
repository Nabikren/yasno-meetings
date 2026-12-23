import { env } from "cloudflare:workers";
import { summarize } from "@/lib/summarize";

const pagesOrigin = "https://nabikren.github.io";
const cors = {
  "Access-Control-Allow-Origin": pagesOrigin,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== pagesOrigin && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 });

  const response = await summarize(request, {
    key: env.AI_GATEWAY_API_KEY,
    model: env.AI_GATEWAY_MODEL,
  });
  for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
  return response;
}
