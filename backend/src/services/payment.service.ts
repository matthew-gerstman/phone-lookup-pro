/**
 * Payment Service - Stripe Integration
 */

import Stripe from 'stripe';
import { DB } from '../database';

const STANDARD_PACKAGE = {
  credits: 100,
  priceCents: 99,
};

export class PaymentService {
  private static stripe: Stripe | null = null;

  private static getStripe(): Stripe {
    if (this.stripe) return this.stripe;
    
    const apiKey = process.env.SECRET_STRIPE_SECRET_KEY;
    if (!apiKey) throw new Error('Stripe not configured');

    this.stripe = new Stripe(apiKey, { apiVersion: '2023-10-16' });
    return this.stripe;
  }

  static async createCheckoutSession(
    userId: string,
    successUrl: string,
    cancelUrl: string
  ): Promise<{ sessionId: string; url: string }> {
    const stripe = this.getStripe();

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: '100 Phone Lookups (Debug)',
            description: 'Debug package - 100 lookups for testing',
          },
          unit_amount: STANDARD_PACKAGE.priceCents,
        },
        quantity: 1,
      }],
      mode: 'payment',
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: userId,
      metadata: {
        user_id: userId,
        credits: STANDARD_PACKAGE.credits.toString(),
      },
    });

    return { sessionId: session.id, url: session.url! };
  }

  static async processWebhook(payload: Buffer, signature: string): Promise<boolean> {
    const stripe = this.getStripe();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) return false;

    try {
      const event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        
        const userId = session.metadata?.user_id;
        const credits = parseInt(session.metadata?.credits || '0');

        if (!userId || !credits) return false;

        DB.updateUserCredits(userId, credits);
        DB.addTransaction(userId, session.payment_intent as string, credits, STANDARD_PACKAGE.priceCents);

        console.log(`Credited ${credits} to user ${userId}`);
        return true;
      }

      return false;
    } catch (error: any) {
      console.error('Webhook error:', error.message);
      return false;
    }
  }
}
