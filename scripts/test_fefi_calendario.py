import copy
import unittest
from pathlib import Path

from bs4 import BeautifulSoup
from actualizar_clausura import ROOT, fixture, read
from fefi_calendario import calendario_block
from fefi_selector import fixture_block
from reprogramaciones import aplicar_reprogramaciones

CAPTURAS = Path(__file__).parent / 'fixtures/fefi-selector-2026'


class CalendarioTests(unittest.TestCase):
    def setUp(self):
        self.torneo = read(ROOT / 'data/torneo.json')

    def muestra(self, key):
        def panel(vista):
            html = (CAPTURAS / f'{key}-{vista}-clausura.html').read_text(encoding='utf-8')
            return BeautifulSoup(html, 'html.parser').select_one('.fefit-panel')

        cfg = self.torneo['tiras'][key]
        original = fixture(fixture_block(panel('fixture')), cfg, self.torneo)
        publicado = aplicar_reprogramaciones(key, original, self.torneo['id'])
        return panel('fechas'), cfg, publicado

    def test_cuatro_zonas_contra_el_fixture_independiente(self):
        for key in self.torneo['tiras']:
            with self.subTest(key=key):
                panel, cfg, publicado = self.muestra(key)
                block = calendario_block(panel, cfg, publicado, self.torneo['id'])
                leido = fixture(block, cfg, self.torneo)
                self.assertEqual(aplicar_reprogramaciones(key, leido, self.torneo['id']), publicado)

    def test_rechaza_fixture_ausente_o_de_otro_torneo(self):
        panel, cfg, publicado = self.muestra('mat1')
        otro = copy.deepcopy(publicado)
        otro[0]['torneo'] = 'apertura-2026'
        for base in (None, publicado[:-1], otro):
            with self.assertRaises(ValueError):
                calendario_block(panel, cfg, base, self.torneo['id'])

    def test_rechaza_rival_localia_o_fecha_distintos(self):
        panel, cfg, publicado = self.muestra('i')
        for cambio in ({'visitante': 'Otro'}, {'fecha_iso': '2026-12-10'},
                       {'local': publicado[0]['visitante'], 'visitante': publicado[0]['local']}):
            base = copy.deepcopy(publicado)
            base[0].update(cambio)
            with self.subTest(cambio=cambio), self.assertRaises(ValueError):
                calendario_block(panel, cfg, base, self.torneo['id'])

    def test_rechaza_etiqueta_distinta_de_las_filas(self):
        panel, cfg, publicado = self.muestra('i')
        panel.select_one('article.fefit-partido')['aria-label'] = 'Otro vs Equipo'
        with self.assertRaisesRegex(ValueError, 'identidad ambigua'):
            calendario_block(panel, cfg, publicado, self.torneo['id'])

    def test_rechaza_libre_ausente_o_duplicado(self):
        for duplicar in (False, True):
            panel, cfg, publicado = self.muestra('mat1')
            libre = panel.select_one('article.fefit-partido--libre')
            if duplicar:
                libre.insert_after(copy.deepcopy(libre))
            else:
                libre.decompose()
            with self.subTest(duplicar=duplicar), self.assertRaisesRegex(ValueError, 'falta o se repite'):
                calendario_block(panel, cfg, publicado, self.torneo['id'])


if __name__ == '__main__':
    unittest.main()
