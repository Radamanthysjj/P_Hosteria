#!/usr/bin/env python3
"""Asistente local de primer arranque. Python 3 estándar, sin dependencias."""
from pathlib import Path
import getpass
import os
import re
import secrets
import sys
import json
from ubicacion_respaldos import validar_destino, valor_env, seleccionar_carpeta_nativa

RAIZ = Path(__file__).resolve().parent
ENV = RAIZ / '.env'
BOOT = RAIZ / 'setup' / 'bootstrap_admin.json'

def verificar_password(p):
    return (len(p) >= 12 and len(p) <= 128 and any(c.islower() for c in p)
            and any(c.isupper() for c in p) and any(c.isdigit() for c in p)
            and any(not c.isalnum() for c in p))

def preparar_configuracion(nombre, email, password, *, raiz=RAIZ, backup_dir=None):
    raiz = Path(raiz)
    env = raiz / '.env'
    boot = raiz / 'setup' / 'bootstrap_admin.json'
    if env.exists():
        raise FileExistsError('Ya existe .env. No se alteró su configuración.')
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        raise ValueError('Correo electrónico no válido.')
    if len(nombre.strip()) < 2 or any(x in nombre for x in '\r\n'):
        raise ValueError('Nombre no válido.')
    if not verificar_password(password):
        raise ValueError('La contraseña no cumple los requisitos de seguridad.')
    if boot.exists():
        raise FileExistsError('Ya hay una configuración inicial pendiente; no se sobrescribió.')
    # Verificar ubicación de respaldos antes de crear credenciales o .env.
    destino = validar_destino(backup_dir, raiz, crear=True)
    (raiz / 'setup').mkdir(exist_ok=True)
    # Credenciales y contraseñas aleatorias; no imprimir ni incluir en el ZIP.
    valores = {
        'MYSQL_ROOT_PASSWORD': secrets.token_urlsafe(36),
        'MYSQL_DATABASE': 'hsl_hosteria',
        'MYSQL_USER': 'hsl_app',
        'MYSQL_PASSWORD': secrets.token_urlsafe(36),
        'JWT_SECRET': secrets.token_urlsafe(64),
        'GMAIL_USER': '', 'GMAIL_PASS': '',
        'APP_URL': 'http://localhost:8081',
        'HSL_BACKUP_DIR': valor_env(destino),
        'SOLICITUD_APROBADOR_USUARIO_ID': '1',
    }
    env_text = ''.join(f'{k}={v}\n' for k, v in valores.items())
    boot_text = json.dumps({'nombre': nombre.strip(), 'email': email.lower(), 'password': password}, ensure_ascii=False)
    # Archivo temporal: cuenta admin se crea en backend y el archivo es eliminado al hacerlo.
    try:
        for archivo, contenido in ((boot, boot_text), (env, env_text)):
            fd = os.open(str(archivo), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                f.write(contenido)
    except Exception:
        # No borrar archivos preexistentes: esta función nunca los sobrescribe.
        if boot.exists() and not env.exists():
            boot.unlink()
        raise
    return env

def main():
    print('\n' + '='*65)
    print(' HSL HOSTERÍA — ASISTENTE DE CONFIGURACIÓN INICIAL')
    print('='*65)
    if ENV.exists():
        print('La instalación ya está configurada (.env existe).')
        print('Para preservar sus datos NO se generarán nuevas contraseñas.')
        return 0
    print('Nueva instalación: base MySQL independiente, sin movimientos anteriores.')
    print('Se generarán automáticamente contraseñas de base de datos y secreto JWT.')
    print('Solo definís los datos de tu propia cuenta administradora.\n')
    try:
        nombre = input('Nombre del administrador: ').strip()
        email = input('Correo del administrador: ').strip().lower()
        print('Contraseña: al menos 12 caracteres, mayúscula, minúscula, número y símbolo.')
        password = getpass.getpass('Elegí la contraseña del administrador: ')
        confirmation = getpass.getpass('Confirmá la contraseña: ')
        if password != confirmation:
            raise ValueError('Las contraseñas no coinciden.')
        print('Carpeta de respaldos (fuera de Docker):')
        try:
            ruta = seleccionar_carpeta_nativa()
        except RuntimeError as exc:
            print(exc)
            ruta = None
        if not ruta:
            ruta = input('Ruta absoluta o ENTER para usar la carpeta predeterminada: ').strip()
        preparar_configuracion(nombre, email, password, backup_dir=ruta)
    except (ValueError, FileExistsError, EOFError, KeyboardInterrupt) as exc:
        print(f'Configuración cancelada: {exc}')
        return 1
    print('\nConfiguración generada. La cuenta se creará al iniciar el backend.')
    print('Las contraseñas no se muestran ni se agregan al paquete distribuible.')
    print('El correo opcional de recuperación podrá configurarse después.')
    return 0

if __name__ == '__main__':
    sys.exit(main())
