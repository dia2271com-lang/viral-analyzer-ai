import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type Task = "script" | "ideas" | "coach" | "video";

const instructions: Record<Task, string> = {
  script: "Tu es un scénariste spécialisé dans les vidéos courtes verticales. Écris un script original et concret dans la langue demandée. Respecte strictement l'histoire et les faits fournis, n'invente pas de témoignages réels. Structure: titre, accroche des 3 premières secondes, scènes ou déroulement avec dialogues si demandé, conclusion, appel à l'action et conseil de tournage. Adapte la longueur à la durée demandée. Pas de promesse de viralité.",
  ideas: "Tu es un stratège éditorial pour TikTok, Instagram Reels et YouTube Shorts. Propose exactement 6 idées distinctes, précises et tournables avec un téléphone. Pour chaque idée: un titre, un angle original, une accroche possible et un déroulement en une phrase. Respecte le thème et le public indiqués. N'affirme jamais qu'une idée est une tendance actuelle si aucune donnée de tendance n'est fournie. Pas de promesse de vues.",
  coach: "Tu es un coach pédagogique pour créateurs de vidéos courtes. Réponds précisément à la question, utilise le contexte fourni, explique les raisons et propose des actions concrètes et réalistes. N'invente pas de statistiques ni de données de compte. Distingue clairement les hypothèses des faits et ne garantis jamais la viralité.",
  video: "Tu es un analyste sémantique et éditorial expert des vidéos courtes. Analyse en profondeur le sens de la transcription fournie : résume le message central en une phrase, identifie le sujet, l’intention et le public auquel le contenu semble s’adresser, puis évalue la cohérence, la clarté, la progression des idées, la qualité de l’accroche, l’intérêt suscité, les répétitions, les passages ambigus ou difficiles à comprendre, la conclusion et l’appel à l’action. Évalue les émotions ou le ton uniquement lorsqu’ils sont clairement perceptibles dans les mots, et présente toute interprétation comme une hypothèse. Repère les moments où l’attention risque de baisser en citant de très courts extraits exacts de la transcription. Donne un diagnostic structuré avec : message central, compréhension et cohérence, accroche, intérêt et rétention potentielle, ton/intention, points forts, 3 améliorations prioritaires et une proposition concrète de réécriture de l’accroche ou d’un passage faible. Utilise les mesures techniques fournies uniquement comme contexte complémentaire. Tu n’as accès ni aux images ni à la piste audio : ne prétends pas voir les scènes, reconnaître les personnes, entendre les voix ou analyser la musique. Si la transcription manque d’informations, dis-le au lieu d’inventer. N’invente aucune statistique et ne promets pas de viralité."
};

export async function POST(request: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Le service IA n'est pas configuré. La clé GROQ_API_KEY doit être ajoutée dans Vercel." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const task = body?.task as Task;
    const language = body?.language === "en" ? "English" : "French";
    const input = body?.input;
    if (!["script", "ideas", "coach", "video"].includes(task) || !input || typeof input !== "object") {
      return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
    }

    const userContent = JSON.stringify(input);
    if (userContent.length > 6000) {
      return NextResponse.json({ error: "La demande est trop longue. Raccourcis les informations et réessaie." }, { status: 413 });
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [
          { role: "system", content: instructions[task] + " Réponds uniquement en " + language + ". Sois clair, utile et adapté à un créateur débutant." },
          { role: "user", content: userContent }
        ],
        temperature: 0.7,
        max_completion_tokens: task === "script" ? 1400 : task === "ideas" ? 1200 : task === "video" ? 1200 : 1000
      }),
      signal: AbortSignal.timeout(50000)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof data?.error?.message === "string" ? data.error.message : "Le fournisseur IA n'a pas pu traiter la demande.";
      const status = response.status === 429 ? 429 : response.status >= 500 ? 502 : response.status;
      return NextResponse.json({ error: message }, { status });
    }

    const result = data?.choices?.[0]?.message?.content;
    if (typeof result !== "string" || !result.trim()) {
      return NextResponse.json({ error: "L'IA n'a pas renvoyé de réponse. Réessaie." }, { status: 502 });
    }
    return NextResponse.json({ text: result.trim(), model: "openai/gpt-oss-20b" });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "La réponse IA prend trop de temps. Réessaie dans un instant."
      : "Impossible de contacter le service IA. Vérifie ta connexion puis réessaie.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
