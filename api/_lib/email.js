// Welcome email, sent once right after someone joins the waitlist.
// Uses Resend's HTTP API (no SDK). Configure with RESEND_API_KEY and WELCOME_FROM; without them
// the waitlist still works and simply skips the email.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Builds the welcome email. `siteUrl` is the public site; `code` is the member's private code. */
export function welcomeEmail({ firstName, siteUrl, code }) {
  const hi = firstName ? `Welcome, ${firstName}.` : 'Welcome.';
  const site = siteUrl.replace(/\/$/, '');
  const leaveUrl = `${site}/?leave=${encodeURIComponent(code)}`;

  const subject = 'You’re on the list. Welcome to ASCEND.';

  const text = [
    hi,
    '',
    'You’re on the ASCEND waitlist. Your transformation starts soon.',
    '',
    'ASCEND isn’t open yet. The app is in its final stretch, and waitlist members get in first. When your invite is ready, we’ll email you the link to download ASCEND and set up your character.',
    '',
    'Until then, start where you are: pick one habit and do it today. Day one counts.',
    '',
    `See what’s coming: ${site}`,
    '',
    '— The ASCEND team',
    '',
    `You’re getting this because you joined the waitlist at ${site.replace(/^https?:\/\//, '')}. Don’t want these emails? Leave the waitlist: ${leaveUrl}`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#0A0A0A;">
<div style="display:none;max-height:0;overflow:hidden;">You’re in. Your transformation starts soon.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0A0A;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111111;border:1px solid #222222;">
<tr><td style="padding:28px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:4px;color:#EDEDEA;">
<img src="${esc(site)}/assets/img/email-logo.png" width="56" height="56" alt="ASCEND" style="display:inline-block;vertical-align:middle;border:0;margin-right:10px;">
<span style="vertical-align:middle;">ASCEND</span></td></tr>
<tr><td style="padding:28px 32px 0 32px;font-family:'Arial Narrow',Arial,Helvetica,sans-serif;font-size:40px;line-height:40px;font-weight:bold;text-transform:uppercase;color:#EDEDEA;">You’re on the list.</td></tr>
<tr><td style="padding:20px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#B9B9B4;">
<p style="margin:0 0 16px 0;color:#EDEDEA;">${esc(hi)}</p>
<p style="margin:0 0 16px 0;">ASCEND isn’t open yet. The app is in its final stretch, and waitlist members get in first. When your invite is ready, we’ll email you the link to download ASCEND and set up your character.</p>
<p style="margin:0 0 24px 0;">Until then, start where you are: pick one habit and do it today. Day one counts.</p>
</td></tr>
<tr><td style="padding:0 32px 32px 32px;">
<a href="${esc(site)}" style="display:inline-block;background:#EDEDEA;color:#0A0A0A;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:16px 26px;">See what’s coming</a>
</td></tr>
<tr><td style="padding:0 32px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#EDEDEA;border-top:1px solid #222222;padding-top:24px;">— The ASCEND team</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:20px 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#5A5A56;">
You’re getting this because you joined the waitlist at ${esc(site.replace(/^https?:\/\//, ''))}. Don’t want these emails? <a href="${esc(leaveUrl)}" style="color:#8C8C87;">Leave the waitlist</a>.
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { subject, text, html, leaveUrl };
}

/** Resend sender. Returns null when not configured. */
export function resendMailer({ apiKey, from, siteUrl, log = console }) {
  if (!apiKey || !from || !siteUrl) return null;
  return async ({ email, firstName, code }) => {
    const msg = welcomeEmail({ firstName, siteUrl, code });
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [email], subject: msg.subject, html: msg.html, text: msg.text,
        headers: { 'List-Unsubscribe': `<${msg.leaveUrl}>` },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      log.error(`Welcome email failed: ${res.status} ${body.slice(0, 200)}`);
      return false;
    }
    return true;
  };
}
