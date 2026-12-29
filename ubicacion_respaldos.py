#!/usr/bin/env python3
"""Selección local de la carpeta externa de respaldos (Mac/Windows).

Nunca se expone este selector a la API accesible desde otros dispositivos.
La ruta solo se guarda en .env del anfitrión; dentro de Docker se monta /app/backups.
"""
from pathlib import Path
import os
import platform
import subprocess
import tempfile


def predeterminado(raiz):
    return (Path(raiz).resolve().parent / 'HSL_Hosteria_Backups').resolve()


def validar_destino(raw, raiz, *, crear=False):
    texto = str(raw or '').strip()
    if not texto:
        carpeta = predeterminado(raiz)
    else:
        if any(c in texto for c in ('\x00', '\r', '\n', '$', '`', "'", '"')):
            raise ValueError('La ruta contiene caracteres que Docker Compose no puede utilizar de forma segura.')
        carpeta = Path(texto).expanduser()
        if not carpeta.is_absolute():
            raise ValueError('Seleccioná una ruta absoluta en el Mac o Windows, no una ruta relativa.')
        carpeta = carpeta.resolve()
    raiz = Path(raiz).resolve()
    if carpeta == raiz or raiz in carpeta.parents:
        raise ValueError('La carpeta de respaldos debe quedar FUERA de la instalación del sistema.')
    if crear:
        try:
            carpeta.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=str(carpeta), prefix='.hsl-escritura-', delete=True):
                pass
        except OSError as exc:
            raise ValueError('No se puede escribir en esa carpeta. Revisá permisos, disco conectado y espacio.') from exc
    elif carpeta.exists() and not carpeta.is_dir():
        raise ValueError('La ubicación seleccionada es un archivo, no una carpeta.')
    return carpeta


def valor_env(ruta):
    # Las comillas simples son literales en dotenv de Docker Compose, sin expansión.
    # Se rechazan las comillas/apóstrofes arriba; Windows usa barras normales.
    valor = Path(ruta).as_posix()
    return "'" + valor + "'"


def seleccionar_carpeta_nativa():
    """Abre el selector del sistema operativo local. Retorna None al cancelar.

    Un navegador remoto NO puede abrir el selector del servidor anfitrión.
    """
    sistema = platform.system()
    if sistema == 'Darwin':
        cmd = ['osascript', '-e', 'POSIX path of (choose folder with prompt "Elegí la carpeta para respaldos de HSL Hostería")']
    elif sistema == 'Windows':
        script = (
            'Add-Type -AssemblyName System.Windows.Forms; '
            '$f=New-Object System.Windows.Forms.FolderBrowserDialog; '
            '$f.Description="Elegí dónde guardar los respaldos de HSL Hostería"; '
            'if($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){Write-Output $f.SelectedPath}'
        )
        cmd = ['powershell.exe', '-NoProfile', '-STA', '-Command', script]
    else:
        raise RuntimeError('El selector gráfico solo está disponible en Mac y Windows. Podés escribir la ruta manualmente.')
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=240, check=False)
    except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError('No fue posible abrir el selector de carpetas. Usá el campo de ruta manual.') from exc
    if result.returncode != 0 or not result.stdout.strip():
        return None
    return result.stdout.strip()


def ruta_actual(raiz):
    env = Path(raiz)/'.env'
    if env.exists():
        for linea in env.read_text(encoding='utf-8').splitlines():
            if linea.startswith('HSL_BACKUP_DIR='):
                raw=linea.split('=', 1)[1].strip().strip("'\"")
                if raw:
                    return str(Path(raw).expanduser())
    return str(predeterminado(raiz))


def cambiar_configuracion(raiz, ruta):
    """Modifica solamente HSL_BACKUP_DIR sin regenerar credenciales.

    No mueve ni borra los respaldos de la carpeta anterior.
    """
    raiz = Path(raiz).resolve()
    env = raiz/'.env'
    if not env.is_file():
        raise ValueError('Primero completá la instalación inicial: todavía no existe el archivo .env.')
    destino = validar_destino(ruta, raiz, crear=True)
    anterior = env.read_text(encoding='utf-8')
    lineas = anterior.splitlines(keepends=True)
    linea_destino = 'HSL_BACKUP_DIR=' + valor_env(destino) + '\n'
    encontrado = False
    resultado = []
    for linea in lineas:
        if linea.startswith('HSL_BACKUP_DIR='):
            if not encontrado:
                resultado.append(linea_destino)
                encontrado = True
        else:
            resultado.append(linea)
    if not encontrado:
        resultado.append(('' if not resultado or resultado[-1].endswith('\n') else '\n') + linea_destino)
    nuevo = ''.join(resultado)
    tmp = raiz/'.env.backup-location.tmp'
    try:
        fd=os.open(str(tmp), os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(nuevo)
        os.replace(tmp, env)
    finally:
        if tmp.exists():
            tmp.unlink()
    return destino
