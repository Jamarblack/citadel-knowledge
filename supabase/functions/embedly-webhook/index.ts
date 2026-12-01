import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3"
import crypto from "node:crypto"

serve(async (req) => {
  try {
    // 1. Get the raw text BEFORE parsing to JSON (Required for exact signature matching)
    const rawBody = await req.text();
    const signature = req.headers.get('x-embedly-signature');
    const EMBEDLY_API_KEY = Deno.env.get('EMBEDLY_SECRET_KEY') ?? '';

    // 2. THE SECURITY LOCK: Verify the bank's signature
    if (!signature) {
       console.error("Missing signature!");
       return new Response("Missing signature", { status: 400 });
    }

    // Hash the exact incoming text with your Secret Key using SHA-512
    const hmac = crypto.createHmac('sha512', EMBEDLY_API_KEY);
    hmac.update(rawBody, 'utf8');
    const computedSignature = hmac.digest('hex');

    // If the signatures don't match, someone is trying to fake a payment!
    if (computedSignature !== signature) {
        console.error("HACKER ATTEMPT: Invalid Signature blocked!");
        return new Response("Invalid signature", { status: 401 });
    }

    // 3. Signature is valid! Now we can safely read the data.
    const payload = JSON.parse(rawBody);
    console.log("Verified Webhook from Embedly:", payload);

    // Bypass standard security rules to forcefully write to the database
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const data = payload.data || payload;

    // 4. Extract data using the exact keys from the Embedly documentation!
    const amountPaid = data.TransactionAmount || data.amount;
    const purpose = data.Description || data.description || "Online Payment";
    const studentName = data.SenderName || data.customerName || "Online User";

    const { error } = await supabaseAdmin.from('payments').insert([{
        student_name: studentName,
        amount_paid: amountPaid,
        purpose: purpose,
        payment_method: "Online (Sterling Bank)",
        session: '2025/2026', 
        term: '1st Term', 
        recorded_by: 'Automated System'
    }]);

    if (error) throw error;

    // 5. Send back the exact 200 OK response they requested so they don't retry 4 times!
    return new Response(JSON.stringify({ status: "success", message: "Webhook received and verified" }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    console.error("Webhook Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { 'Content-Type': 'application/json' },
      status: 400,
    });
  }
})