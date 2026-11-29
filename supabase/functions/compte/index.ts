// Actions de compte qui demandent la clé service ou Stripe (fonction Supabase Edge).
//   resilier   : résilie l'abonnement Stripe à la fin de la période payée (sans frais, en un clic)
//   reprendre  : annule la résiliation tant que la période n'est pas finie
//   portail    : ouvre le portail client Stripe (moyen de paiement, factures, résiliation)
//   supprimer_entreprise : propriétaire seulement. Arrête l'abonnement, efface l'entreprise
//                et toutes ses données (fiches, tournées, équipe…), puis le compte du demandeur.
//   supprimer_moi : efface le compte de l'utilisateur (administrateur non propriétaire).
// Secrets : STRIPE_SECRET_KEY (facultatif tant que le paiement n'est pas ouvert).
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
// Déploiement : supabase functions deploy compte --no-verify-jwt (le jeton est vérifié ici).
import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const cleStripe = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const stripe = cleStripe ? new Stripe(cleStripe) : null;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Refus extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

type Abonnement = { entreprise_id: string; offre: string; statut: string; fournisseur: string | null; ref_client: string | null; ref_abonnement: string | null };

function finPeriode(s: Stripe.Subscription): string | null {
  // deno-lint-ignore no-explicit-any
  const t = (s as any).current_period_end ?? (s.items?.data?.[0] as any)?.current_period_end;
  return t ? new Date(t * 1000).toISOString() : null;
}
async function majDepuisStripe(entreprise: string, s: Stripe.Subscription) {
  const actif = s.status === "active" || s.status === "trialing";
  const statut = actif ? (s.cancel_at_period_end ? "annule" : "actif") : s.status === "canceled" ? "annule" : "impaye";
  const { error } = await db.rpc("activer_abonnement", {
    p_entreprise: entreprise, p_statut: statut, p_fournisseur: "stripe",
    p_ref_client: typeof s.customer === "string" ? s.customer : s.customer.id, p_ref_abonnement: s.id, p_fin_periode: finPeriode(s),
  });
  if (error) throw error;
}
function abonnementStripe(a: Abonnement | null) {
  if (!a || a.offre === "offert" || a.fournisseur !== "stripe" || !a.ref_abonnement) throw new Refus("Aucun abonnement payant à gérer.");
  if (!stripe) throw new Refus("Le paiement en ligne n'est pas encore configuré.", 503);
  return a.ref_abonnement;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return rep({ erreur: "Méthode non permise" }, 405);
  try {
    const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u, error: eu } = await db.auth.getUser(jeton);
    if (eu || !u?.user) throw new Refus("Session expirée : reconnectez-vous.", 401);
    const moi = u.user.id;
    const corps = await req.json().catch(() => ({}));
    const action = String(corps.action ?? "");

    const { data: m } = await db.from("membres").select("entreprise_id, role").eq("user_id", moi).maybeSingle();
    const { data: a } = m
      ? await db.from("abonnements").select("*").eq("entreprise_id", m.entreprise_id).maybeSingle()
      : { data: null };

    if (action === "resilier" || action === "reprendre") {
      if (!m) throw new Refus("Aucune entreprise.");
      const sid = abonnementStripe(a as Abonnement);
      const s = await stripe!.subscriptions.update(sid, { cancel_at_period_end: action === "resilier" });
      await majDepuisStripe(m.entreprise_id, s);
      return rep({ ok: true, fin_periode: finPeriode(s) });
    }

    if (action === "portail") {
      if (!m) throw new Refus("Aucune entreprise.");
      if (!a || a.fournisseur !== "stripe" || !a.ref_client) throw new Refus("Aucun abonnement payant à gérer.");
      if (!stripe) throw new Refus("Le paiement en ligne n'est pas encore configuré.", 503);
      const retour = typeof corps.retour === "string" && /^https:\/\//.test(corps.retour) ? corps.retour : undefined;
      const p = await stripe.billingPortal.sessions.create({ customer: a.ref_client, return_url: retour });
      return rep({ url: p.url });
    }

    if (action === "supprimer_entreprise") {
      if (!m) throw new Refus("Aucune entreprise.");
      if (m.role !== "proprietaire") throw new Refus("Seul le propriétaire du compte peut supprimer l'entreprise.", 403);
      const { data: e } = await db.from("entreprises").select("nom").eq("id", m.entreprise_id).single();
      if (String(corps.confirmation ?? "").trim().toLowerCase() !== String(e?.nom ?? "").trim().toLowerCase()) {
        throw new Refus("Tapez exactement le nom de l'entreprise pour confirmer.");
      }
      // Arrête la facturation tout de suite (les factures restent chez Stripe pour la comptabilité).
      if (a && a.offre !== "offert" && a.fournisseur === "stripe" && a.ref_abonnement && stripe) {
        try { await stripe.subscriptions.cancel(a.ref_abonnement); }
        catch (x) { if ((x as { code?: string }).code !== "resource_missing") throw x; }
      }
      const { error: ed } = await db.from("entreprises").delete().eq("id", m.entreprise_id);
      if (ed) throw ed;
      const { error: eu2 } = await db.auth.admin.deleteUser(moi);
      if (eu2) throw eu2;
      return rep({ ok: true });
    }

    if (action === "supprimer_moi") {
      if (m && m.role === "proprietaire") {
        throw new Refus("Vous êtes propriétaire : supprimez l'entreprise, ou demandez à être remplacé avant de partir.", 403);
      }
      const { error } = await db.auth.admin.deleteUser(moi);
      if (error) throw error;
      return rep({ ok: true });
    }

    throw new Refus("Action inconnue.");
  } catch (e) {
    if (e instanceof Refus) return rep({ erreur: e.message }, e.status);
    console.error(e);
    return rep({ erreur: "Erreur du serveur. Réessayez dans un instant." }, 500);
  }
});
