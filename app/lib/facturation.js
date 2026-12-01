/* Facturation interchangeable.
   L'appli ne parle jamais directement à un prestataire de paiement : elle ouvre une page
   de paiement hébergée (lien d'abonnement) en y passant l'identifiant de l'entreprise.
   Le prestataire prévient ensuite le serveur (webhook) qui appelle la fonction SQL
   activer_abonnement() avec la clé service. Changer de prestataire = changer CONFIG.paiement
   et le petit webhook, sans toucher à l'appli. */
const ADAPTATEURS_PAIEMENT={
 // Stripe Payment Links : client_reference_id revient dans l'événement checkout.session.completed.
 stripe:(lien,c)=>{const u=new URL(lien);u.searchParams.set("client_reference_id",c.entreprise);if(c.email)u.searchParams.set("prefilled_email",c.email);return u},
 // Paddle, Polar, Mollie, Lemon Squeezy… : champ personnalisé générique, à adapter au prestataire retenu.
 paddle:(lien,c)=>{const u=new URL(lien);u.searchParams.set("custom_data[entreprise]",c.entreprise);if(c.email)u.searchParams.set("customer_email",c.email);return u},
 polar:(lien,c)=>{const u=new URL(lien);u.searchParams.set("reference_id",c.entreprise);if(c.email)u.searchParams.set("customer_email",c.email);return u},
 generique:(lien,c)=>{const u=new URL(lien);u.searchParams.set("ref",c.entreprise);if(c.email)u.searchParams.set("email",c.email);return u}
};
const Facturation={
 disponible(){const p=CONFIG.paiement||{};return !!(p.fournisseur&&p.lienAbonnement)},
 lienAbonnement(entreprise,email){const p=CONFIG.paiement,f=ADAPTATEURS_PAIEMENT[p.fournisseur]||ADAPTATEURS_PAIEMENT.generique;return f(p.lienAbonnement,{entreprise,email}).toString()},
 sAbonner(entreprise,email){if(!this.disponible())return false;location.href=this.lienAbonnement(entreprise,email);return true},
 gerer(){const l=(CONFIG.paiement||{}).lienGestion;if(!l)return false;window.open(l,"_blank","noopener");return true},
 /** Texte d'état de l'abonnement pour l'écran Compte. */
 etat(abo,pro){if(!abo)return{titre:"Aucun abonnement",detail:"",cls:"bad"};
  const jours=d=>Math.max(0,Math.ceil((new Date(d)-Date.now())/864e5)),date=d=>new Date(d).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
  if(abo.offre==="offert")return{titre:"Accès offert",detail:"Toutes les fonctions, sans abonnement à payer.",cls:"ok"};
  if(abo.statut==="actif")return{titre:"Abonnement actif",detail:`${CONFIG.prix} par mois${abo.fin_periode?` · prochaine échéance le ${date(abo.fin_periode)}`:""}`,cls:"ok"};
  if(abo.statut==="essai"&&pro)return{titre:"Essai gratuit",detail:`${jours(abo.fin_essai)} jour${jours(abo.fin_essai)>1?"s":""} restant${jours(abo.fin_essai)>1?"s":""}, jusqu'au ${date(abo.fin_essai)}`,cls:"info"};
  if(abo.statut==="annule"&&pro)return{titre:"Abonnement résilié",detail:`Accès jusqu'au ${date(abo.fin_periode)}`,cls:"warn"};
  const g=`Formule gratuite : ${CONFIG.chauffeursGratuits} chauffeur. Abonnez-vous pour passer à ${CONFIG.chauffeursMax} chauffeurs.`;
  if(abo.statut==="impaye")return{titre:"Paiement en attente",detail:`Mettez à jour votre moyen de paiement. En attendant : ${g.charAt(0).toLowerCase()+g.slice(1)}`,cls:"bad"};
  return{titre:"Formule gratuite",detail:`${CONFIG.chauffeursGratuits} chauffeur, sans limite de durée. Abonnez-vous pour passer à ${CONFIG.chauffeursMax} chauffeurs.`,cls:"info"}}
};
