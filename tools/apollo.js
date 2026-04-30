const axios = require('axios');

// Enriches lead data using Apollo.io People Match API
// Docs: https://apolloio.github.io/apollo-api-docs/?shell#people-enrichment
async function enrichLead(email, company) {
  const apiKey = process.env.APOLLO_API_KEY;

  if (!apiKey) {
    console.warn('[apollo] APOLLO_API_KEY not set, returning stub data');
    return {
      name: null,
      title: null,
      company_name: company,
      company_size: null,
      industry: null,
      technologies: [],
      linkedin_url: null,
      note: 'Enrichment skipped — API key not configured',
    };
  }

  try {
    // People match endpoint — finds a person by email + company
    const { data } = await axios.post(
      'https://api.apollo.io/v1/people/match',
      {
        email,
        organization_name: company,
        reveal_personal_emails: false,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'X-Api-Key': apiKey,
        },
        timeout: 15_000,
      }
    );

    const person = data.person || {};
    const org = person.organization || {};

    return {
      name: person.name,
      first_name: person.first_name,
      last_name: person.last_name,
      title: person.title,
      seniority: person.seniority,              // "director" | "vp" | "c_suite" | etc.
      linkedin_url: person.linkedin_url,
      city: person.city,
      country: person.country,
      company_name: org.name || company,
      company_website: org.website_url,
      company_size: org.estimated_num_employees,
      company_founded: org.founded_year,
      industry: org.industry,
      technologies: (org.technology_names || []).slice(0, 15), // top 15 tech tags
      annual_revenue: org.annual_revenue,
      keywords: org.keywords || [],
    };
  } catch (err) {
    const status = err.response?.status;
    const message = err.response?.data?.message || err.message;
    console.error(`[apollo] API error ${status}:`, message);
    return { error: message, company_name: company };
  }
}

module.exports = { enrichLead };
