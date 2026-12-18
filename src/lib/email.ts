/**
 * Branded InfoPype emails (sent through Resend in production).
 * Email clients don't show SVG, so the logo is set in styled text.
 */
const ORANGE = '#F26A1B'
const INK = '#17120E'

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const adminURL = () => (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '')

export function brandedEmail(opts: {
  heading: string
  paragraphs: string[]
  button?: { label: string; url: string }
  footnote?: string
  /** Small line under the card. Defaults to the staff-email wording. */
  footer?: string
}) {
  const p = opts.paragraphs
    .map((t) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3d342d">${esc(t)}</p>`)
    .join('')
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${esc(opts.button.url)}" style="display:inline-block;background:${ORANGE};color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:8px">${esc(opts.button.label)}</a></p>
       <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#8a7f75">If the button doesn't work, copy this link into your browser:<br><span style="color:${INK};word-break:break-all">${esc(opts.button.url)}</span></p>`
    : ''
  const foot = opts.footnote
    ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#8a7f75">${esc(opts.footnote)}</p>`
    : ''
  return `<!doctype html><html><body style="margin:0;padding:0;background:#FAF7F3;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF7F3;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E9E3DC;border-radius:14px">
<tr><td style="padding:28px 32px 8px;border-top:4px solid ${ORANGE};border-radius:14px 14px 0 0">
<span style="display:inline-block;width:30px;height:30px;line-height:30px;border-radius:50%;background:${ORANGE};color:#fff;text-align:center;font:italic 700 18px Georgia,serif;vertical-align:middle">i</span>
<span style="font-size:22px;font-weight:800;color:${INK};vertical-align:middle;margin-left:6px">Info<span style="color:${ORANGE}">Pype</span></span>
</td></tr>
<tr><td style="padding:16px 32px 32px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${INK}">${esc(opts.heading)}</h1>
${p}${button}${foot}
</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;color:#8a7f75">${esc(opts.footer ?? 'InfoPype Newsroom · This is an automatic message from the admin.')}</p>
</td></tr></table></body></html>`
}
