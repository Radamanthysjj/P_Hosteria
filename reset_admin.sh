#!/bin/bash
# Resetea la contraseña del admin a Admin123! y desbloquea la cuenta
docker exec hospital_backend node << 'JSEOF'
const db=require('./src/config/db');
const bcrypt=require('bcrypt');
async function run(){
  const hash = await bcrypt.hash('Admin123!',10);
  await db.query("UPDATE usuarios SET password_hash=?, activo=TRUE WHERE email='andinojony@gmail.com'",[hash]);
  await db.query("DELETE FROM login_intentos WHERE email='andinojony@gmail.com'");
  console.log('✓ Contraseña restablecida a: Admin123!');
  console.log('✓ Cuenta desbloqueada');
  process.exit(0);
}
run().catch(e=>{console.error(e.message);process.exit(1)});
JSEOF
