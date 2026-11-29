/* Réglages du service. La clé Supabase « publishable » (ou anon) est publique par nature :
   la sécurité vient des règles d'accès (RLS) de la base. */
const CONFIG={
 marque:"Tournée PAV",
 supabaseUrl:"",
 supabaseCle:"",
 // Moteur de routage Valhalla (OpenStreetMap, sans clé). Laisser vide : serveur public FOSSGIS.
 routage:"",
 prix:"9,90 €",
 essaiJours:14,
 // Paiement : prestataire interchangeable, voir lib/facturation.js. Vide : pas de paiement en ligne.
 // Stripe : lienAbonnement = Payment Link de l'abonnement à 9,90 €/mois, lienGestion = lien du portail client.
 paiement:{fournisseur:"stripe",lienAbonnement:"",lienGestion:""},
 contact:""
};
