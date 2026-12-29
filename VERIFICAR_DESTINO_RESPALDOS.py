#!/usr/bin/env python3
"""Preflight: no montar otra carpeta silenciosamente si se desconectó el disco externo."""
from pathlib import Path
import sys
from ubicacion_respaldos import predeterminado, validar_destino, ruta_actual

RAIZ=Path(__file__).resolve().parent

def main():
    env=RAIZ/'.env'
    if not env.exists():
        print('ERROR: Primero completá el asistente de instalación.')
        return 1
    personalizado=any(x.startswith('HSL_BACKUP_DIR=') for x in env.read_text(encoding='utf-8').splitlines())
    raw=ruta_actual(RAIZ) if personalizado else str(predeterminado(RAIZ))
    try:
        p=Path(raw)
        if personalizado and not p.is_dir():
            raise ValueError('La carpeta seleccionada no está disponible. ¿Desconectaste un disco externo?')
        elegido=validar_destino(raw,RAIZ,crear=True)
    except ValueError as exc:
        print('ERROR: Destino de respaldos no disponible:',exc)
        print('Conectá el disco o ejecutá CAMBIAR_CARPETA_RESPALDOS_MAC.command / CAMBIAR_CARPETA_RESPALDOS_WINDOWS.bat.')
        return 1
    print('Respaldo externo disponible:',elegido)
    return 0

if __name__=='__main__':sys.exit(main())
