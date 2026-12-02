import io
import json
import shutil
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from bs4 import BeautifulSoup

import actualizar_clausura as u
from test_fefi_selector import FIXTURES, offline


def pagina_cierre(url):
    """Combina el menú de diciembre con los paneles oficiales de pruebas existentes."""
    vista = parse_qs(urlsplit(url).query)['vista'][0]
    if vista not in ('fechas-clausura', 'tablas-clausura'):
        raise AssertionError(f'El menú de cierre no ofrece {vista}')
    menu = BeautifulSoup((FIXTURES / 'menu-cierre-2026.html').read_text(encoding='utf-8'),
                         'html.parser')
    for boton in menu.select('button[data-vista]'):
        activo = boton['data-vista'] == vista
        boton['aria-selected'] = 'true' if activo else 'false'
        boton['class'] = ['fefit-vista', 'is-activa'] if activo else ['fefit-vista']
    for opcion in menu.select('option'):
        if opcion['value'] == vista:
            opcion['selected'] = 'selected'
        else:
            opcion.attrs.pop('selected', None)
    return offline(url).replace('<div aria-live="polite"', str(menu) + '<div aria-live="polite"', 1)


def ejecutar(root, fuente):
    with patch.object(u, 'ROOT', root), patch.object(u, 'fetch', side_effect=fuente), \
            patch.object(u.sys, 'argv', ['actualizar_clausura.py']), redirect_stdout(io.StringIO()):
        u.main()


def archivos(root, patron):
    return {p.relative_to(root): p.read_bytes() for p in root.rglob(patron)}


class FinClausuraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # La primera importación reproduce la publicación con las cuatro vistas antiguas.
        base = tempfile.TemporaryDirectory()
        cls.addClassCleanup(base.cleanup)
        cls.publicado = Path(base.name)
        (cls.publicado / 'data').mkdir()
        shutil.copyfile(u.ROOT / 'data/torneo.json', cls.publicado / 'data/torneo.json')
        ejecutar(cls.publicado, offline)
        # El modo de cierre está limitado al directorio oficial revisado de noviembre.
        for relative in archivos(cls.publicado, '*direcciones*.json'):
            shutil.copyfile(u.ROOT / relative, cls.publicado / relative)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        shutil.copytree(self.publicado, self.root, dirs_exist_ok=True)

    def test_importa_cuatro_zonas_y_conserva_todas_las_direcciones(self):
        antes = archivos(self.root, '*direcciones*.json')
        consultas = []

        def fuente(url):
            q = parse_qs(urlsplit(url).query)
            consultas.append((q['zona'][0], q['vista'][0]))
            return pagina_cierre(url)

        ejecutar(self.root, fuente)
        self.assertCountEqual(consultas, [(zona, vista) for zona in ('d', 'i', '1', '4')
                                         for vista in ('fechas-clausura', 'tablas-clausura')])
        informe = u.read(self.root / 'data/estado-fefi.json')
        for tira in informe['fuentes'].values():
            self.assertEqual(set(tira['vistas']), {'fechas-clausura', 'tablas-clausura'})
            self.assertEqual(tira['directorio']['estado'], 'conservado')
            self.assertNotEqual(tira['directorio']['verificado'], informe['verificado'])
        self.assertTrue(antes)
        self.assertEqual(archivos(self.root, '*direcciones*.json'), antes)
        for zona in ('c', 'i', 'mat1', 'mat4'):
            p = Path('data') / zona
            for nombre in ('fixture', 'resultados', 'tabla'):
                arch = p / f'{nombre}.json'
                self.assertEqual(u.read(self.root / arch), u.read(self.publicado / arch))

    def test_rechaza_menu_incompleto_desacuerdo_entre_vistas_y_zona_equivocada(self):
        torneo = u.read(self.root / 'data/torneo.json')
        for caso in ('falta selector móvil', 'menú parcial', 'botones y opciones difieren',
                     'menú distinto entre las dos páginas', 'zona incorrecta'):
            def fuente(url):
                pagina = pagina_cierre(url)
                if 'vista=tablas-clausura' not in url:
                    return pagina
                s = BeautifulSoup(pagina, 'html.parser')
                if caso == 'falta selector móvil':
                    s.select_one('.fefit-vistas-sel').decompose()
                elif caso == 'menú parcial':
                    s.select_one('button[data-vista="tabla-anual"]').decompose()
                    s.select_one('option[value="tabla-anual"]').decompose()
                elif caso == 'botones y opciones difieren':
                    s.select_one('option[value="tabla-anual"]')['value'] = 'direcciones'
                elif caso == 'menú distinto entre las dos páginas':
                    s.select_one('.fefit-vistas-sel').decompose()
                    s.select_one('.fefit-vistas').decompose()
                else:
                    s.select_one('.fefit')['data-zona'] = '12'
                return str(s)

            with self.subTest(caso=caso), patch.object(u, 'ROOT', self.root), \
                    patch.object(u, 'fetch', side_effect=fuente):
                with self.assertRaises(ValueError):
                    u.parse_zone('mat4', torneo['tiras']['mat4'], torneo)

    def test_con_una_vista_incorrecta_no_cambia_ningun_json_ni_la_verificacion(self):
        antes = archivos(self.root, '*.json')
        self.assertIn('verificado', json.loads(antes[Path('data/estado-fefi.json')]))

        def fuente(url):
            pagina = pagina_cierre(url)
            if 'zona=1&vista=tablas-clausura' in url:
                return pagina.replace('data-zona="1" data-vista="tablas-clausura"',
                                      'data-zona="1" data-vista="fechas-clausura"', 1)
            return pagina

        with self.assertRaisesRegex(u.FuenteInvalida, 'mat1'):
            ejecutar(self.root, fuente)
        self.assertEqual(archivos(self.root, '*.json'), antes)


if __name__ == '__main__':
    unittest.main()
