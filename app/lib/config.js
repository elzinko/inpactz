/* Réglages du service. La clé Supabase « publishable » (ou anon) est publique par nature :
   la sécurité vient des règles d'accès (RLS) de la base. */
const CONFIG={
 marque:"Itinerez",
 supabaseUrl:"https://lslqvckxsqxpvslfogis.supabase.co",
 supabaseCle:"sb_publishable_rjT-XMGprEeL0Ir4goMNvw_krDLdQnw",
 // Moteur de routage Valhalla (OpenStreetMap, sans clé). Laisser vide : serveur public FOSSGIS.
 routage:"",
 prix:"9,90 €",
 essaiJours:14,
 // Formules : gratuite jusqu'à chauffeursGratuits, abonnement jusqu'à chauffeursMax (règle appliquée par la base).
 chauffeursGratuits:1,
 chauffeursMax:5,
 // Paiement : prestataire interchangeable, voir lib/facturation.js. Vide : pas de paiement en ligne.
 // Stripe : lienAbonnement = Payment Link de l'abonnement à 9,90 €/mois, lienGestion = lien du portail client.
 paiement:{fournisseur:"stripe",lienAbonnement:"",lienGestion:""},
 // Mesure d'audience et erreurs (PostHog UE), chargée seulement après accord (lib/suivi.js).
 // La clé de projet PostHog est publique par nature (elle ne permet que d'envoyer des événements).
 posthog:{cle:"phc_PWYqwujCAFRrqo59xLHkIaqYiUkv2PVW0fNH0XrWTbM",hote:"https://eu.i.posthog.com"},
 // Fonctions serveur (Supabase Edge Functions) : résiliation, portail de paiement, suppression du compte.
 fonctions:true,
 contact:""
};
