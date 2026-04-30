const Anthropic = require('@anthropic-ai/sdk');
const { verifyEmail } = require('./tools/hunter');
const { enrichLead } = require('./tools/apollo');
const { sendEmail } = require('./tools/gmail');
const { saveToAirtable } = require('./tools/airtable');

const client = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });

// Tool definitions in Anthropic format — Claude decides which to call and when
const TOOLS = [
  {
    name: 'verify_email',
    description:
      'Verify if an email address is valid and deliverable using Hunter.io. Returns deliverability status, confidence score, and domain info.',
    input_schema: {
      type: 'object',
      properties: {
        email: { type: 'string', description: 'The email address to verify' },
      },
      required: ['email'],
    },
  },
  {
    name: 'enrich_lead',
    description:
      'Enrich lead data using Apollo.io. Returns company size, industry, technologies used, LinkedIn profile, and other firmographic data.',
    input_schema: {
      type: 'object',
      properties: {
        email: { type: 'string', description: 'Lead email address' },
        company: { type: 'string', description: 'Lead company name' },
      },
      required: ['email', 'company'],
    },
  },
  {
    name: 'send_followup_email',
    description:
      'Send a personalized follow-up email to the lead via Gmail. Only call this if the lead score is 70 or above.',
    input_schema: {
      type: 'object',
      properties: {
        to_email: { type: 'string', description: 'Recipient email address' },
        to_name: { type: 'string', description: 'Recipient first name' },
        subject: { type: 'string', description: 'Email subject line' },
        body: { type: 'string', description: 'Full email body in plain text' },
      },
      required: ['to_email', 'to_name', 'subject', 'body'],
    },
  },
  {
    name: 'save_to_airtable',
    description: 'Save the qualified lead record (including score, reasoning, and email status) to Airtable.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string' },
        company: { type: 'string' },
        score: { type: 'number', description: 'Lead score from 1 to 100' },
        reasoning: { type: 'string', description: 'Claude reasoning for the score' },
        email_sent: { type: 'boolean', description: 'Whether a follow-up email was sent' },
        enrichment_data: { type: 'object', description: 'Raw enrichment data from Apollo' },
      },
      required: ['name', 'email', 'company', 'score', 'reasoning', 'email_sent'],
    },
  },
];

// Dispatches tool calls made by Claude to the actual implementation
async function executeTool(toolName, toolInput) {
  switch (toolName) {
    case 'verify_email':
      return verifyEmail(toolInput.email);
    case 'enrich_lead':
      return enrichLead(toolInput.email, toolInput.company);
    case 'send_followup_email':
      return sendEmail(toolInput.to_email, toolInput.to_name, toolInput.subject, toolInput.body);
    case 'save_to_airtable':
      return saveToAirtable(toolInput);
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

// Main agentic loop — runs until Claude returns stop_reason 'end_turn'
async function qualifyLead({ name, email, company }) {
  const systemPrompt = `You are a B2B lead qualification agent. Your job is to evaluate incoming leads and decide if they are worth pursuing.

Follow this exact pipeline:
1. Call verify_email to check if the email is valid.
2. Call enrich_lead to get company and professional details.
3. Based on all collected data, assign a score from 1-100. Consider:
   - Email validity (invalid = strong negative signal)
   - Company size (10-500 employees = ideal range)
   - Industry fit (tech, SaaS, fintech = high value)
   - Job title seniority (decision-maker = bonus points)
   - Technology stack (if they use complementary tools)
4. If score >= 70, call send_followup_email with a personalized, concise email (3 paragraphs max) referencing specific details from the enrichment.
5. Always call save_to_airtable last with the complete result.

Be decisive. Do not ask for clarification. Execute the pipeline autonomously.`;

  const messages = [
    {
      role: 'user',
      content: `Qualify this lead: Name: ${name}, Email: ${email}, Company: ${company}`,
    },
  ];

  let emailSent = false;
  let finalScore = 0;
  let finalReasoning = '';

  console.log('[agent] Starting qualification pipeline...');

  // Agentic loop
  while (true) {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: systemPrompt,
      tools: TOOLS,
      messages,
    });

    console.log(`[agent] Claude stop_reason: ${response.stop_reason}`);

    // Add assistant response to conversation history
    messages.push({ role: 'assistant', content: response.content });

    if (response.stop_reason === 'end_turn') {
      // Extract final text response
      const text = response.content.find((b) => b.type === 'text');
      finalReasoning = text ? text.text : finalReasoning;
      break;
    }

    if (response.stop_reason !== 'tool_use') {
      break;
    }

    // Execute all tool calls in this response
    const toolResults = [];
    for (const block of response.content) {
      if (block.type !== 'tool_use') continue;

      console.log(`[agent] Calling tool: ${block.name}`, block.input);

      let result;
      try {
        result = await executeTool(block.name, block.input);

        // Track side effects
        if (block.name === 'send_followup_email') emailSent = true;
        if (block.name === 'save_to_airtable') finalScore = block.input.score;
      } catch (err) {
        result = { error: err.message };
      }

      console.log(`[agent] Tool ${block.name} result:`, result);

      toolResults.push({
        type: 'tool_result',
        tool_use_id: block.id,
        content: JSON.stringify(result),
      });
    }

    messages.push({ role: 'user', content: toolResults });
  }

  return {
    name,
    email,
    company,
    score: finalScore,
    email_sent: emailSent,
    summary: finalReasoning,
  };
}

module.exports = { qualifyLead };
