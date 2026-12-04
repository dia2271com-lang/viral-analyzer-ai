"use client";
import { useEffect, useMemo, useState } from "react";

type Lang = "fr" | "en";
type AudioReport = { averageLevel: number; silencePercent: number; };
type HistoryEntry = { id: string; name: string; platform: string; goal: string; duration: number; date: string; variation: number; brightness: number; };
type TikTokData = {
  profile: { display_name?: string; username?: string; avatar_url?: string; bio_description?: string; profile_deep_link?: string; is_verified?: boolean; follower_count?: number; following_count?: number; likes_count?: number; video_count?: number } | null;
  videos: Array<{ id: string; title?: string; video_description?: string; cover_image_url?: string; share_url?: string; embed_link?: string; duration?: number; create_time?: number; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }>;
  fetchedAt: string;
  hasMore: boolean;
};
type VideoReport = {
  audio: AudioReport | null;
  duration: number;
  width: number;
  height: number;
  ratio: string;
  variation: number;
  brightness: number;
  openingVariation: number;
  sampledFrames: number;
  framePreviews: string[];
};

async function inspectAudio(file: File): Promise<AudioReport | null> {
  // Keep decoding bounded for mobile Safari memory limits.
  if (file.size > 25 * 1024 * 1024) return null;
  let audioContext: AudioContext | null = null;
  try {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
    const decoded = await audioContext.decodeAudioData(await file.arrayBuffer());
    if (!decoded.numberOfChannels || !decoded.length) return null;
    const channel = decoded.getChannelData(0);
    const windowSize = 4096;
    let totalSquares = 0;
    let sampleCount = 0;
    let quietWindows = 0;
    let windows = 0;
    for (let start = 0; start < channel.length; start += windowSize) {
      const end = Math.min(start + windowSize, channel.length);
      let squares = 0;
      for (let i = start; i < end; i++) squares += channel[i] * channel[i];
      const rms = Math.sqrt(squares / Math.max(1, end - start));
      totalSquares += squares;
      sampleCount += end - start;
      windows++;
      if (rms < 0.008) quietWindows++;
    }
    const averageLevel = Math.round(Math.min(100, Math.sqrt(totalSquares / Math.max(1, sampleCount)) * 300));
    return { averageLevel, silencePercent: Math.round((quietWindows / Math.max(1, windows)) * 100) };
  } catch {
    return null;
  } finally {
    if (audioContext && audioContext.state !== "closed") await audioContext.close().catch(() => {});
  }
}

async function inspectVideo(file: File): Promise<VideoReport> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("This video format could not be read."));
      video.src = url;
    });
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Video duration could not be read.");
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 54;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Video inspection is not supported by this browser.");
    const sampleCount = Math.min(12, Math.max(5, Math.ceil(duration / 5)));
    const samples = Array.from({ length: sampleCount }, (_, i) => duration < 0.2 ? 0 : (duration - 0.08) * i / (sampleCount - 1));
    let previous: number[] | null = null;
    const differences: number[] = [];
    const brightnesses: number[] = [];
    const framePreviews: string[] = [];
    for (const time of samples) {
      if (time > 0) {
        await new Promise<void>((resolve, reject) => {
          video.onseeked = () => resolve();
          video.onerror = () => reject(new Error("A video frame could not be read."));
          video.currentTime = time;
        });
      } else {
        await new Promise<void>((resolve, reject) => {
          if (video.readyState >= 2) resolve();
          else {
            video.onloadeddata = () => resolve();
            video.onerror = () => reject(new Error("A video frame could not be read."));
          }
        });
      }
      ctx.drawImage(video, 0, 0, 96, 54);
      framePreviews.push(canvas.toDataURL("image/jpeg", 0.58));
      const pixels = ctx.getImageData(0, 0, 96, 54).data;
      const gray: number[] = [];
      let total = 0;
      for (let i = 0; i < pixels.length; i += 16) {
        const value = Math.round(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]);
        gray.push(value);
        total += value;
      }
      brightnesses.push(total / gray.length);
      if (previous) {
        let diff = 0;
        for (let i = 0; i < gray.length; i++) diff += Math.abs(gray[i] - previous[i]);
        differences.push(diff / gray.length);
      }
      previous = gray;
    }
    const variation = differences.length ? Math.round(differences.reduce((a, b) => a + b, 0) / differences.length) : 0;
    const brightness = Math.round(brightnesses.reduce((a, b) => a + b, 0) / brightnesses.length);
    const audio = await inspectAudio(file);
    return {
      audio,
      duration,
      width: video.videoWidth,
      height: video.videoHeight,
      ratio: video.videoWidth > video.videoHeight ? "horizontal" : video.videoWidth === video.videoHeight ? "square" : "vertical",
      variation,
      brightness,
      openingVariation: Math.round(differences.slice(0, 2).reduce((a, b) => a + b, 0) / Math.max(1, differences.slice(0, 2).length)),
      sampledFrames: samples.length,
      framePreviews,
    };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

export default function Home() {
  const [lang, setLang] = useState<Lang>("fr");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [platform, setPlatform] = useState("TikTok");
  const [file, setFile] = useState<File | null>(null);
  const [transcript, setTranscript] = useState("");
  const [goal, setGoal] = useState("Plus de rétention");
  const [report, setReport] = useState<VideoReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profileNiche, setProfileNiche] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileFollowers, setProfileFollowers] = useState("");
  const [profileViews, setProfileViews] = useState("");
  const [profilePosts, setProfilePosts] = useState("3");
  const [profileGoal, setProfileGoal] = useState("Développer mon audience");
  const [profileDone, setProfileDone] = useState(false);
  const [tiktokNotice, setTiktokNotice] = useState("");
  const [tiktokData, setTiktokData] = useState<TikTokData | null>(null);
  const [tiktokDataLoading, setTiktokDataLoading] = useState(false);
  const [tiktokDataError, setTiktokDataError] = useState("");
  const [scriptTopic, setScriptTopic] = useState("");
  const [scriptAudience, setScriptAudience] = useState("");
  const [scriptTone, setScriptTone] = useState("Inspirant");
  const [scriptLength, setScriptLength] = useState("30 secondes");
  const [scriptGenerated, setScriptGenerated] = useState("");
  const [ideasNiche, setIdeasNiche] = useState("");
  const [ideasAudience, setIdeasAudience] = useState("");
  const [ideasGoal, setIdeasGoal] = useState("Plus de commentaires");
  const [ideasFormat, setIdeasFormat] = useState("Storytelling");
  const [ideasList, setIdeasList] = useState<string[]>([]);
  const [coachQuestion, setCoachQuestion] = useState("");
  const [coachAnswer, setCoachAnswer] = useState("");
  const [settingsNotice, setSettingsNotice] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [videoAiAnswer, setVideoAiAnswer] = useState("");
  const requestCreatorAI = async (task: "script" | "ideas" | "coach" | "video", input: Record<string, string>) => {
    const response = await fetch("/api/creator-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, input, language: lang })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || (lang === "fr" ? "Le service IA est momentanément indisponible." : "The AI service is temporarily unavailable."));
    if (typeof data.text !== "string" || !data.text.trim()) throw new Error(lang === "fr" ? "L’IA n’a pas renvoyé de contenu." : "The AI returned no content.");
    return data.text.trim();
  };

  const createScript = async () => {
    if (!scriptTopic.trim() || aiBusy) return;
    setAiBusy(true); setAiError(""); setScriptGenerated("");
    try {
      const text = await requestCreatorAI("script", {
        sujet: scriptTopic.trim(), public: scriptAudience.trim() || (lang === "fr" ? "Public général" : "General audience"),
        ton: scriptTone, durée: scriptLength, plateforme: platform,
        consigne: lang === "fr" ? "Respecte exactement le sujet décrit. Ne change pas l’histoire." : "Follow the described topic exactly. Do not change the story."
      });
      setScriptGenerated(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : (lang === "fr" ? "Échec de la génération IA." : "AI generation failed."));
    } finally { setAiBusy(false); }
  };

  const generateIdeas = async () => {
    if (aiBusy) return;
    setAiBusy(true); setAiError(""); setIdeasList([]);
    try {
      const text = await requestCreatorAI("ideas", {
        thème: ideasNiche.trim() || profileNiche.trim() || (lang === "fr" ? "Création de contenu" : "Content creation"),
        public: ideasAudience.trim() || (lang === "fr" ? "Audience générale" : "General audience"),
        objectif: ideasGoal, format: ideasFormat, plateforme: platform
      });
      const chunks: string[] = [];
      for (const line of text.split(String.fromCharCode(10))) {
        const trimmed = line.trim();
        if (trimmed.match(/^[0-9]+[.)]/)) chunks.push(trimmed);
        else if (chunks.length && trimmed) chunks[chunks.length - 1] += String.fromCharCode(10) + trimmed;
      }
      setIdeasList(chunks.length > 1 ? chunks : [text]);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : (lang === "fr" ? "Échec de la génération IA." : "AI generation failed."));
    } finally { setAiBusy(false); }
  };

  const answerCoach = async () => {
    const question = coachQuestion.trim();
    if (!question || aiBusy) return;
    setAiBusy(true); setAiError(""); setCoachAnswer("");
    try {
      const text = await requestCreatorAI("coach", {
        question, niche: profileNiche.trim() || (lang === "fr" ? "Non précisée" : "Not specified"),
        objectif: profileGoal, plateforme: platform
      });
      setCoachAnswer(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : (lang === "fr" ? "Échec de la réponse IA." : "AI response failed."));
    } finally { setAiBusy(false); }
  };
  const analyzeVideoWithAI = async () => {
    if (!transcript.trim() || !report || aiBusy) return;
    setAiBusy(true); setAiError(""); setVideoAiAnswer("");
    try {
      const text = await requestCreatorAI("video", {
        plateforme: platform, objectif: goal,
        transcription: transcript.trim().slice(0, 4500),
        durée: Math.round(report.duration) + " secondes",
        format: report.ratio,
        changementsVisuels: String(report.variation) + "/100",
        luminosité: String(report.brightness) + "/255",
        signalAudio: report.audio ? "Niveau estimé " + report.audio.averageLevel + "/100, périodes calmes " + report.audio.silencePercent + "%" : "Non disponible"
      });
      setVideoAiAnswer(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : (lang === "fr" ? "Échec de l’analyse IA." : "AI analysis failed."));
    } finally { setAiBusy(false); }
  };
  const saveSettings = () => {
    try {
      localStorage.setItem("viral-analyzer-settings-v1", JSON.stringify({ lang, profileName, profileNiche, profileBio, profileFollowers, profileViews, profilePosts, profileGoal }));
      setSettingsNotice(lang === "fr" ? "Préférences enregistrées sur cet appareil." : "Preferences saved on this device.");
    } catch { setSettingsNotice(lang === "fr" ? "Enregistrement impossible sur cet appareil." : "Could not save on this device."); }
  };
  const clearLocalData = () => {
    try {
      ["viral-analyzer-history-v1", "viral-analyzer-settings-v1"].forEach(key => localStorage.removeItem(key));
      setHistory([]); setProfileName(""); setProfileNiche(""); setProfileBio(""); setProfileFollowers(""); setProfileViews(""); setProfilePosts("3"); setProfileGoal("Développer mon audience"); setProfileDone(false); setScriptGenerated(""); setIdeasList([]); setCoachAnswer("");
      setSettingsNotice(lang === "fr" ? "Données locales effacées." : "Local data cleared.");
    } catch { setSettingsNotice(lang === "fr" ? "Impossible d’effacer les données." : "Could not clear data."); }
  };
  useEffect(() => {
    try {
      const prefs = localStorage.getItem("viral-analyzer-settings-v1");
      if (prefs) { const p = JSON.parse(prefs); if (p.lang === "fr" || p.lang === "en") setLang(p.lang); setProfileName(p.profileName || ""); setProfileNiche(p.profileNiche || ""); setProfileBio(p.profileBio || ""); setProfileFollowers(p.profileFollowers || ""); setProfileViews(p.profileViews || ""); setProfilePosts(p.profilePosts || "3"); setProfileGoal(p.profileGoal || "Développer mon audience"); }
      const saved = localStorage.getItem("viral-analyzer-history-v1");
      if (saved) setHistory(JSON.parse(saved) as HistoryEntry[]);
    } catch { setHistory([]); }
  }, []);
  const loadTikTokData = async () => {
    setTiktokDataLoading(true);
    setTiktokDataError("");
    try {
      const response = await fetch("/api/tiktok/data", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || (lang === "fr" ? "Impossible de récupérer les données TikTok." : "Could not load TikTok data."));
      setTiktokData(data as TikTokData);
    } catch (e) {
      setTiktokDataError(e instanceof Error ? e.message : (lang === "fr" ? "Erreur de lecture TikTok." : "TikTok data error."));
    } finally {
      setTiktokDataLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    fetch("/api/tiktok/data", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) {
          if (response.status !== 401 && active) {
            const data = await response.json().catch(() => ({}));
            setTiktokDataError(data.error || "TikTok data is unavailable.");
          }
          return null;
        }
        return response.json();
      })
      .then(data => { if (active && data) setTiktokData(data as TikTokData); })
      .catch(() => {})
      .finally(() => { if (active) setTiktokDataLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("tiktok");
    if (!status) return;
    setActiveTab("profile");
    const messages: Record<string, string> = {
      connected: lang === "fr" ? "Compte TikTok autorisé. Les jetons ont été enregistrés de façon chiffrée." : "TikTok account authorized. Tokens were stored encrypted.",
      setup_required: lang === "fr" ? "La configuration serveur TikTok/Supabase est incomplète." : "TikTok/Supabase server configuration is incomplete.",
      denied: lang === "fr" ? "L’autorisation TikTok a été annulée ou refusée." : "TikTok authorization was cancelled or denied.",
      invalid_state: lang === "fr" ? "Vérification de sécurité échouée. Recommence la connexion." : "Security check failed. Please restart the connection.",
      token_error: lang === "fr" ? "TikTok n’a pas délivré de jetons valides." : "TikTok did not return valid tokens.",
      storage_error: lang === "fr" ? "La connexion TikTok a réussi, mais l’enregistrement sécurisé a échoué." : "TikTok authorization succeeded, but secure storage failed.",
      connection_error: lang === "fr" ? "Impossible de terminer la connexion. Réessaie plus tard." : "Could not complete the connection. Try again later."
    };
    setTiktokNotice(messages[status] || (lang === "fr" ? "État de connexion TikTok inconnu." : "Unknown TikTok connection status."));
    window.history.replaceState({}, "", window.location.pathname);
  }, []);
  const t = useMemo(() => lang === "fr" ? {
    badge: "TON COACH VIDÉO IA", title: "Fais grandir tes vidéos.", sub: "Analyse tes vidéos courtes et découvre comment capter l’attention, garder ton audience et améliorer tes contenus.",
    analyze: "Analyser ma vidéo", platform: "Plateforme", upload: "Importer une vidéo", drop: "Choisis une vidéo depuis ton iPhone ou ton ordinateur", goal: "Mon objectif",
    goals: ["Plus de rétention", "Plus d’interactions", "Améliorer le hook", "Optimiser le montage"], run: "Lancer l’analyse", scanning: "Analyse technique en cours…",
    transcriptTitle: "Dialogues / texte prononcé (facultatif)", transcriptPlaceholder: "Colle ici les paroles de ta vidéo…", transcriptHint: "La transcription automatique est disponible pour les vidéos compatibles de 25 Mo maximum.", speechAnalysis: "Analyse du message", hookMissing: "L’accroche n’est pas clairement identifiable au début du texte. Essaie une question ou une phrase qui suscite la curiosité.", hookPresent: "Une accroche possible est présente au début. Vérifie qu’elle donne envie de connaître la suite.", questionMissing: "Aucune question directe au public détectée. Une question pertinente peut encourager les commentaires.", questionPresent: "Une question au public est présente : assure-toi qu’elle est facile à comprendre.", actionMissing: "Aucun appel à l’action évident détecté. Termine par une invitation précise à commenter, s’abonner ou partager.", actionPresent: "Un appel à l’action semble présent. Garde-le naturel et précis.", textShort: "Le texte est très court. Vérifie que le contexte est suffisant pour comprendre le message.", textLong: "Le texte est dense. Simplifie les phrases et supprime les répétitions." ,
    result: "Analyse vidéo réelle", resultSub: "Mesures calculées directement à partir de ton fichier. Aucun score de vues n’est inventé.",
    duration: "Durée", format: "Format", resolution: "Résolution", variation: "Changements visuels", brightness: "Luminosité moyenne",
    vertical: "Format vertical adapté aux vidéos courtes.", horizontal: "Vidéo horizontale : envisage un recadrage vertical pour les Shorts/Reels/TikTok.", square: "Format carré : vérifie le cadrage dans le fil mobile.",
    short: "Vidéo très courte : assure-toi que l’idée principale arrive immédiatement.", long: "Vidéo longue : pense à relancer l’attention avec des changements de plan et des moments clés.",
    low: "Les images sont plutôt sombres sur les passages échantillonnés.", bright: "Les images sont très lumineuses : vérifie que les détails ne sont pas surexposés.",
    lowChange: "Peu de changements visuels détectés entre les images échantillonnées : vérifie que chaque séquence apporte une information utile.", highChange: "De nombreux changements visuels sont détectés : veille à garder un montage facile à suivre.", opening: "Le début présente peu de mouvement visuel. Vérifie que ton idée ou ton message principal apparaît dès les premières secondes.", audioTitle: "Signal audio", audioUnavailable: "La mesure du son n’est pas prise en charge par ce navigateur. L’analyse vidéo continue normalement.", audioQuiet: "Le niveau sonore moyen est faible : vérifie le volume et la clarté de la piste audio.", audioSilence: "La piste contient de longues périodes de faible niveau sonore. Vérifie que les pauses sont voulues.", audioNote: "Cette mesure évalue le niveau sonore et les périodes calmes. Elle ne reconnaît pas les paroles et ne distingue pas la voix de la musique.", frames: "Images échantillonnées", preview: "Aperçu de plusieurs moments de ta vidéo",
    features: "Tout ce qu’il faut pour progresser", f1: "Analyse du hook", f2: "Rythme & montage", f3: "Conseils personnalisés", f4: "Titres & hashtags",
    note: "L’analyse sémantique IA étudie la transcription : message central, cohérence, accroche, ton, répétitions et pistes d’amélioration.", history: "Mes analyses", empty: "L’historique sera ajouté dans une prochaine étape.", error: "Impossible de lire cette vidéo. Essaie un fichier MP4 ou MOV."
  } : {
    badge: "YOUR AI VIDEO COACH", title: "Make your videos grow.", sub: "Analyze short-form videos and learn how to capture attention, keep viewers watching, and improve your content.",
    analyze: "Analyze my video", platform: "Platform", upload: "Upload a video", drop: "Choose a video from your iPhone or computer", goal: "My goal",
    goals: ["Improve retention", "Get more engagement", "Improve the hook", "Optimize editing"], run: "Start analysis", scanning: "Analyzing video…",
    transcriptTitle: "Dialogue / spoken text (optional)", transcriptPlaceholder: "Paste your video transcript here…", transcriptHint: "Automatic transcription is available for compatible videos up to 25 MB.", speechAnalysis: "Message analysis", hookMissing: "A clear hook was not identified at the start. Try a question or a curiosity-building opening.", hookPresent: "A possible hook appears at the start. Check that it makes viewers want to continue.", questionMissing: "No direct question to the audience was detected. A relevant question may encourage comments.", questionPresent: "A question to the audience is present. Make sure it is easy to understand.", actionMissing: "No clear call to action was detected. End with a specific invitation to comment, follow, or share.", actionPresent: "A call to action seems to be present. Keep it natural and specific.", textShort: "The text is very short. Check that there is enough context to understand the message.", textLong: "The text is dense. Simplify sentences and remove repetition.",
    result: "Real video inspection", resultSub: "Measurements are calculated from your file. No view score is made up.",
    duration: "Duration", format: "Format", resolution: "Resolution", variation: "Visual changes", brightness: "Average brightness",
    vertical: "Vertical format is suitable for short-form platforms.", horizontal: "Horizontal video: consider a vertical crop for Shorts/Reels/TikTok.", square: "Square format: check how it appears in a mobile feed.",
    short: "Very short video: make sure the main idea appears immediately.", long: "Long video: refresh attention with scene changes and key moments.",
    low: "Sampled frames appear rather dark.", bright: "Frames are very bright: check for overexposed details.",
    lowChange: "Few visual changes were detected between sampled frames: check that each scene adds useful information.", highChange: "Many visual changes were detected: keep the edit easy to follow.", opening: "The opening has little visual movement. Make sure your main idea or message appears immediately.", audioTitle: "Audio signal", audioUnavailable: "Audio inspection is unavailable for this file or it is too large for mobile processing.", audioQuiet: "Average audio level is low: check the track volume and clarity.", audioSilence: "The track contains extended low-volume periods. Check whether these pauses are intentional.", audioNote: "These measurements estimate volume level and quiet periods. They do not transcribe speech or distinguish voices from music.", frames: "Sampled frames", preview: "Preview of several moments in your video",
    features: "Everything you need to improve", f1: "Hook analysis", f2: "Pacing & editing", f3: "Personalized advice", f4: "Titles & hashtags",
    note: "AI semantic analysis reviews the transcript: core message, coherence, hook, tone, repetition and improvement opportunities.", history: "My analyses", empty: "History will be added in a later step.", error: "Could not read this video. Try an MP4 or MOV file."
  }, [lang]);
  const extractAudioForTranscription = async (videoFile: File): Promise<File> => {
    if (typeof MediaRecorder === "undefined") {
      throw new Error(lang === "fr" ? "Ton navigateur ne permet pas l’extraction audio automatique. Colle la transcription manuellement." : "Your browser cannot extract audio automatically. Paste the transcript manually.");
    }
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) throw new Error(lang === "fr" ? "L’extraction audio n’est pas disponible sur ce navigateur." : "Audio extraction is unavailable in this browser.");
    const audioContext = new AudioContextClass();
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(videoFile);
    video.preload = "auto";
    video.playsInline = true;
    video.muted = false;
    video.src = objectUrl;
    try {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error(lang === "fr" ? "Impossible de lire cette vidéo sur cet appareil." : "This video cannot be read on this device."));
      });
      if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error(lang === "fr" ? "Durée de vidéo invalide." : "Invalid video duration.");
      if (video.duration > 180) throw new Error(lang === "fr" ? "Pour la transcription automatique sur iPhone, utilise une vidéo de 3 minutes maximum." : "For automatic transcription on iPhone, use a video no longer than 3 minutes.");
      const source = audioContext.createMediaElementSource(video);
      const destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      const preferredType = ["audio/mp4", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = preferredType ? new MediaRecorder(destination.stream, { mimeType: preferredType }) : new MediaRecorder(destination.stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = event => { if (event.data.size > 0) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error(lang === "fr" ? "Échec de la capture audio. Essaie une autre vidéo." : "Audio capture failed. Try another video."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || preferredType || "audio/mp4" }));
      });
      await audioContext.resume();
      recorder.start(1000);
      await video.play();
      await new Promise<void>((resolve, reject) => {
        video.onended = () => resolve();
        video.onerror = () => reject(new Error(lang === "fr" ? "La lecture de la vidéo a échoué." : "Video playback failed."));
      });
      recorder.stop();
      const audioBlob = await finished;
      if (!audioBlob.size) throw new Error(lang === "fr" ? "Aucune piste audio exploitable n’a été trouvée." : "No usable audio track was found.");
      if (audioBlob.size > 25 * 1024 * 1024) throw new Error(lang === "fr" ? "La piste audio extraite dépasse 25 Mo." : "The extracted audio track exceeds 25 MB.");
      const type = (audioBlob.type || "audio/mp4").split(";")[0].trim();
      const extension = type.includes("webm") ? "webm" : "m4a";
      return new File([audioBlob], "viral-analyzer-audio." + extension, { type });
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      if (audioContext.state !== "closed") await audioContext.close().catch(() => {});
    }
  };

  const transcribeVideo = async () => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setTranscribeError(lang === "fr" ? "La vidéo dépasse la limite de 25 Mo." : "The video exceeds the 25 MB limit.");
      return;
    }
    setTranscribing(true);
    setTranscribeError("");
    try {
      const audioFile = await extractAudioForTranscription(file);
      const body = new FormData();
      body.append("file", audioFile, audioFile.name);
      const response = await fetch("/api/transcribe", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Transcription failed.");
      setTranscript(data.text || "");
    } catch (e) {
      setTranscribeError(e instanceof Error ? e.message : (lang === "fr" ? "Échec de la transcription." : "Transcription failed."));
    } finally {
      setTranscribing(false);
    }
  };
  const runAnalysis = async () => {
    if (!file) return;
    setLoading(true); setError(""); setReport(null);
    try {
      const result = await inspectVideo(file);
      setReport(result);
      const entry: HistoryEntry = { id: `${Date.now()}-${file.name}`, name: file.name, platform, goal, duration: result.duration, date: new Date().toISOString(), variation: result.variation, brightness: result.brightness };
      setHistory(previous => {
        const next = [entry, ...previous].slice(0, 10);
        try { localStorage.setItem("viral-analyzer-history-v1", JSON.stringify(next)); } catch {}
        return next;
      });
    }
    catch (e) { setError(e instanceof Error ? e.message : t.error); }
    finally { setLoading(false); }
  };
  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return m + ":" + String(s).padStart(2, "0");
  };
  const speechTips = transcript.trim() ? (() => {
    const normalized = transcript.toLocaleLowerCase();
    const words = normalized.split(/\\s+/).filter(Boolean);
    const hasHook = /\\b(pourquoi|comment|voici|imagine|et si|saviez-vous|attends|écoute|incroyable|why|how|here is|imagine|what if|did you know|wait|listen)\\b/.test(normalized.slice(0, Math.max(180, Math.floor(normalized.length * 0.3))));
    const hasQuestion = /[?？]/.test(transcript);
    const hasAction = /\\b(abonne|abonnez|commente|commentez|partage|partagez|like|follow|subscribe|comment|share|dis-moi|dites-moi)\\b/.test(normalized);
    return [hasHook ? t.hookPresent : t.hookMissing, hasQuestion ? t.questionPresent : t.questionMissing, hasAction ? t.actionPresent : t.actionMissing, words.length < 12 ? t.textShort : words.length > 180 ? t.textLong : ""].filter(Boolean);
  })() : [];
  const tips = report ? [
    report.ratio === "vertical" ? t.vertical : report.ratio === "horizontal" ? t.horizontal : t.square,
    report.duration < 15 ? t.short : report.duration > 60 ? t.long : "",
    report.brightness < 75 ? t.low : report.brightness > 205 ? t.bright : "",
    report.variation < 12 ? t.lowChange : report.variation > 48 ? t.highChange : "",
    report.openingVariation < 10 ? t.opening : "",
    report.audio && report.audio.averageLevel < 8 ? t.audioQuiet : "",
    report.audio && report.audio.silencePercent > 45 ? t.audioSilence : ""
  ].filter(Boolean) : [];
  const menu = [
    { id: "dashboard", fr: "Vue d’ensemble", en: "Dashboard", icon: "▦" },
    { id: "profile", fr: "Analyse de profil", en: "Profile analysis", icon: "◎" },
    { id: "video", fr: "Analyse vidéo", en: "Video analysis", icon: "▷" },
    { id: "ideas", fr: "Idées de contenu", en: "Content ideas", icon: "✳" },
    { id: "scripts", fr: "Générateur de scripts", en: "Script generator", icon: "▤" },
    { id: "coach", fr: "Coach IA", en: "AI coach", icon: "✧" },
    { id: "history", fr: "Mes analyses", en: "My analyses", icon: "◷" },
    { id: "settings", fr: "Paramètres", en: "Settings", icon: "⚙" },
  ];
  const tabTitle = menu.find(item => item.id === activeTab)?.[lang] || menu[0][lang];
  const comingSoon = lang === "fr" ? "Cette fonctionnalité arrive dans une prochaine mise à jour." : "This feature is coming in a future update.";
  return <main className="app-shell">
    <nav className="nav"><a className="brand" href="#" onClick={() => setActiveTab("dashboard")}><span className="logo">V</span> VIRAL<span className="muted">ANALYZER</span><span className="ai">AI</span></a><div className="navright"><span className="status"><i/> AI STUDIO</span><button className="lang" onClick={() => setLang(lang === "fr" ? "en" : "fr")}>{lang === "fr" ? "🇬🇧 EN" : "🇫🇷 FR"}</button></div></nav>
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="side-label">{lang === "fr" ? "ESPACE CRÉATEUR" : "CREATOR SPACE"}</div>
        {menu.map(item => <button key={item.id} className={activeTab === item.id ? "side-link active" : "side-link"} onClick={() => setActiveTab(item.id)}><span>{item.icon}</span>{item[lang]}</button>)}
        <div className="sidebar-bottom"><span className="online-dot"/><span>{lang === "fr" ? "Studio prêt à évoluer" : "Studio ready to grow"}</span></div>
      </aside>
      <div className="main-content">
        {activeTab === "dashboard" && <section className="dashboard-home">
          <div className="welcome-row"><div><div className="eyebrow">{lang === "fr" ? "TON ESPACE DE CRÉATION" : "YOUR CREATOR WORKSPACE"}</div><h1>{lang === "fr" ? "Bienvenue dans ton studio." : "Welcome to your studio."}</h1><p>{lang === "fr" ? "Analyse tes contenus, comprends ton audience et prépare tes prochaines vidéos." : "Analyze your content, understand your audience and plan your next videos."}</p></div><div className="welcome-mark">V<span>AI</span></div></div>
          <div className="dashboard-callout"><div><span className="callout-kicker">{lang === "fr" ? "COMMENCE ICI" : "GET STARTED"}</span><h2>{lang === "fr" ? "Prêt à faire progresser tes vidéos ?" : "Ready to improve your videos?"}</h2><p>{lang === "fr" ? "Importe une vidéo pour obtenir un premier diagnostic technique." : "Upload a video to get your first technical review."}</p></div><button className="primary" onClick={() => setActiveTab("video")}>{lang === "fr" ? "Analyser une vidéo" : "Analyze a video"} <b>↗</b></button></div>
          <div className="dashboard-stats"><article><span>{lang === "fr" ? "ANALYSES ENREGISTRÉES" : "SAVED ANALYSES"}</span><strong>{history.length}</strong><small>{lang === "fr" ? "Sur cet appareil" : "On this device"}</small></article><article><span>{lang === "fr" ? "PLATEFORMES" : "PLATFORMS"}</span><strong>03</strong><small>TikTok · Reels · Shorts</small></article><article><span>{lang === "fr" ? "LANGUES" : "LANGUAGES"}</span><strong>02</strong><small>Français · English</small></article></div>
          <div className="dashboard-section-head"><div><div className="eyebrow">WORKSPACE</div><h2>{lang === "fr" ? "Tous tes outils" : "Your creator tools"}</h2></div></div>
          <div className="tool-grid">{menu.filter(item => item.id !== "dashboard" && item.id !== "settings").map(item => <button key={item.id} className="tool-card" onClick={() => setActiveTab(item.id)}><span className="tool-icon">{item.icon}</span><strong>{item[lang]}</strong><small>{item.id === "video" ? (lang === "fr" ? "Étudie le format, le rythme et le signal audio." : "Review format, pacing and audio signal.") : item.id === "profile" ? (lang === "fr" ? "Prépare l’analyse de ton compte créateur." : "Get ready to review your creator account.") : item.id === "ideas" ? (lang === "fr" ? "Trouve des sujets adaptés à ton audience." : "Find topics suited to your audience.") : item.id === "scripts" ? (lang === "fr" ? "Structure tes prochaines vidéos." : "Structure your next videos.") : item.id === "coach" ? (lang === "fr" ? "Obtiens des conseils pour progresser." : "Get guidance to improve.") : (lang === "fr" ? "Retrouve tes diagnostics précédents." : "Review your previous reports.")}</small><b>↗</b></button>)}</div>
        </section>}
        {activeTab === "profile" && <section className="content-page">
          <div className="eyebrow">PROFILE / 02</div>
          <h1>{lang === "fr" ? "Analyse de ton profil" : "Profile analysis"}</h1>
          <p>{lang === "fr" ? "Connecte ton compte TikTok pour afficher les informations de profil, les statistiques autorisées et tes vidéos publiques." : "Connect your TikTok account to display available profile information, authorized statistics and public videos."}</p>
          {tiktokNotice && <p className="notice">{tiktokNotice}</p>}
          <div className="panel">
            <div className="field">
              <label>{lang === "fr" ? "Connexion TikTok" : "TikTok connection"}</label>
              <a className="primary full" href="/api/auth/tiktok">{lang === "fr" ? "Connecter mon compte TikTok" : "Connect my TikTok account"} ↗</a>
              <small className="fieldhint">{lang === "fr" ? "L’accès est demandé via TikTok. Les jetons sont chiffrés côté serveur ; seules les données autorisées sont affichées." : "Access is requested through TikTok. Tokens are encrypted server-side; only authorized data is displayed."}</small>
            </div>
          </div>
          {(tiktokData || tiktokDataLoading || tiktokDataError) && <div className="panel">
            <div className="resulttop">
              <div><div className="eyebrow">TIKTOK / DISPLAY API</div><h3>{lang === "fr" ? "Données de ton compte" : "Your account data"}</h3></div>
              <button className="secondary" onClick={loadTikTokData} disabled={tiktokDataLoading}>{tiktokDataLoading ? (lang === "fr" ? "Chargement…" : "Loading…") : (lang === "fr" ? "Actualiser" : "Refresh")}</button>
            </div>
            {tiktokDataError && <p className="error">{tiktokDataError}</p>}
            {tiktokData?.profile && <>
              <div className="metrics">
                <div><b>{Number(tiktokData.profile.follower_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "Abonnés" : "Followers"}</span></div>
                <div><b>{Number(tiktokData.profile.likes_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "J'aime reçus" : "Likes received"}</span></div>
                <div><b>{Number(tiktokData.profile.video_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "Vidéos" : "Videos"}</span></div>
              </div>
              <div className="metrics">
                <div><b>{Number(tiktokData.profile.following_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "Abonnements" : "Following"}</span></div>
                <div><b>{tiktokData.profile.is_verified ? "✓" : "—"}</b><span>{lang === "fr" ? "Compte vérifié" : "Verified account"}</span></div>
                <div><b>{tiktokData.videos.length}</b><span>{lang === "fr" ? "Vidéos chargées" : "Videos loaded"}</span></div>
              </div>
              <p><strong>{tiktokData.profile.display_name || tiktokData.profile.username || "TikTok"}</strong>{tiktokData.profile.username ? " · @" + tiktokData.profile.username : ""}</p>
              {tiktokData.profile.bio_description && <p>{tiktokData.profile.bio_description}</p>}
              {tiktokData.profile.profile_deep_link && <a href={tiktokData.profile.profile_deep_link} target="_blank" rel="noreferrer" className="secondary">{lang === "fr" ? "Voir le profil TikTok" : "View TikTok profile"} ↗</a>}
            </>}
            {tiktokData?.videos?.length ? <div className="idea-list">
              {tiktokData.videos.map(video => <article key={video.id}>
                {video.cover_image_url && <img src={video.cover_image_url} alt="" style={{width:"100%",maxWidth:220,borderRadius:12,objectFit:"cover"}} />}
                <b>{video.title || video.video_description || (lang === "fr" ? "Vidéo TikTok" : "TikTok video")}</b>
                <div className="metrics">
                  <div><b>{Number(video.view_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "Vues" : "Views"}</span></div>
                  <div><b>{Number(video.like_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "J'aime" : "Likes"}</span></div>
                  <div><b>{Number(video.comment_count ?? 0).toLocaleString()}</b><span>{lang === "fr" ? "Commentaires" : "Comments"}</span></div>
                </div>
                {video.share_url && <a href={video.share_url} target="_blank" rel="noreferrer" className="secondary">{lang === "fr" ? "Ouvrir la vidéo" : "Open video"} ↗</a>}
              </article>)}
            </div> : tiktokData && <p>{lang === "fr" ? "Aucune vidéo publique n'a été retournée par TikTok." : "TikTok returned no public videos."}</p>}
            {tiktokData?.fetchedAt && <small className="fieldhint">{lang === "fr" ? "Données récupérées le " : "Data fetched at "}{new Date(tiktokData.fetchedAt).toLocaleString(lang === "fr" ? "fr-FR" : "en-US")}</small>}
          </div>}
          <div className="panel">
            <div className="field"><label>{lang === "fr" ? "Nom du compte (facultatif)" : "Account name (optional)"}</label><input value={profileName} onChange={e => setProfileName(e.target.value)} placeholder="@moncompte" /></div>
            <div className="field"><label>{lang === "fr" ? "Plateforme" : "Platform"}</label><select value={platform} onChange={e => setPlatform(e.target.value)}><option>TikTok</option><option>Instagram Reels</option><option>YouTube Shorts</option></select></div>
            <div className="field"><label>{lang === "fr" ? "Thème / niche" : "Topic / niche"}</label><input value={profileNiche} onChange={e => setProfileNiche(e.target.value)} placeholder={lang === "fr" ? "Ex. histoires, éducation, sport…" : "e.g. stories, education, sports…"} /></div>
            <div className="field"><label>{lang === "fr" ? "Bio actuelle" : "Current bio"}</label><textarea className="transcript" rows={3} value={profileBio} onChange={e => setProfileBio(e.target.value)} placeholder={lang === "fr" ? "Présente ce que tu publies et pour qui…" : "Describe what you post and who it is for…"} /></div>
            <div className="metrics">
              <div className="field"><label>{lang === "fr" ? "Abonnés" : "Followers"}</label><input type="number" min="0" value={profileFollowers} onChange={e => setProfileFollowers(e.target.value)} placeholder="1200" /></div>
              <div className="field"><label>{lang === "fr" ? "Vues moyennes par vidéo" : "Average views per video"}</label><input type="number" min="0" value={profileViews} onChange={e => setProfileViews(e.target.value)} placeholder="800" /></div>
              <div className="field"><label>{lang === "fr" ? "Publications par semaine" : "Posts per week"}</label><input type="number" min="0" max="100" value={profilePosts} onChange={e => setProfilePosts(e.target.value)} /></div>
            </div>
            <div className="field"><label>{lang === "fr" ? "Objectif principal" : "Main goal"}</label><select value={profileGoal} onChange={e => setProfileGoal(e.target.value)}><option>{lang === "fr" ? "Développer mon audience" : "Grow my audience"}</option><option>{lang === "fr" ? "Améliorer la régularité" : "Post more consistently"}</option><option>{lang === "fr" ? "Clarifier mon positionnement" : "Clarify my niche"}</option><option>{lang === "fr" ? "Augmenter les vues" : "Improve views"}</option></select></div>
            <button className="primary full" disabled={!profileNiche.trim() || !profileBio.trim()} onClick={() => setProfileDone(true)}>{lang === "fr" ? "Générer mon diagnostic" : "Generate my review"} ↗</button>
          </div>
          {profileDone && <div className="result">
            <div className="eyebrow">{lang === "fr" ? "DIAGNOSTIC DE PROFIL" : "PROFILE REVIEW"}</div>
            <h3>{profileName.trim() || (lang === "fr" ? "Ton compte créateur" : "Your creator account")}</h3>
            <p className="notice">{lang === "fr" ? "Ce diagnostic utilise uniquement les informations que tu as saisies. Il ne représente pas une mesure officielle de la plateforme." : "This review uses only the information you entered. It is not an official platform measurement."}</p>
            <div className="metrics">
              <div><b>{profileFollowers ? Number(profileFollowers).toLocaleString() : "—"}</b><span>{lang === "fr" ? "Abonnés déclarés" : "Followers entered"}</span></div>
              <div><b>{profileViews ? Number(profileViews).toLocaleString() : "—"}</b><span>{lang === "fr" ? "Vues moyennes déclarées" : "Average views entered"}</span></div>
              <div><b>{profilePosts || "0"}</b><span>{lang === "fr" ? "Posts / semaine" : "Posts / week"}</span></div>
            </div>
            <h4>{lang === "fr" ? "Pistes d’amélioration" : "Improvement ideas"}</h4>
            <ul className="tips">
              {!profileBio.trim() || profileBio.trim().length < 45 ? <li>{lang === "fr" ? "Ta bio est courte : précise le type de contenu publié et ce que les visiteurs peuvent attendre." : "Your bio is short: explain what you publish and what visitors can expect."}</li> : <li>{lang === "fr" ? "Ta bio contient déjà des informations : vérifie qu’elle annonce clairement ton thème et ta valeur pour l’audience." : "Your bio contains information: make sure it clearly states your topic and audience value."}</li>}
              {profileNiche.trim().length < 4 ? <li>{lang === "fr" ? "Précise davantage ta niche pour rendre ton positionnement plus reconnaissable." : "Make your niche more specific so your positioning is easier to recognize."}</li> : <li>{lang === "fr" ? "Garde un thème cohérent et décline-le en plusieurs séries de contenus." : "Keep a consistent topic and develop it into recurring content series."}</li>}
              {Number(profilePosts) < 2 ? <li>{lang === "fr" ? "Ton rythme déclaré est faible : choisis un calendrier réaliste que tu peux tenir." : "Your stated posting pace is low: choose a realistic schedule you can maintain."}</li> : <li>{lang === "fr" ? "Ton rythme déclaré permet de tester plusieurs formats et de comparer les résultats." : "Your stated pace gives you room to test formats and compare results."}</li>}
              {profileFollowers && profileViews && Number(profileFollowers) > 0 ? <li>{lang === "fr" ? `Tes vues moyennes représentent environ ${Math.round(Number(profileViews) / Number(profileFollowers) * 100)} % de tes abonnés. Compare cette tendance sur plusieurs vidéos, sans conclure à partir d’un seul chiffre.` : `Your average views are about ${Math.round(Number(profileViews) / Number(profileFollowers) * 100)}% of your follower count. Compare this across several videos rather than relying on one figure.`}</li> : <li>{lang === "fr" ? "Ajoute tes abonnés et tes vues moyennes pour comparer ces deux indicateurs." : "Add your follower count and average views to compare these two indicators."}</li>}
              <li>{lang === "fr" ? `Objectif choisi : ${profileGoal}. Prépare une série de contenus cohérente avec cet objectif.` : `Selected goal: ${profileGoal}. Plan a content series that supports this goal.`}</li>
            </ul>
          </div>}
        </section>}
        {activeTab === "scripts" && <section className="content-page">
          <div className="eyebrow">CREATION / 05</div>
          <h1>{lang === "fr" ? "Générateur de scripts" : "Script generator"}</h1>
          <p>{lang === "fr" ? "Construis un script court avec une accroche, un déroulement clair et une conclusion. Tu gardes le contrôle de ton idée." : "Build a short script with a hook, clear structure and ending. Your idea stays in your hands."}</p>
          <div className="panel">
            <div className="field"><label>{lang === "fr" ? "Sujet de ta vidéo" : "Video topic"}</label><textarea className="transcript" rows={3} value={scriptTopic} onChange={e => { setScriptTopic(e.target.value); setScriptGenerated(""); }} placeholder={lang === "fr" ? "Décris précisément le sujet ou l’histoire que tu veux raconter…" : "Describe the topic or story you want to tell…"} /></div>
            <div className="field"><label>{lang === "fr" ? "Public visé (facultatif)" : "Target audience (optional)"}</label><input value={scriptAudience} onChange={e => setScriptAudience(e.target.value)} placeholder={lang === "fr" ? "Ex. jeunes créateurs débutants" : "e.g. beginner creators"} /></div>
            <div className="metrics">
              <div className="field"><label>{lang === "fr" ? "Ton" : "Tone"}</label><select value={scriptTone} onChange={e => setScriptTone(e.target.value)}><option>Inspirant</option><option>Direct</option><option>Humoristique</option></select></div>
              <div className="field"><label>{lang === "fr" ? "Durée visée" : "Target length"}</label><select value={scriptLength} onChange={e => setScriptLength(e.target.value)}><option>15 secondes</option><option>30 secondes</option><option>60 secondes</option><option>Plus d’une minute</option></select></div>
            </div>
            <button className="primary full" disabled={!scriptTopic.trim() || aiBusy} onClick={createScript}>{aiBusy ? (lang === "fr" ? "L’IA prépare ton script…" : "AI is writing your script…") : (lang === "fr" ? "Créer mon script avec l’IA" : "Create my AI script")} ↗</button>
          </div>
          {aiError && <p className="error">{aiError}</p>}
          {scriptGenerated && <div className="result">
            <div className="resulttop"><div><div className="eyebrow">{lang === "fr" ? "TON SCRIPT" : "YOUR SCRIPT"}</div><h3>{lang === "fr" ? "Prêt à personnaliser" : "Ready to customize"}</h3></div><button className="secondary" onClick={() => { if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(scriptGenerated); }}>{lang === "fr" ? "Copier le script" : "Copy script"}</button></div>
            <pre style={{whiteSpace:"pre-wrap",fontFamily:"inherit",lineHeight:1.7,marginTop:16}}>{scriptGenerated}</pre>
            <small>{lang === "fr" ? "Script généré par IA : relis et adapte le texte à ton histoire avant de filmer." : "AI-generated draft: review and adapt it to your story before filming."}</small>
          </div>}
        </section>}

        {activeTab === "ideas" && <section className="content-page">
          <div className="eyebrow">IDEATION / 04</div><h1>{lang === "fr" ? "Idées de contenu" : "Content ideas"}</h1>
          <p>{lang === "fr" ? "Prépare des angles de vidéos adaptés à ton thème et à ton public. Suggestions générées par IA, sans prétendre suivre les tendances en direct." : "Build video angles for your niche and audience. AI-generated suggestions, not live trend tracking."}</p>
          <div className="panel">
            <div className="field"><label>{lang === "fr" ? "Ton thème / ta niche" : "Your niche / topic"}</label><input value={ideasNiche} onChange={e => setIdeasNiche(e.target.value)} placeholder={lang === "fr" ? "Ex. histoires inspirantes, cuisine, éducation…" : "e.g. inspiring stories, cooking, education…"} /></div>
            <div className="field"><label>{lang === "fr" ? "À qui t’adresses-tu ?" : "Who is your audience?"}</label><input value={ideasAudience} onChange={e => setIdeasAudience(e.target.value)} placeholder={lang === "fr" ? "Ex. jeunes qui aiment les histoires" : "e.g. young people who enjoy stories"} /></div>
            <div className="metrics"><div className="field"><label>Format</label><select value={ideasFormat} onChange={e => setIdeasFormat(e.target.value)}><option>Storytelling</option><option>{lang === "fr" ? "Conseils pratiques" : "Practical tips"}</option></select></div><div className="field"><label>{lang === "fr" ? "Objectif" : "Goal"}</label><select value={ideasGoal} onChange={e => setIdeasGoal(e.target.value)}><option>{lang === "fr" ? "Plus de commentaires" : "More comments"}</option><option>{lang === "fr" ? "Éduquer" : "Educate"}</option><option>{lang === "fr" ? "Inspirer" : "Inspire"}</option><option>{lang === "fr" ? "Présenter un produit" : "Show a product"}</option></select></div></div>
            <button className="primary full" disabled={aiBusy} onClick={generateIdeas}>{aiBusy ? (lang === "fr" ? "Recherche d’idées…" : "Generating ideas…") : (lang === "fr" ? "Générer 6 idées avec l’IA" : "Generate 6 AI ideas")} ↗</button>
          </div>
          {aiError && <p className="error">{aiError}</p>}
          {ideasList.length > 0 && <div className="result"><div className="resulttop"><div><div className="eyebrow">{lang === "fr" ? "PISTES CRÉATIVES" : "CREATIVE PROMPTS"}</div><h3>{lang === "fr" ? "Tes prochaines vidéos" : "Your next videos"}</h3></div><button className="secondary" onClick={() => { if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(ideasList.join("\n\n")); }}>{lang === "fr" ? "Copier les idées" : "Copy ideas"}</button></div><div className="idea-list">{ideasList.map((idea, i) => <article key={i}><b>{lang === "fr" ? "IDÉE" : "IDEA"} 0{i + 1}</b><p>{idea}</p><button className="secondary" onClick={() => { setScriptTopic(idea.split("\n")[0].replace(/^\d+\. /, "")); setActiveTab("scripts"); }}>{lang === "fr" ? "Créer un script avec cette idée" : "Create a script from this idea"} ↗</button></article>)}</div><small>{lang === "fr" ? "Pistes de départ, pas des tendances vérifiées ni des garanties de vues." : "Starting points, not verified trends or view guarantees."}</small></div>}
        </section>}
        {activeTab === "coach" && <section className="content-page">
          <div className="eyebrow">CREATOR SUPPORT / 06</div><h1>{lang === "fr" ? "Coach créateur" : "Creator coach"}</h1>
          <p>{lang === "fr" ? "Pose une question sur tes contenus, ton rythme ou tes accroches. Le coach IA propose un plan guidé." : "Ask about content, consistency or hooks. Get an AI-guided action plan."}</p>
          <div className="panel"><div className="field"><label>{lang === "fr" ? "Ta question" : "Your question"}</label><textarea className="transcript" rows={4} value={coachQuestion} onChange={e => { setCoachQuestion(e.target.value); setCoachAnswer(""); }} placeholder={lang === "fr" ? "Ex. Comment améliorer le début de mes vidéos ?" : "e.g. How can I improve my video openings?"} /></div><button className="primary full" disabled={!coachQuestion.trim() || aiBusy} onClick={answerCoach}>{aiBusy ? (lang === "fr" ? "Le coach réfléchit…" : "Coach is thinking…") : (lang === "fr" ? "Demander au coach IA" : "Ask AI coach")} ↗</button></div>
          {aiError && <p className="error">{aiError}</p>}
          {coachAnswer && <div className="result"><div className="eyebrow">{lang === "fr" ? "PLAN PERSONNALISABLE" : "CUSTOMIZABLE PLAN"}</div><h3>{lang === "fr" ? "Tes prochaines actions" : "Your next actions"}</h3><pre style={{whiteSpace:"pre-wrap",fontFamily:"inherit",lineHeight:1.8}}>{coachAnswer}</pre><small>{lang === "fr" ? "Réponse générée par IA à partir de ta question. Aucun accès à tes comptes sociaux." : "AI-generated guidance based on your question. No access to your social accounts."}</small></div>}
        </section>}
        {activeTab === "settings" && <section className="content-page">
          <div className="eyebrow">PREFERENCES / 08</div><h1>{lang === "fr" ? "Paramètres" : "Settings"}</h1>
          <p>{lang === "fr" ? "Gère la langue et les informations enregistrées sur cet appareil." : "Manage language and information saved on this device."}</p>
          <div className="panel"><div className="field"><label>{lang === "fr" ? "Langue de l’application" : "App language"}</label><select value={lang} onChange={e => { setLang(e.target.value as Lang); setSettingsNotice(""); }}><option value="fr">Français</option><option value="en">English</option></select></div><div className="field"><label>{lang === "fr" ? "Plateforme préférée" : "Preferred platform"}</label><select value={platform} onChange={e => setPlatform(e.target.value)}><option>TikTok</option><option>Instagram Reels</option><option>YouTube Shorts</option></select></div><button className="primary full" onClick={saveSettings}>{lang === "fr" ? "Enregistrer mes préférences" : "Save preferences"} ↗</button>{settingsNotice && <p className="fieldhint">{settingsNotice}</p>}</div>
          <div className="panel settings-danger"><h3>{lang === "fr" ? "Données de cet appareil" : "This device’s data"}</h3><p>{lang === "fr" ? "L’historique et les préférences ne sont pas synchronisés dans le cloud. Effacer les données supprime l’historique et le profil enregistré localement." : "History and preferences are not cloud-synced. Clearing data removes local history and profile preferences."}</p><button className="secondary" onClick={clearLocalData}>{lang === "fr" ? "Effacer mes données locales" : "Clear local data"}</button></div>
        </section>}
        {activeTab === "video" &&     <section id="analyzer" className="workspace"><div className="sectionhead"><div><div className="eyebrow">01 / ANALYSE</div><h2>{t.analyze}</h2></div><span className="tag">BETA</span></div>
      <div className="panel"><div className="field"><label>{t.platform}</label><div className="choices">{["TikTok", "Instagram Reels", "YouTube Shorts"].map(p => <button key={p} onClick={() => setPlatform(p)} className={platform === p ? "selected" : ""}>{p}</button>)}</div></div>
        <div className="field"><label>{t.upload}</label><label className="upload"><input type="file" accept="video/mp4,video/quicktime,video/*" onChange={e => { setFile(e.target.files?.[0] || null); setReport(null); setError(""); }} /><span className="uploadicon">＋</span><strong>{file ? file.name : t.drop}</strong><small>MP4, MOV · Vidéo depuis ton appareil</small></label></div>
        <div className="field"><label>{t.goal}</label><select value={goal} onChange={e => setGoal(e.target.value)}>{t.goals.map(g => <option key={g}>{g}</option>)}</select></div>
        <div className="field"><label>{t.transcriptTitle}</label><textarea className="transcript" rows={5} value={transcript} onChange={e => { setTranscript(e.target.value); setVideoAiAnswer(""); }} placeholder={t.transcriptPlaceholder} /><small className="fieldhint">{t.transcriptHint}</small><button type="button" className="secondary full" disabled={!file || transcribing} onClick={transcribeVideo}>{transcribing ? (lang === "fr" ? "Transcription en cours…" : "Transcribing…") : (lang === "fr" ? "Transcrire automatiquement" : "Transcribe automatically")}</button>{transcribeError && <p className="error">{transcribeError}</p>}</div>
        <button className="primary full" disabled={!file || loading} onClick={runAnalysis}>{loading ? t.scanning : t.run} <b>↗</b></button>
        {error && <p className="error">{error}</p>}
        {report && <div className="result"><div className="resulttop"><div><div className="eyebrow">{t.result}</div><h3>{file?.name}</h3><small>{platform} · {goal}</small></div><span className="tag">LOCAL SCAN</span></div><p className="notice">{t.resultSub}</p>
          <div className="metrics"><div><b>{formatTime(report.duration)}</b><span>{t.duration}</span></div><div><b>{report.width}×{report.height}</b><span>{t.resolution}</span></div><div><b>{report.ratio === "vertical" ? "9:16*" : report.ratio === "horizontal" ? "16:9*" : "1:1*"}</b><span>{t.format}</span></div></div>
          <div className="metrics"><div><b>{report.variation}/100</b><span>{t.variation}</span></div><div><b>{report.brightness}/255</b><span>{t.brightness}</span></div><div><b>{report.duration > 60 ? "> 1 min" : "≤ 1 min"}</b><span>{t.duration}</span></div></div>
          <h4>{lang === "fr" ? "Conseils basés sur les mesures" : "Measurement-based tips"}</h4><ul className="tips">{tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
          {transcript.trim() && <><h4>{t.speechAnalysis}</h4><ul className="tips">{speechTips.map((tip, i) => <li key={`speech-${i}`}>{tip}</li>)}</ul></>}
          {transcript.trim() && <div className="ai-video-review"><button className="primary full" disabled={aiBusy} onClick={analyzeVideoWithAI}>{aiBusy ? (lang === "fr" ? "Analyse IA en cours…" : "AI analysis running…") : (lang === "fr" ? "Analyser le contenu avec l’IA" : "Analyze content with AI")} ↗</button>{aiError && <p className="error">{aiError}</p>}</div>}
          {videoAiAnswer && <div className="result"><div className="eyebrow">{lang === "fr" ? "ANALYSE ÉDITORIALE IA" : "AI CONTENT REVIEW"}</div><h3>{lang === "fr" ? "Diagnostic du message" : "Message diagnosis"}</h3><pre style={{whiteSpace:"pre-wrap",fontFamily:"inherit",lineHeight:1.8}}>{videoAiAnswer}</pre><small>{lang === "fr" ? "Cette analyse porte sur la transcription et les mesures indiquées. L’IA ne visionne pas les images et n’écoute pas la piste audio." : "This review uses the transcript and listed measurements. The AI does not view frames or listen to the audio track."}</small></div>}
          <h4>{t.audioTitle}</h4>
          {report.audio ? <><div className="metrics"><div><b>{report.audio.averageLevel}/100</b><span>{lang === "fr" ? "Niveau moyen estimé" : "Estimated average level"}</span></div><div><b>{report.audio.silencePercent}%</b><span>{lang === "fr" ? "Passages très calmes" : "Very quiet sections"}</span></div></div><small>{t.audioNote}</small></> : <p>{t.audioUnavailable}</p>}
          <h4>{t.frames}</h4><p>{t.preview} · {report.sampledFrames}</p><div className="framepreviews">{report.framePreviews.map((src, i) => <img key={i} src={src} alt={lang === "fr" ? `Image échantillonnée ${i + 1}` : `Sampled frame ${i + 1}`} />)}</div>
          <small>{lang === "fr" ? "Analyse locale : les images sont échantillonnées tout au long de la vidéo. L’analyse sémantique IA utilise la transcription ; l’IA ne visionne pas encore les images." : "Local inspection: frames are sampled throughout the video. AI semantic analysis uses the transcript; the AI does not yet interpret the sampled images."}</small>
          <small>* Les changements visuels sont des estimations calculées à partir des images échantillonnées, pas une mesure exacte du rythme de montage.</small>
        </div>}
      </div><p className="disclaimer">{t.note}</p>
    </section>}
        {activeTab === "history" && <section className="content-page"><div className="eyebrow">ARCHIVES / 07</div><h1>{t.history}</h1><p>{lang === "fr" ? "Retrouve les diagnostics réalisés sur cet appareil." : "Review reports saved on this device."}</p>{history.length === 0 ? <div className="empty-state"><span>◷</span><strong>{lang === "fr" ? "Aucune analyse enregistrée" : "No saved analyses yet"}</strong><small>{lang === "fr" ? "Lance une analyse vidéo pour la retrouver ici." : "Run a video analysis and it will appear here."}</small><button className="primary" onClick={() => setActiveTab("video")}>{lang === "fr" ? "Analyser une vidéo" : "Analyze a video"} ↗</button></div> : <div className="historylist">{history.map(item => <article className="historyitem" key={item.id}><div><strong>{item.name}</strong><small>{item.platform} · {item.goal}</small></div><div><b>{formatTime(item.duration)}</b><small>{new Date(item.date).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US")}</small></div></article>)}</div>}</section>}
        {activeTab !== "dashboard" && activeTab !== "video" && activeTab !== "history" && activeTab !== "profile" && activeTab !== "scripts" && activeTab !== "ideas" && activeTab !== "coach" && activeTab !== "settings" && <section className="content-page"><div className="eyebrow">VIRAL ANALYZER AI / {String(menu.findIndex(item => item.id === activeTab)+1).padStart(2,"0")}</div><h1>{tabTitle}</h1><p>{comingSoon}</p><div className="coming-card"><div className="coming-icon">{menu.find(item => item.id === activeTab)?.icon}</div><h2>{lang === "fr" ? "Un nouvel outil arrive" : "A new tool is on the way"}</h2><p>{activeTab === "profile" ? (lang === "fr" ? "Connexion sécurisée aux comptes et analyse des données disponibles." : "Secure account connection and analysis of available data.") : activeTab === "ideas" ? (lang === "fr" ? "Des idées basées sur ton thème, ton public et tes objectifs." : "Ideas based on your niche, audience and goals.") : activeTab === "scripts" ? (lang === "fr" ? "Des scripts personnalisés avec accroche, déroulement et conclusion." : "Custom scripts with a hook, story and ending.") : activeTab === "coach" ? (lang === "fr" ? "Un accompagnement clair avec des recommandations concrètes." : "Clear guidance with practical recommendations.") : (lang === "fr" ? "Préférences de langue et de compte." : "Language and account preferences.")}</p><span className="coming-badge">{lang === "fr" ? "EN PRÉPARATION" : "COMING SOON"}</span></div></section>}
        <footer><a className="brand" href="#" onClick={() => setActiveTab("dashboard")}><span className="logo">V</span> VIRAL<span className="muted">ANALYZER</span><span className="ai">AI</span></a><span>© 2026 · Built for creators</span><div style={{display:"flex",gap:16,flexWrap:"wrap",fontSize:11}}><a href="/privacy" style={{color:"#c6aaff"}}>{lang === "fr" ? "Confidentialité" : "Privacy"}</a><a href="/terms" style={{color:"#c6aaff"}}>{lang === "fr" ? "Conditions d’utilisation" : "Terms of use"}</a><a href="mailto:aly6268.com@gmail.com" style={{color:"#c6aaff"}}>Contact</a></div></footer>
      </div>
    </div>
  </main>;
}
