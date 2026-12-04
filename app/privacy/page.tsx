import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Politique de confidentialité | Viral Analyzer AI",
  description: "Informations sur les données traitées par Viral Analyzer AI.",
};

const updated = "4 décembre 2026";

export default function PrivacyPage() {
  return (
    <main style={{maxWidth:860,margin:"0 auto",padding:"48px 22px 80px",color:"#f7f7ff",lineHeight:1.75}}>
      <a href="/" style={{color:"#c6aaff",textDecoration:"none"}}>← Retour à Viral Analyzer AI</a>
      <p style={{color:"#c6aaff",fontWeight:700,letterSpacing:1.5,fontSize:12,marginTop:32}}>DOCUMENT JURIDIQUE · MIS À JOUR LE {updated.toUpperCase()}</p>
      <h1 style={{fontSize:"clamp(32px,6vw,48px)",lineHeight:1.1}}>Politique de confidentialité</h1>
      <p>Cette politique explique quelles informations Viral Analyzer AI traite lorsque vous utilisez le site et ses outils d'analyse de contenus. Contact : <a href="mailto:aly6268.com@gmail.com" style={{color:"#c6aaff"}}>aly6268.com@gmail.com</a>.</p>

      <h2>1. Fonctionnement actuel du service</h2>
      <p>Viral Analyzer AI est un outil d'aide à la création et à l'analyse de vidéos courtes. Le flux de connexion TikTok est en cours de configuration et n'est pas encore activé pour les utilisateurs. Lorsqu'il sera activé et autorisé par TikTok, il demandera le consentement pour les portées user.info.basic et video.list. Il pourra traiter les informations de profil de base et les vidéos publiques autorisées par TikTok, mais ne donne pas accès aux statistiques privées non prévues par les portées approuvées. Les diagnostics saisis manuellement restent disponibles indépendamment de cette intégration.</p>

      <h2>2. Informations traitées</h2>
      <ul>
        <li><strong>Fichiers vidéo :</strong> lorsque vous sélectionnez une vidéo, le navigateur lit localement certaines caractéristiques (durée, dimensions, images échantillonnées et indicateurs visuels). Le fichier vidéo complet n'est pas envoyé à notre serveur pour cette inspection locale.</li>
        <li><strong>Audio et transcription :</strong> si vous demandez la transcription automatique, l'application extrait une piste audio du fichier et l'envoie à notre serveur, qui la transmet au fournisseur d'IA Groq pour transcription.</li>
        <li><strong>Texte et demandes IA :</strong> les transcriptions, descriptions, objectifs et autres textes que vous soumettez aux fonctions d'analyse, de génération de scripts, d'idées ou de coaching sont transmis à Groq afin de produire une réponse. Des mesures techniques non directement identifiantes peuvent accompagner une demande d'analyse vidéo.</li>
        <li><strong>Historique :</strong> les dix dernières analyses peuvent être conservées dans le stockage local de votre navigateur (localStorage) sur votre appareil.</li>
        <li><strong>Données techniques :</strong> l'hébergeur du site peut traiter des données techniques nécessaires à la sécurité, au fonctionnement et au diagnostic du service, comme l'adresse IP, les informations du navigateur et les journaux de requêtes.</li>
      </ul>

      <h2>3. Connexion TikTok et sécurité des jetons</h2>
      <p>Si la connexion TikTok est activée, les jetons d'accès et de renouvellement nécessaires à l'API sont chiffrés avant leur enregistrement dans un schéma privé de Supabase. Ils sont traités uniquement côté serveur et ne sont pas exposés au navigateur. La connexion ne sera possible qu'après configuration des identifiants serveur et validation des autorisations requises par TikTok.</p>

      <h2>4. Prestataires</h2>
      <p>Le site est hébergé par Vercel. Les fonctions d'intelligence artificielle utilisent l'API Groq. Les données envoyées à ces prestataires sont soumises à leurs propres conditions et politiques de confidentialité. Consultez leurs politiques avant d'envoyer des informations personnelles ou confidentielles. Nous ne contrôlons pas leurs pratiques indépendantes de traitement.</p>

      <h2>4. Finalités</h2>
      <p>Les informations sont utilisées pour fournir les fonctions demandées, générer des analyses et contenus, maintenir la sécurité du site, corriger les erreurs et améliorer le service. Nous ne vendons pas vos données personnelles.</p>

      <h2>5. Conservation et contrôle</h2>
      <p>L'historique local reste dans le navigateur utilisé et peut être supprimé en effaçant les données du site dans les réglages du navigateur. Les textes et fichiers audio transmis à Groq sont traités selon les conditions de ce prestataire. Les journaux techniques sont conservés selon les paramètres de l'hébergeur. Nous ne promettons pas une durée de conservation fixe pour les systèmes de prestataires tiers.</p>

      <h2>6. Sécurité</h2>
      <p>Nous mettons en place des mesures raisonnables pour protéger le service. Aucun service en ligne ne peut toutefois garantir une sécurité absolue. N'envoyez pas de mots de passe, de secrets, de documents sensibles ou de données concernant d'autres personnes sans leur autorisation.</p>

      <h2>7. Enfants et âge minimum</h2>
      <p>Le service n'est pas destiné aux personnes qui n'ont pas l'âge minimum requis par les lois applicables ou par les conditions des prestataires utilisés. Si vous pensez qu'un enfant nous a transmis des données personnelles de manière inappropriée, contactez-nous afin que nous puissions examiner la demande.</p>

      <h2>8. Vos demandes</h2>
      <p>Pour toute question ou demande relative à vos données, écrivez à <a href="mailto:aly6268.com@gmail.com" style={{color:"#c6aaff"}}>aly6268.com@gmail.com</a>. Décrivez votre demande sans transmettre de mot de passe ni de clé secrète. Nous pourrons demander des informations raisonnables pour vérifier qu'une demande vous concerne.</p>

      <h2>9. Modifications</h2>
      <p>Cette politique pourra être mise à jour si les fonctionnalités, les prestataires ou les obligations légales évoluent. La date de mise à jour sera modifiée en haut de cette page.</p>
    </main>
  );
}
