const { google } = require('googleapis');

// Sends an email via the Gmail API using OAuth2 credentials
// Requires a refresh token obtained via OAuth consent flow (see README)
async function sendEmail(toEmail, toName, subject, body) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    'https://developers.google.com/oauthplayground'
  );

  oauth2Client.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
  });

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

  const fromAddress = process.env.GMAIL_FROM_ADDRESS;

  // RFC 2822 formatted email message
  const rawMessage = [
    `From: ${fromAddress}`,
    `To: "${toName}" <${toEmail}>`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
  ].join('\n');

  // Gmail API requires base64url encoding
  const encodedMessage = Buffer.from(rawMessage)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  try {
    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw: encodedMessage },
    });

    console.log(`[gmail] Email sent to ${toEmail}, message ID: ${response.data.id}`);
    return { success: true, message_id: response.data.id, to: toEmail };
  } catch (err) {
    const message = err.response?.data?.error?.message || err.message;
    console.error('[gmail] Send error:', message);
    return { success: false, error: message };
  }
}

module.exports = { sendEmail };
