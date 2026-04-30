const Airtable = require('airtable');

// Saves a qualified lead record to an Airtable base
async function saveToAirtable(leadData) {
  const apiKey = process.env.AIRTABLE_API_KEY;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_TABLE_NAME || 'Leads';

  if (!apiKey || !baseId) {
    console.warn('[airtable] AIRTABLE_API_KEY or AIRTABLE_BASE_ID not set, skipping save');
    return { success: false, reason: 'Airtable credentials not configured' };
  }

  const base = new Airtable({ apiKey }).base(baseId);

  const fields = {
    Name: leadData.name,
    Email: leadData.email,
    Company: leadData.company,
    Score: leadData.score,
    Reasoning: leadData.reasoning,
    'Email Sent': leadData.email_sent,
    'Qualified At': new Date().toISOString(),
    // Flatten key enrichment fields if present
    ...(leadData.enrichment_data && {
      Title: leadData.enrichment_data.title,
      Industry: leadData.enrichment_data.industry,
      'Company Size': leadData.enrichment_data.company_size
        ? String(leadData.enrichment_data.company_size)
        : null,
      Technologies: (leadData.enrichment_data.technologies || []).join(', '),
    }),
  };

  // Remove undefined fields — Airtable rejects them
  Object.keys(fields).forEach((k) => fields[k] === undefined && delete fields[k]);

  try {
    const record = await base(tableName).create(fields);
    console.log(`[airtable] Record created: ${record.id}`);
    return { success: true, record_id: record.id };
  } catch (err) {
    const message = err.message || 'Unknown Airtable error';
    console.error('[airtable] Create error:', message);
    return { success: false, error: message };
  }
}

module.exports = { saveToAirtable };
