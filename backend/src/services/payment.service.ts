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
    if (!apiKey) {
      console.error('❌ Stripe API key not configured!');
      throw new Error('Stripe not configured');
    }

    console.log('✅ Initializing Stripe...');
    this.stripe = new Stripe(apiKey, { apiVersion: '2023-10-16' });
    return this.stripe;
  }

  static async createCheckoutSession(
    userId: string,
    successUrl: string,
    cancelUrl: string
  ): Promise<{ sessionId: string; url: string }> {
    console.log('💳 Creating checkout for user:', userId);
    console.log('💰 Package:', STANDARD_PACKAGE);
    console.log('🔙 Success URL:', successUrl);
    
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

    console.log('✅ Checkout session created:', session.id);
    console.log('🔗 Checkout URL:', session.url);

    return { sessionId: session.id, url: session.url! };
  }

  static async processWebhook(payload: Buffer, signature: string): Promise<boolean> {
    console.log('🪝 Processing webhook...');
    console.log('📦 Payload size:', payload.length, 'bytes');
    console.log('🔐 Signature present:', !!signature);
    
    const stripe = this.getStripe();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    console.log('🔑 Webhook secret configured:', !!webhookSecret);

    if (!webhookSecret) {
      console.error('❌ STRIPE_WEBHOOK_SECRET not set in environment!');
      console.error('⚠️  Credits will NOT be added without webhook secret');
      console.error('📋 Add it in Render: Environment → STRIPE_WEBHOOK_SECRET');
      return false;
    }

    try {
      console.log('🔐 Verifying webhook signature...');
      const event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
      console.log('✅ Signature verified');
      console.log('📨 Event type:', event.type);

      if (event.type === 'checkout.session.completed') {
        console.log('💳 Checkout completed event!');
        const session = event.data.object as Stripe.Checkout.Session;
        
        console.log('📦 Session metadata:', session.metadata);
        const userId = session.metadata?.user_id;
        const credits = parseInt(session.metadata?.credits || '0');
        const paymentIntentId = session.payment_intent as string;

        console.log('👤 User ID:', userId);
        console.log('💰 Credits to add:', credits);
        console.log('💳 Payment Intent:', paymentIntentId);

        if (!userId || !credits) {
          console.error('❌ Invalid metadata:', session.metadata);
          return false;
        }

        console.log('💰 Adding credits to user...');
        DB.updateUserCredits(userId, credits);
        
        console.log('📝 Recording transaction...');
        DB.addTransaction(userId, paymentIntentId, credits, STANDARD_PACKAGE.priceCents);

        console.log(`✅ SUCCESS! Credited ${credits} to user ${userId}`);
        
        // Verify it worked
        const user = DB.getUser(userId);
        console.log('✅ User now has:', user?.credits, 'credits');
        
        return true;
      } else {
        console.log('ℹ️  Event type not handled:', event.type);
      }

      return false;
    } catch (error: any) {
      console.error('❌ Webhook error:', error.message);
      console.error('Stack:', error.stack);
      return false;
    }
  }
}
