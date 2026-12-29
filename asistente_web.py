#!/usr/bin/env python3
# Asistente local de primer arranque limitado a 127.0.0.1.
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
from pathlib import Path
from html import escape
import json, secrets, sys, webbrowser, threading, smtplib, ssl, re, ipaddress, socket
from email.message import EmailMessage
from configurar_inicial import preparar_configuracion
from ubicacion_respaldos import validar_destino, seleccionar_carpeta_nativa, predeterminado

ROOT=Path(__file__).resolve().parent
TOKEN=secrets.token_urlsafe(32)
PORT=0
SMTP_TESTED=False
MAX_BODY=16384
LOGO=(ROOT/'frontend/src/assets/logo-hospital.png').read_bytes()

STYLE='''
*{box-sizing:border-box}body{margin:0;background:linear-gradient(135deg,#071f43,#11618f);color:#172e4a;font-family:system-ui,-apple-system,Segoe UI,sans-serif;min-height:100vh;display:grid;place-items:center;padding:25px}
.shell{width:min(950px,100%);display:grid;grid-template-columns:minmax(250px,.8fr) 1.2fr;background:white;border-radius:24px;overflow:hidden;box-shadow:0 24px 65px #04102c77}
.brand{background:linear-gradient(160deg,#0a3e72,#0c76a1);padding:45px 34px;color:white}.brand img{width:105px;height:105px;object-fit:contain;background:white;border-radius:24px;padding:10px}.brand h1{font-size:29px;line-height:1.2}.brand p{line-height:1.6;color:#d8f0ff}
.content{padding:34px}.steps{display:flex;gap:8px;margin-bottom:24px}.steps span{height:5px;flex:1;border-radius:3px;background:#dbe7f5}.steps span:first-child{background:#0877ba}
label{display:block;font-weight:650;font-size:13px;margin:12px 0 6px}input{width:100%;border:1px solid #b9cce0;padding:12px 14px;border-radius:10px;font-size:15px;min-height:46px}input:focus{outline:3px solid #b7e2fa;border-color:#0a74ba}.row{display:grid;grid-template-columns:1fr 1fr;gap:13px}.backup-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.backup-row input{flex:1;min-width:180px}.backup-row button{margin-top:0;min-height:46px;white-space:nowrap}
button{background:#0967a9;color:white;border:0;border-radius:11px;padding:13px 18px;font-weight:700;cursor:pointer;margin-top:18px}button:disabled{opacity:.6;cursor:wait}.secondary{background:#e7f0fa;color:#1c4975;margin-right:10px}.note{background:#edf6fc;border:1px solid #c8e3f2;padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.5;margin-top:17px}.error{color:#9f1239;background:#fff1f2;border:1px solid #fecdd3}.ok{color:#166534;background:#f0fdf4;border:1px solid #bbf7d0}#status{white-space:pre-wrap}.muted{color:#64748b;font-size:13px}.hidden{display:none}.field-hint{font-size:12px;color:#64748b;margin-top:4px}
@media(max-width:750px){.shell{grid-template-columns:1fr}.brand{padding:22px}.brand img{width:68px;height:68px}.brand h1{font-size:22px}.content{padding:22px}.row{grid-template-columns:1fr}}
'''
HTML='''<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Configuración inicial | HSL Hostería</title><link rel="icon" href="/logo.png"><style>'''+STYLE+'''</style></head><body><main class="shell"><section class="brand"><img src="/logo.png" alt="Logotipo original Hospital San Lorenzo"><h1>HSL Hostería</h1><p>Asistente de instalación inicial</p><p>Configurá la cuenta principal, el acceso en la red del hospital y el correo de recuperación sin editar archivos.</p><div class="note" style="background:#ffffff12;color:white;border-color:#ffffff33">Este asistente solo se abre en esta computadora y se desactiva después de guardar la configuración.</div></section><section class="content"><div class="steps"><span></span><span></span><span></span><span></span></div><h2>Preparar instalación nueva</h2><p class="muted">MySQL y las claves de sesión se generan automáticamente.</p><form id="setup" autocomplete="off"><div class="row"><div><label for="nombre">Nombre del administrador</label><input id="nombre" maxlength="120" required autocomplete="name"></div><div><label for="email">Correo del administrador</label><input id="email" type="email" maxlength="180" required autocomplete="off"></div></div><div class="row"><div><label for="password">Contraseña (12 caracteres o más)</label><input id="password" type="password" minlength="12" required autocomplete="new-password"></div><div><label for="confirm">Confirmar contraseña</label><input id="confirm" type="password" minlength="12" required autocomplete="new-password"></div></div><label for="app_url">Dirección para abrir el sistema en la red</label><input id="app_url" placeholder="http://192.168.1.50:8081" required><p class="field-hint">Usá la IP fija de la computadora que ejecuta Docker. La conexión HTTP es solo provisional; para uso institucional configurá HTTPS y un certificado confiable.</p><h3>Ubicación de los respaldos automáticos</h3><label for="backup_dir">Carpeta donde se guardarán en este equipo</label><div class="backup-row"><input id="backup_dir" placeholder="Carpeta predeterminada fuera del sistema" autocomplete="off"><button type="button" class="secondary" id="pick-backup">Elegir carpeta…</button></div><p class="field-hint">Elegí una carpeta del Mac o Windows donde se ejecuta Docker. Si dejás el campo vacío, se usará HSL_Hosteria_Backups junto a la carpeta del sistema, fuera de Docker. También podrás cambiarla luego desde el equipo servidor.</p><h3>Correo de recuperación · Gmail</h3><div class="row"><div><label for="gmail_user">Cuenta emisora</label><input id="gmail_user" type="email" autocomplete="off" required placeholder="Correo que enviará recuperaciones"></div><div><label for="gmail_pass">Contraseña de aplicación</label><input id="gmail_pass" type="password" autocomplete="off" required placeholder="Contraseña de aplicación de Gmail"></div></div><p class="field-hint">No uses tu contraseña habitual de Gmail. Se verificará SMTP y se enviará un mensaje al correo del administrador.</p><div><button type="button" class="secondary" id="test">Probar correo</button><button type="submit" id="save" disabled>Guardar configuración</button></div></form><div class="note" id="status" role="status" aria-live="polite">Primero probá el correo: la conexión y el envío deben resultar correctos antes de guardar.</div></section></main><script>
const token=__TOKEN__;const $=id=>document.getElementById(id);let tested=false;let testedValues='';
const post=async(path,payload)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Setup-Token':token},body:JSON.stringify(payload)});const body=await r.json();if(!r.ok)throw Error(body.error||'Operación fallida');return body};
const smtp=()=>({gmail_user:$('gmail_user').value.trim(),gmail_pass:$('gmail_pass').value,admin_email:$('email').value.trim()});
function message(msg,kind=''){const el=$('status');el.textContent=msg;el.className='note '+kind}
['gmail_user','gmail_pass','email'].forEach(k=>$(k).addEventListener('input',()=>{tested=false;$('save').disabled=true}));
$('test').onclick=async()=>{const btn=$('test');btn.disabled=true;message('Verificando SMTP y enviando correo de prueba…');try{const input=smtp();await post('/test-mail',input);tested=true;testedValues=JSON.stringify(input);$('save').disabled=false;message('Correo de prueba enviado. Comprobá la bandeja de entrada; ya podés guardar la configuración.','ok')}catch(e){message(e.message,'error')}finally{btn.disabled=false}};
$('pick-backup').onclick=async()=>{const btn=$('pick-backup');btn.disabled=true;message('Abriendo el selector de carpetas de esta computadora…');try{const r=await post('/pick-backup-dir',{});if(r.ruta){$('backup_dir').value=r.ruta;message('Carpeta seleccionada. Se verificará su escritura al guardar.','ok')}else{message('No se seleccionó otra carpeta; podés escribir la ruta o utilizar la predeterminada.')}}catch(e){message('El selector no se pudo abrir. Escribí la ruta absoluta en el campo. '+e.message,'error')}finally{btn.disabled=false}};
$('setup').onsubmit=async(e)=>{e.preventDefault();if(!tested||testedValues!==JSON.stringify(smtp()))return message('Primero verificá el correo nuevamente.','error');if($('password').value!==$('confirm').value)return message('Las contraseñas no coinciden.','error');$('save').disabled=true;try{const r=await post('/finish',{nombre:$('nombre').value,email:$('email').value,password:$('password').value,app_url:$('app_url').value,backup_dir:$('backup_dir').value,...smtp()});message(r.mensaje,'ok');$('setup').classList.add('hidden')}catch(e){message(e.message,'error');$('save').disabled=false}};
</script></body></html>'''

def validate_smtp(user, password, recipient):
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',user) or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',recipient): raise ValueError('Revisá las direcciones de correo.')
    password=''.join(password.split())
    if len(password)<12: raise ValueError('Usá una contraseña de aplicación válida.')
    message=EmailMessage(); message['From']=user;message['To']=recipient; message['Subject']='Prueba de correo | HSL Hostería';message.set_content('Este mensaje verifica el envío de correo desde el asistente inicial de HSL Hostería. No incluye contraseñas.')
    # Tiempo limitado: evita que la prueba bloquee la interfaz indefinidamente.
    with smtplib.SMTP('smtp.gmail.com',587,timeout=15) as server:
        server.ehlo();server.starttls(context=ssl.create_default_context());server.ehlo();server.login(user,password);server.send_message(message)
    return True

def validate_app_url(raw):
    parsed=urlparse(str(raw).strip())
    if parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password or parsed.path not in ('','/') or parsed.query or parsed.fragment:
        raise ValueError('Indicá una URL como http://IP-DEL-SERVIDOR:8081.')
    if parsed.port not in (8081,443): raise ValueError('Usá el puerto 8081 para pruebas en LAN o 443 para HTTPS.')
    host=parsed.hostname
    if host not in ('localhost','127.0.0.1'):
        try:
            addr=ipaddress.ip_address(host)
            if not addr.is_private: raise ValueError('La dirección debe pertenecer a la red local.')
        except ValueError as exc:
            if 'red local' in str(exc): raise
            if not re.fullmatch(r'[a-zA-Z0-9.-]+',host): raise ValueError('Nombre de equipo no válido.')
    return raw.rstrip('/')

class Handler(BaseHTTPRequestHandler):
    def log_message(self,fmt,*args): pass  # jamás registrar contraseñas
    def headers_safes(self,status,mime):
        self.send_response(status);self.send_header('Content-Type',mime);self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY');self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'");self.end_headers()
    def do_GET(self):
        if ROOT.joinpath('.env').exists():self.headers_safes(403,'text/plain');self.wfile.write(b'Ya configurado');return
        if self.path=='/logo.png':self.headers_safes(200,'image/png');self.wfile.write(LOGO);return
        if self.path!='/':self.headers_safes(404,'text/plain');return
        self.headers_safes(200,'text/html; charset=utf-8');self.wfile.write(HTML.replace('__TOKEN__',json.dumps(TOKEN)).encode())
    def do_POST(self):
        global SMTP_TESTED
        if ROOT.joinpath('.env').exists():return self.fail(403,'Instalación ya configurada')
        if self.headers.get('X-Setup-Token')!=TOKEN:return self.fail(403,'Sesión de configuración inválida')
        origin=self.headers.get('Origin')
        if origin and origin != f'http://127.0.0.1:{self.server.server_port}':return self.fail(403,'Origen no permitido')
        try:
            length=int(self.headers.get('Content-Length','0'))
            if length<2 or length>MAX_BODY:return self.fail(413,'Solicitud demasiado grande')
            data=json.loads(self.rfile.read(length));user=str(data.get('gmail_user','')).strip();passw=str(data.get('gmail_pass',''));recipient=str(data.get('admin_email','')).strip()
            if self.path=='/pick-backup-dir':
                try:
                    result=seleccionar_carpeta_nativa()
                except RuntimeError:
                    return self.fail(501,'No fue posible abrir el selector nativo en esta computadora.')
                return self.ok({'ruta':result})
            if self.path=='/test-mail':
                validate_smtp(user,passw,recipient)
                self.server.tested=(user,''.join(passw.split()),recipient)
                return self.ok({'mensaje':'Correo de prueba enviado'})
            if self.path!='/finish':return self.fail(404,'Ruta no encontrada')
            if getattr(self.server,'tested',None)!=(user,''.join(passw.split()),recipient):return self.fail(400,'Probá SMTP con las credenciales y destinatario actuales.')
            if recipient.lower()!=str(data.get('email','')).lower():return self.fail(400,'El correo del administrador y el receptor de prueba deben coincidir.')
            app_url=validate_app_url(data.get('app_url',''))
            if any(c in user+passw+app_url for c in '\r\n') or any(c in user+passw for c in '='):raise ValueError('Valores con caracteres no permitidos')
            ruta_backup=validar_destino(data.get('backup_dir',''),ROOT,crear=True)
            preparar_configuracion(data.get('nombre',''),str(data.get('email','')).strip().lower(),data.get('password',''),raiz=ROOT,backup_dir=ruta_backup)
            env=ROOT/'.env'
            # Actualizar configuración con escritura atómica; el archivo permanece solo lectura para el usuario.
            txt=env.read_text();updates={'GMAIL_USER':user,'GMAIL_PASS':''.join(passw.split()),'APP_URL':app_url}
            for key,value in updates.items():txt=re.sub(r'^'+key+r'=.*$',lambda _:key+'='+value,txt,flags=re.M)
            tmp=ROOT/'.env.tmp';tmp.write_text(txt,encoding='utf-8');tmp.chmod(0o600);tmp.replace(env)
            self.ok({'mensaje':'Configuración guardada. Regresá al iniciador para construir e iniciar el sistema. El asistente se cerrará.'})
            threading.Thread(target=self.server.shutdown,daemon=True).start()
        except Exception as exc:
            if isinstance(exc,ValueError): detail=str(exc)
            elif isinstance(exc,(smtplib.SMTPException, OSError)): detail='No se pudo autenticar o enviar el correo. Revisá la contraseña de aplicación, Gmail y la conectividad del servidor.'
            else: detail='No fue posible completar la operación; verificá los datos y volvé a intentar.'
            self.fail(400,detail)
    def ok(self,data):self.headers_safes(200,'application/json');self.wfile.write(json.dumps(data).encode())
    def fail(self,status,error):self.headers_safes(status,'application/json');self.wfile.write(json.dumps({'error':error}).encode())

def main():
    if (ROOT/'.env').exists():print('Instalación ya configurada.');return 0
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.tested=None
    url=f'http://127.0.0.1:{server.server_port}/'
    print('Asistente local abierto en:',url,flush=True)
    webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:return 1
    finally:server.server_close()
    return 0 if (ROOT/'.env').exists() else 1
if __name__=='__main__':sys.exit(main())
