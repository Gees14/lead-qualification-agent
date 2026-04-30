# Lead Qualification Agent

An agentic pipeline that receives an inbound lead, verifies the email, enriches company data, scores the lead with Claude, sends a personalized follow-up if qualified, and saves everything to Airtable.

## Architecture

```
POST /webhook → Claude (agentic loop)
                 ├── verify_email     → Hunter.io
                 ├── enrich_lead      → Apollo.io
                 ├── send_followup    → Gmail API   (score ≥ 70 only)
                 └── save_to_airtable → Airtable
```

Claude autonomously decides the order and whether to send an email based on the enriched data and score.

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in all API keys
```

### 3. Gmail OAuth2 setup (one-time)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project → Enable **Gmail API**
3. Create OAuth 2.0 credentials (Desktop app type)
4. Go to [OAuth Playground](https://developers.google.com/oauthplayground/)
5. Settings → check "Use your own OAuth credentials", enter your client ID/secret
6. Authorize `https://mail.google.com/`
7. Exchange for refresh token — paste it into `.env`

### 4. Airtable setup

1. Create a base with a table called `Leads`
2. Add these fields: Name, Email, Company, Score (Number), Reasoning (Long text), Email Sent (Checkbox), Qualified At (Date), Title, Industry, Company Size, Technologies
3. Get your Base ID from the API docs URL: `https://airtable.com/appXXXX/...`

### 5. Run

```bash
npm start
```

### 6. Test

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{"name": "Jane Smith", "email": "jane@acme.io", "company": "Acme Corp"}'
```

## API

| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | /webhook | `{name, email, company}` | Submit a lead for qualification |
| GET | /health | — | Health check |

## Scoring Logic

| Signal | Impact |
|--------|--------|
| Email invalid | Heavy penalty |
| Company 10–500 employees | Positive |
| Tech/SaaS/Fintech industry | Positive |
| Director+ seniority | Bonus |
| Disposable email | Strong penalty |
| No enrichment data found | Moderate penalty |

Score ≥ 70 triggers the follow-up email.

## Skills Demonstrated

- Anthropic Claude tool use (agentic loop with multiple tool calls)
- OAuth2 Gmail integration
- Third-party API orchestration (Hunter, Apollo, Airtable)
- Express.js webhook server
- Graceful degradation when API keys are missing
