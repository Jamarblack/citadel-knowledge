import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { amount, studentId, studentName, purpose, email } = await req.json()
    const EMBEDLY_API_KEY = Deno.env.get('EMBEDLY_SECRET_KEY') ?? '';
    
    // The exact Org ID Embedly Support provided to you
    const ORG_ID = "d547533a-4d0d-11f1-869b-02789e000022";

    // ==========================================
    // STEP 1: Auto-Fetch the Prefix Mapping ID
    // ==========================================
    const prefixRes = await fetch(`https://checkout-staging.embedly.ng/api/v1/checkout-wallet/prefix-mappings?organizationId=${ORG_ID}`, {
      headers: { 'x-api-key': EMBEDLY_API_KEY }
    });
    const prefixData = await prefixRes.json();

    // Safely dig through their JSON response to find the ID
    let mappingId = "";
    if (Array.isArray(prefixData)) mappingId = prefixData[0]?.id;
    else if (Array.isArray(prefixData.data)) mappingId = prefixData.data[0]?.id;
    else if (prefixData.data?.id) mappingId = prefixData.data.id;
    else mappingId = prefixData.id;

    // If the bank structure is weird, smuggle it back to the screen so we can read it!
    if (!mappingId) {
        return new Response(JSON.stringify({
            embedlyStatus: 400,
            embedlyData: { error: "Could not extract mapping ID", rawBankData: prefixData }
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 })
    }

    // ==========================================
    // STEP 2: Create the Checkout Wallet
    // ==========================================
    const payload = {
      organizationId: ORG_ID,
      expectedAmount: amount,
      organizationPrefixMappingId: mappingId, // The ID we just auto-fetched!
      expiryDurationMinutes: 45,
      // We keep these extra details so the Webhook knows who is paying
      customerEmail: email || "may.jamarblack05@gmail.com",
      customerName: studentName,
      transactionReference: `CIS-${Date.now()}-${String(studentId).substring(0,5)}`,
      description: purpose,
      redirectUrl: " https://www.citadelofknowledgeinternationalschool-college.com/"
    };

    const EMBEDLY_URL = 'https://checkout-staging.embedly.ng/api/v1/checkout-wallet'; 
    
    const response = await fetch(EMBEDLY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': EMBEDLY_API_KEY
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();
    let data;
    try {
        data = JSON.parse(responseText);
    } catch (e) {
        data = { error: "Invalid JSON from Bank", rawResponse: responseText.substring(0, 100) };
    }

    // Return the response to React
    return new Response(JSON.stringify({
        embedlyStatus: response.status,
        embedlyData: data
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200, 
    })

  } catch (error) {
    return new Response(JSON.stringify({ embedlyStatus: 500, embedlyData: { error: error.message } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  }
})