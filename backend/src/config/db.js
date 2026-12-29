const mysql = require('mysql2/promise')
const pool  = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     process.env.DB_PORT     || 3306,
  database: process.env.DB_NAME     || 'hospital_limpieza',
  user:     process.env.DB_USER     || 'hospital_user',
  password: process.env.DB_PASSWORD || 'hospital_pass',
  waitForConnections: true,
  connectionLimit: 20,
  charset: 'utf8mb4',
  // Honduras es UTC-6 todo el año.
  timezone: '-06:00'
})

// `timezone` de mysql2 controla la conversión JS<->MySQL, pero las funciones
// SQL NOW()/CURRENT_TIMESTAMP dependen de la zona horaria DE LA SESIÓN MySQL.
// Por eso fijamos también cada conexión física del pool a UTC-6.
const rawPool = pool.pool
if (rawPool && typeof rawPool.on === 'function') {
  rawPool.on('connection', connection => {
    connection.query("SET time_zone = '-06:00'", err => {
      if (err) console.error('✗ No se pudo fijar zona horaria MySQL:', err.message)
    })
  })
}

pool.getConnection()
  .then(async c => {
    try { await c.query("SET time_zone = '-06:00'") } catch (_) {}
    console.log('✓ MySQL conectado · zona horaria -06:00')
    c.release()
  })
  .catch(e => console.error('✗ MySQL:', e.message))
module.exports = pool
