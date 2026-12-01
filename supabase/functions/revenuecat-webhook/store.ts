// ============================================================================
// revenuecat-webhook — the database writes. Each Premium write is ONE
// conditional UPDATE, so the check and the change can't be split by another
// event; credits go through RPCs that lock and write in one transaction.
// ============================================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import type { Store } from './logic.ts';

/** These errors end up in the function logs, so ids are removed: when the
 *  request itself fails, the message has the URL, with the user id in it. */
function failed(write: string, message: string): Error {
  const uuid = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;
  return new Error(`${write}: ${message.replace(uuid, '<id>')}`);
}

export function supabaseStore(admin: SupabaseClient): Store {
  return {
    async grantPremium(uid, source, replaces) {
      const { error } = await admin
        .from('profile')
        .update({ subscription_tier: 'premium', premium_source: source })
        .eq('id', uid)
        .or(`subscription_tier.neq.premium,premium_source.in.(${replaces.join(',')})`);
      if (error) throw failed('grant', error.message);
    },

    async revokePremium(uid, revokes) {
      // Back to the column default: a later Studio grant that only flips the
      // tier is then 'manual', and a late EXPIRATION can't take it away.
      const { error } = await admin
        .from('profile')
        .update({ subscription_tier: 'free', premium_source: 'manual' })
        .eq('id', uid)
        .in('premium_source', [...revokes]);
      if (error) throw failed('revoke', error.message);
    },

    async addCredits({ uid, transaction, credits, sandbox }) {
      const { data, error } = await admin.rpc('ai_credit_purchase', {
        p_user: uid,
        p_transaction: transaction,
        p_credits: credits,
        p_sandbox: sandbox,
      });
      if (error) throw failed('credit', error.message);
      return String(data);
    },

    async refundCredits({ uid, transaction, sandbox }) {
      const { data, error } = await admin.rpc('ai_credit_purchase_refund', {
        p_user: uid,
        p_transaction: transaction,
        p_sandbox: sandbox,
      });
      if (error) throw failed('refund', error.message);
      return String(data);
    },
  };
}
