export async function sendMail({ to, subject, text }) {
  const key = process.env.RESEND_API_KEY
  const from = process.env.MAIL_FROM
  const recipients = [...new Set((Array.isArray(to) ? to : [to]).map((item) => String(item || '').trim()).filter(Boolean))]
  if (!recipients.length) return { sent: false, reason: 'No hay un correo de administrador para avisar.' }
  if (!key || !from) return { sent: false, reason: 'Falta RESEND_API_KEY o MAIL_FROM en el servidor.' }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: recipients, subject, text }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    return { sent: false, reason: detail || 'El correo no se pudo enviar.' }
  }
  return { sent: true, reason: '' }
}
