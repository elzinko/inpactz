// Webhook Stripe → état de l'abonnement dans la base (fonction Supabase Edge).
// Secrets à définir (supabase secrets set …) : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
// Déploiement : supabase functions deploy stripe-webhook --no-verify-jwt
// Dans Stripe, ajouter l'URL https://<projet>.supabase.co/functions/v1/stripe-webhook avec les événements :
// checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.payment_failed.
import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/** Statut Stripe → statut de l'appli. null : on ne change rien (paiement en cours). */
function statut(s: Stripe.Subscription): string | null {
  if (s.status === "active" || s.status === "trialing") return s.cancel_at_period_end ? "annule" : "actif";
  if (s.status === "past_due" || s.status === "unpaid") return "impaye";
  if (s.status === "canceled" || s.status === "incomplete_expired") return "annule";
  return null;
}
function finPeriode(s: Stripe.Subscription): string | null {
  // Selon la version de l'API, la fin de période est sur l'abonnement ou sur ses lignes.
  // deno-lint-ignore no-explicit-any
  const t = (s as any).current_period_end ?? (s.items?.data?.[0] as any)?.current_period_end;
  return t ? new Date(t * 1000).toISOString() : null;
}
async function entrepriseDe(s: Stripe.Subscription): Promise<string | null> {
  if (s.metadata?.entreprise) return s.metadata.entreprise;
  const { data } = await db.from("abonnements").select("entreprise_id").eq("ref_abonnement", s.id).maybeSingle();
  return data?.entreprise_id ?? null;
}
async function appliquer(entreprise: string, s: Stripe.Subscription) {
  const st = statut(s);
  if (!st) return;
  const { error } = await db.rpc("activer_abonnement", {
    p_entreprise: entreprise, p_statut: st, p_fournisseur: "stripe",
    p_ref_client: typeof s.customer === "string" ? s.customer : s.customer.id,
    p_ref_abonnement: s.id, p_fin_periode: finPeriode(s),
  });
  // Entreprise supprimée entre-temps (suppression du compte) : rien à mettre à jour.
  if (error && /entreprise inconnue/.test(error.message)) return;
  if (error) throw error;
}

Deno.serve(async (req) => {
  let ev: Stripe.Event;
  try {
    ev = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", secret);
  } catch (e) {
    return new Response(`signature invalide : ${(e as Error).message}`, { status: 400 });
  }
  try {
    if (ev.type === "checkout.session.completed") {
      const c = ev.data.object as Stripe.Checkout.Session;
      const entreprise = c.client_reference_id;
      if (entreprise && c.subscription) {
        const s = await stripe.subscriptions.retrieve(typeof c.subscription === "string" ? c.subscription : c.subscription.id);
        // Garde l'entreprise sur l'abonnement pour les événements suivants.
        if (!s.metadata?.entreprise) await stripe.subscriptions.update(s.id, { metadata: { entreprise } });
        await appliquer(entreprise, s);
      }
    } else if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
      const s = ev.data.object as Stripe.Subscription;
      const e = await entrepriseDe(s);
      if (e) await appliquer(e, s);
    } else if (ev.type === "invoice.payment_failed") {
      // deno-lint-ignore no-explicit-any
      const inv = ev.data.object as any;
      const sid = inv.subscription ?? inv.parent?.subscription_details?.subscription;
      if (sid) {
        const s = await stripe.subscriptions.retrieve(typeof sid === "string" ? sid : sid.id);
        const e = await entrepriseDe(s);
        if (e) await appliquer(e, s);
      }
    }
  } catch (e) {
    console.error(e);
    return new Response("erreur", { status: 500 }); // Stripe réessaiera.
  }
  return new Response("ok");
});
