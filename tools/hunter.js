const axios = require('axios');

// Verifies email deliverability and domain data using Hunter.io Email Verifier API
async function verifyEmail(email) {
  const apiKey = process.env.HUNTER_API_KEY;

  if (!apiKey) {
    // Graceful degradation in development — treat as unverified
    console.warn('[hunter] HUNTER_API_KEY not set, skipping verification');
    return { status: 'unknown', confidence: 0, reason: 'API key not configured' };
  }

  try {
    const { data } = await axios.get('https://api.hunter.io/v2/email-verifier', {
      params: { email, api_key: apiKey },
      timeout: 10_000,
    });

    const d = data.data;
    return {
      email: d.email,
      status: d.status,           // "valid" | "invalid" | "accept_all" | "unknown"
      score: d.score,             // 0–100 deliverability confidence
      regexp: d.regexp,           // passes format validation
      gibberish: d.gibberish,     // looks like a gibberish address
      disposable: d.disposable,   // throwaway email service
      webmail: d.webmail,         // Gmail, Yahoo, etc.
      mx_records: d.mx_records,   // domain has valid MX records
      smtp_server: d.smtp_server, // SMTP check passed
    };
  } catch (err) {
    const status = err.response?.status;
    const message = err.response?.data?.errors?.[0]?.details || err.message;
    console.error(`[hunter] API error ${status}:`, message);
    return { status: 'error', reason: message };
  }
}

module.exports = { verifyEmail };
