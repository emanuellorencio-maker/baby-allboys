import json
import shutil
import tempfile
import unittest
from pathlib import Path

from fefi_directorio import directorio_publicado


ROOT = Path(__file__).resolve().parents[1]
TORNEO = 'clausura-2026'


class DirectorioHistoricoTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        paths = ['data/estado-fefi.json', 'data/clubes-direcciones.json', 'data/d/direcciones.json']
        for zona in ('c', 'i', 'mat1', 'mat4'):
            paths.extend([f'data/{zona}/direcciones.json', f'direcciones_{zona}.json'])
        for relative in paths:
            dest = self.root/relative
            dest.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(ROOT/relative, dest)

    def test_reconstruye_el_directorio_publicado_en_orden(self):
        for zona, slug in [('c', 'd'), ('i', 'i'), ('mat1', '1'), ('mat4', '4')]:
            with self.subTest(zona=zona):
                sedes = directorio_publicado(self.root, zona, TORNEO)
                original = json.loads((self.root/f'direcciones_{zona}.json').read_text(encoding='utf-8'))
                self.assertEqual([s['nombre'] for s in sedes], list(original))
                self.assertEqual(
                    {s['fuente'] for s in sedes},
                    {f'https://fefi.com.ar/2026-torneo-anual-baby-futbol/?zona={slug}&vista=direcciones'}
                )

    def test_rechaza_sede_de_otra_fuente_en_directorio_central(self):
        path = self.root/'data/clubes-direcciones.json'
        original = path.read_text(encoding='utf-8')
        path.write_text(original.replace('?zona=d&', '?zona=i&'), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'lote revisado'):
            directorio_publicado(self.root, 'c', TORNEO)

    def test_rechaza_todos_los_derivados_discrepantes_incluido_alias_d(self):
        for relative in ['data/d/direcciones.json', 'data/c/direcciones.json', 'direcciones_c.json']:
            with self.subTest(relative=relative):
                path = self.root/relative
                original = path.read_bytes()
                reversed_items = reversed(list(json.loads(original).items()))
                path.write_text(json.dumps(dict(reversed_items)), encoding='utf-8')
                with self.assertRaisesRegex(ValueError, 'Derivado'):
                    directorio_publicado(self.root, 'c', TORNEO)
                path.write_bytes(original)

    def test_rechaza_otro_torneo_o_lote(self):
        with self.assertRaisesRegex(ValueError, 'sin revisar'):
            directorio_publicado(self.root, 'c', 'clausura-2027')
        (self.root/'data/estado-fefi.json').write_text('{"torneo":"apertura-2026"}', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'otro torneo'):
            directorio_publicado(self.root, 'c', TORNEO)


if __name__ == '__main__':
    unittest.main()
