require('dotenv').config();
const express = require('express');
const { qualifyLead } = require('./agent');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Receives a lead via webhook and runs the full qualification pipeline
app.post('/webhook', async (req, res) => {
  const { name, email, company } = req.body;

  if (!name || !email || !company) {
    return res.status(400).json({
      error: 'Missing required fields: name, email, company',
    });
  }

  console.log(`[webhook] New lead received: ${name} <${email}> @ ${company}`);

  try {
    const result = await qualifyLead({ name, email, company });
    res.json(result);
  } catch (err) {
    console.error('[webhook] Pipeline error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.listen(PORT, () => {
  console.log(`Lead qualification agent listening on http://localhost:${PORT}`);
  console.log('POST /webhook  — submit a lead { name, email, company }');
});
