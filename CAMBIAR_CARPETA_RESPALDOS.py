#!/usr/bin/env python3
"""Configura la ruta de los respaldos SIN tocar base de datos ni claves.
Ejecutar LOCALMENTE desde el Mac/Windows que aloja Docker, no desde el celular.
"""
from pathlib import Path
import sys
from ubicacion_respaldos import ruta_actual, seleccionar_carpeta_nativa, cambiar_configuracion

RAIZ=Path(__file__).resolve().parent

def main():
    print('\nHSL Hostería | Cambiar carpeta de respaldos automáticos')
    print('Ubicación actual:', ruta_actual(RAIZ))
    print('No se eliminarán ni moverán los respaldos anteriores.')
    try:
        elegir=input('¿Abrir selector de carpetas del equipo? [S/n]: ').strip().lower() not in ('n','no')
        ruta = None
        if elegir:
            try:
                ruta=seleccionar_carpeta_nativa()
            except RuntimeError as e:
                print(e)
        if not ruta:
            ruta=input('Ingresá una ruta ABSOLUTA o presioná ENTER para usar carpeta predeterminada: ').strip()
        if input(f'¿Guardar ubicación seleccionada? [s/N]: ').strip().lower() not in ('s','si','sí'):
            print('Sin cambios.');return 0
        destino=cambiar_configuracion(RAIZ,ruta)
        print('\nNueva carpeta configurada:', destino)
        print('Para aplicar el cambio, volvé a iniciar HSL Hostería con su iniciador habitual.')
        print('IMPORTANTE: Las copias anteriores siguen en la carpeta anterior; no las borres.')
        return 0
    except (OSError,ValueError,EOFError,KeyboardInterrupt) as exc:
        print('No se modificó la configuración:',exc)
        return 1

if __name__=='__main__':sys.exit(main())
