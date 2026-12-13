import { serviceUrls } from "./apiHost";
import { identifyErrorMessage, UNREACHABLE_API } from "./identify";
import { mergeSpokenPrompt } from "./spokenPrompt";

export { mergeSpokenPrompt };

export async function transcribeSpeech(audioBase64: string, mime = "audio/mp4"): Promise<string> {
  const urls = serviceUrls();
  let lastError: unknown = new Error(UNREACHABLE_API);
  for (const base of urls) {
    try {
      return await transcribeOnce(base, audioBase64, mime);
    } catch (error) {
      lastError = error;
      if (identifyErrorMessage(error) !== UNREACHABLE_API) {
        throw error;
      }
    }
  }
  throw lastError;
}

async function transcribeOnce(base: string, audioBase64: string, mime: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${base}/transcribe`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ audio_base64: audioBase64, mime }),
    });
  } catch (error) {
    throw new Error(identifyErrorMessage(error));
  }
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = {};
  }
  if (!response.ok) {
    const detail = body.detail;
    throw new Error(typeof detail === "string" && detail.trim() ? detail : `Transcribe failed (${response.status}).`);
  }
  const spoken = typeof body.text === "string" ? body.text.trim() : "";
  if (!spoken) {
    throw new Error("No speech was heard. Try again.");
  }
  return spoken;
}
