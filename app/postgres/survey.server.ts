export { readSurveyMetadata as loadSurveyMetadata } from "./survey-metadata";

export async function saveSurveyMetadata(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "POST required." }, { status: 405, headers: { Allow: "POST" } });
  }
  const contentType = request.headers.get("content-type");
  if (!request.body || !contentType?.startsWith("multipart/form-data")) {
    return Response.json({ error: "A multipart form is required." }, { status: 400 });
  }
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return Response.json({ error: "Supabase has not been configured." }, { status: 503 });
  }
  try {
    const options = {
      method: "POST",
      headers: { "content-type": contentType, apikey: key },
      body: request.body,
      signal: request.signal,
      duplex: "half",
    } as const;
    const upstream = await fetch(new URL("/functions/v1/save-survey-metadata", url), options);
    if (!upstream.headers.get("content-type")?.includes("application/json")) {
      await upstream.body?.cancel();
      return Response.json({ error: "The survey storage function is unavailable. You can retry." }, { status: 503 });
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  } catch {
    return Response.json({ error: "Could not reach the survey storage function. You can retry." }, { status: 503 });
  }
}
