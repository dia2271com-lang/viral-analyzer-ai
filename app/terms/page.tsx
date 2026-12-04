import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Conditions d'utilisation | Viral Analyzer AI",
  description: "Conditions d'utilisation de Viral Analyzer AI.",
};

const updated = "4 décembre 2026";

export default function TermsPage() {
  return (
    <main style={{maxWidth:860,margin:"0 auto",padding:"48px 22px 80px",color:"#f7f7ff",lineHeight:1.75}}>
      <a href="/" style={{color:"#c6aaff",textDecoration:"none"}}>← Retour à Viral Analyzer AI</a>
      <p style={{color:"#c6aaff",fontWeight:700,letterSpacing:1.5,fontSize:12,marginTop:32}}>DOCUMENT JURIDIQUE · MIS À JOUR LE {updated.toUpperCase()}</p>
      <h1 style={{fontSize:"clamp(32px,6vw,48px)",lineHeight:1.1}}>Conditions d'utilisation</h1>
      <p>Les présentes conditions encadrent l'utilisation de Viral Analyzer AI. En utilisant le site, vous acceptez ces conditions. Pour toute question : <a href="mailto:aly6268.com@gmail.com" style={{color:"#c6aaff"}}>aly6268.com@gmail.com</a>.</p>

      <h2>1. Description du service</h2>
      <p>Viral Analyzer AI fournit des outils d'aide à l'analyse de vidéos courtes, à la préparation de scripts, à la génération d'idées et au coaching de création de contenu. Certaines fonctions reposent sur des systèmes automatisés d'intelligence artificielle.</p>

      <h2>2. Fonctionnalités et limites</h2>
      <p>Les résultats sont des suggestions automatisées à vérifier par l'utilisateur. Ils peuvent être incomplets, inexacts ou inadaptés. Une analyse basée sur une transcription ne constitue pas une analyse exhaustive de toutes les images, sons ou réactions du public. Les indicateurs locaux du navigateur sont des mesures techniques approximatives.</p>
      <p>Le service ne garantit ni vues, ni abonnés, ni revenus, ni viralité, ni croissance d'un compte. Il ne représente pas TikTok, Instagram, YouTube ou leurs sociétés affiliées. Le flux de connexion TikTok est en cours de configuration et ne sera disponible qu'après ajout des paramètres serveur et validation des autorisations nécessaires par TikTok. Lorsqu'il sera activé, il pourra utiliser les portées approuvées user.info.basic et video.list pour les informations de profil de base et les vidéos publiques autorisées. Il ne garantit pas l'accès aux statistiques privées.</p>

      <h2>3. Utilisation autorisée</h2>
      <p>Vous devez utiliser le service conformément aux lois applicables, aux droits d'auteur, aux droits à l'image et aux conditions des plateformes concernées. Vous devez disposer des droits ou autorisations nécessaires pour les vidéos, audios, textes et autres contenus que vous soumettez.</p>
      <p>Il est interdit d'utiliser le service pour porter atteinte aux droits d'autrui, diffuser des contenus illégaux, harceler, usurper une identité, contourner les mesures de sécurité ou perturber le fonctionnement du site.</p>

      <h2>4. Intelligence artificielle et prestataires</h2>
      <p>Les fonctions IA peuvent transmettre les textes soumis et, lorsque la transcription automatique est demandée, un fichier audio extrait à des prestataires techniques, notamment Groq. Leur disponibilité, leurs limites et leurs conditions peuvent évoluer. N'envoyez pas d'informations confidentielles ou sensibles.</p>

      <h2>5. Propriété des contenus</h2>
      <p>Vous restez responsable des contenus que vous fournissez et devez détenir les droits nécessaires à leur utilisation. Vous êtes responsable de vérifier les résultats générés avant publication. Les noms et marques de plateformes tierces appartiennent à leurs propriétaires respectifs.</p>

      <h2>6. Disponibilité</h2>
      <p>Le service est fourni selon sa disponibilité. Certaines fonctions peuvent être modifiées, suspendues ou interrompues, notamment en cas de maintenance, de limites techniques ou d'indisponibilité d'un prestataire.</p>

      <h2>7. Responsabilité</h2>
      <p>Dans les limites permises par la loi, Viral Analyzer AI ne garantit pas que les résultats seront exacts ou adaptés à un objectif particulier. L'utilisateur reste responsable de ses décisions éditoriales, de ses publications et de l'utilisation des recommandations. Aucune disposition ne limite les droits qui ne peuvent légalement être exclus.</p>

      <h2>8. Âge et capacité</h2>
      <p>Vous ne devez utiliser le service que si vous remplissez l'âge minimum et les conditions de capacité prévus par les lois applicables et par les conditions des prestataires tiers. Le cas échéant, l'autorisation d'un parent ou représentant légal doit être obtenue conformément à la loi.</p>

      <h2>9. Suspension et modifications</h2>
      <p>Nous pouvons limiter ou suspendre l'accès en cas d'utilisation abusive, de risque pour la sécurité ou d'obligation légale. Ces conditions peuvent être mises à jour ; la date affichée en haut de page indique la dernière révision.</p>

      <h2>10. Contact</h2>
      <p>Pour toute question concernant ces conditions, contactez <a href="mailto:aly6268.com@gmail.com" style={{color:"#c6aaff"}}>aly6268.com@gmail.com</a>.</p>
    </main>
  );
}
