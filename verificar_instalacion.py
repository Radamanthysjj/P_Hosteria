#!/usr/bin/env python3
"""Preflight conservador para instaladores de HSL Hostería.

No modifica secretos, cuentas ni bases de datos. La presencia de .env por sí sola
no valida una configuración: comprueba los campos indispensables y el bootstrap.
"""
from pathlib import Path
import os
import sys

ROOT = Path(__file__).resolve().parent
ENV = ROOT / '.env'
BOOT = ROOT / 'setup' / 'bootstrap_admin.json'
REQUIRED = ('MYSQL_ROOT_PASSWORD', 'MYSQL_DATABASE', 'MYSQL_USER',
            'MYSQL_PASSWORD', 'JWT_SECRET', 'APP_URL', 'GMAIL_USER', 'GMAIL_PASS')


def get_status(root=ROOT):
    root = Path(root)
    env = root / '.env'
    boot = root / 'setup' / 'bootstrap_admin.json'
    if not env.exists():
        if boot.exists():
            return 12, 'Hay una configuración administrativa incompleta, pero falta .env. No se sobrescribirá; restaurá ambos archivos desde una copia segura.'
        return 10, 'Instalación nueva: abrir el asistente de configuración inicial.'
    values = {}
    try:
        for line in env.read_text(encoding='utf-8-sig').splitlines():
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            if '=' not in line:
                return 12, 'El archivo .env contiene una línea inválida. Revisalo sin publicar sus valores.'
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip()
    except (OSError, UnicodeError):
        return 12, 'No se pudo leer .env.'
    missing = [key for key in REQUIRED if not values.get(key)]
    if missing:
        return 12, 'Configuración incompleta: falta(n) ' + ', '.join(missing) + '. No se reemplazarán contraseñas existentes.'
    if boot.exists():
        return 11, 'Configuración inicial guardada; el administrador se creará al iniciar la base nueva. Se conservan las credenciales y el archivo temporal.'
    return 0, 'Configuración existente detectada. Se conservan usuario, contraseña, Gmail y base de datos.'


if __name__ == '__main__':
    result, description = get_status()
    print(description)
    sys.exit(result)
