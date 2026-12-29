const nodemailer = require('nodemailer')

const PLACEHOLDER_USER = 'tucorreo@gmail.com'
const PLACEHOLDER_PASS = 'xxxx xxxx xxxx xxxx'

function getConfig() {
  const user = String(process.env.GMAIL_USER || '').trim()
  // Google suele mostrar la contraseña de aplicación agrupada con espacios.
  // Nodemailer necesita el valor continuo.
  const pass = String(process.env.GMAIL_PASS || '').replace(/\s+/g, '').trim()

  if (!user || !pass) {
    return { ok: false, error: 'GMAIL_USER o GMAIL_PASS no están definidos en el .env' }
  }
  if (user === PLACEHOLDER_USER || process.env.GMAIL_PASS === PLACEHOLDER_PASS) {
    return { ok: false, error: 'El .env todavía contiene valores de ejemplo para Gmail.' }
  }
  if (!/^\S+@\S+\.\S+$/.test(user)) {
    return { ok: false, error: 'GMAIL_USER no tiene un formato de correo válido.' }
  }
  return { ok: true, user, pass }
}

function crearTransporter() {
  const cfg = getConfig()
  if (!cfg.ok) return { transporter: null, cfg }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  })
  return { transporter, cfg }
}

// Comprueba conexión y autenticación SMTP. No envía mensajes.
async function verificarConexion() {
  const { transporter, cfg } = crearTransporter()
  if (!cfg.ok) return { ok: false, error: cfg.error }
  try {
    await transporter.verify()
    return { ok: true, error: null, cuenta: cfg.user }
  } catch (e) {
    return { ok: false, error: traducirError(e) }
  } finally {
    transporter?.close?.()
  }
}

function traducirError(e) {
  const msg = String(e?.message || e || 'Error desconocido')
  const code = String(e?.code || '')
  const responseCode = e?.responseCode

  if (responseCode === 535 || /Invalid login|Username and Password not accepted/i.test(msg)) {
    return 'Gmail rechazó las credenciales. Verifica que la cuenta tenga verificación en dos pasos y usa una contraseña de aplicación vigente, no la contraseña normal de Gmail.'
  }
  if (code === 'ETIMEDOUT' || /timeout/i.test(msg)) {
    return 'No se pudo conectar con Gmail dentro del tiempo esperado. Revisa la conexión a Internet, firewall o restricciones de red del servidor.'
  }
  if (code === 'ECONNECTION' || code === 'ECONNREFUSED') {
    return 'No fue posible establecer conexión con el servidor SMTP de Gmail.'
  }
  return msg
}

async function enviarCorreo({ para, asunto, html }) {
  const { transporter, cfg } = crearTransporter()
  if (!cfg.ok) {
    console.warn('⚠', cfg.error)
    return { enviado: false, error: cfg.error }
  }
  try {
    const info = await transporter.sendMail({
      from: `"Sistema Hospital" <${cfg.user}>`,
      to: para,
      subject: asunto,
      html,
    })
    return { enviado: true, error: null, messageId: info.messageId || null }
  } catch (e) {
    const error = traducirError(e)
    console.error('ERROR al enviar correo:', error)
    return { enviado: false, error }
  } finally {
    transporter?.close?.()
  }
}

module.exports = { enviarCorreo, verificarConexion }
