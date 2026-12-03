import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "La clé Groq n'est pas configurée sur le serveur." }, { status: 500 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Aucun fichier vidéo reçu." }, { status: 400 });
    }
    if (file.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "Fichier trop volumineux : limite de 25 Mo pour la transcription." }, { status: 413 });
    }
    const allowed = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/webm", "audio/x-m4a", "audio/aac", "audio/ogg"];
    const mimeType = (file.type || "").split(";")[0].trim().toLowerCase();
    if (mimeType && !allowed.includes(mimeType)) {
      return NextResponse.json({ error: "Format audio non pris en charge. Réessaie avec une vidéo contenant une piste audio compatible." }, { status: 415 });
    }

    const groqForm = new FormData();
    groqForm.append("file", file, file.name || "video.mp4");
    groqForm.append("model", "whisper-large-v3-turbo");
    groqForm.append("response_format", "json");
    groqForm.append("temperature", "0");

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: groqForm,
      signal: AbortSignal.timeout(55000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof data?.error?.message === "string" ? data.error.message : "Le service de transcription a refusé le fichier.";
      return NextResponse.json({ error: message }, { status: response.status });
    }
    const text = typeof data?.text === "string" ? data.text.trim() : "";
    if (!text) {
      return NextResponse.json({ error: "Aucune parole détectée dans cette vidéo." }, { status: 422 });
    }
    return NextResponse.json({ text });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "La transcription a pris trop de temps. Essaie une vidéo plus courte."
      : "Impossible de contacter le service de transcription. Réessaie.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
