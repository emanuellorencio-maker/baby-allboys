"""Sedes de Clausura 2026 verificadas antes del retiro del directorio público."""
import hashlib
import json


DIRECTORIO_VERIFICADO = '2026-11-15T18:44:45.525129+00:00'
# data/clubes-direcciones.json del lote oficial b9a3f66a. Incluye la URL,
# localidad, dirección y zona de cada sede, además de su orden de publicación.
_SHA256_DIRECTORIO = 'a64184e4412f56f0ff6491723f029620547f24ddef847d8a1aa2c24ebc6af5a0'


def directorio_publicado(root, key, torneo_id):
    """Recupera un directorio histórico revisado en el orden de sus derivados."""
    if torneo_id != 'clausura-2026' or key not in ('c', 'i', 'mat1', 'mat4'):
        raise ValueError(f'Directorio histórico sin revisar para {torneo_id}/{key}')
    estado = json.loads((root/'data/estado-fefi.json').read_text(encoding='utf-8'))
    if estado.get('torneo') != torneo_id:
        raise ValueError('El lote publicado corresponde a otro torneo')

    publicado = (root/'data/clubes-direcciones.json').read_text(encoding='utf-8')
    if hashlib.sha256(publicado.encode('utf-8')).hexdigest() != _SHA256_DIRECTORIO:
        raise ValueError('El directorio histórico difiere del lote revisado')
    sedes = [
        {'nombre': club['nombre'], **club['sedes'][key]}
        for club in json.loads(publicado).values() if key in club['sedes']
    ]
    esperado = [(s['nombre'], s['direccion'] + ' ' + s['localidad']) for s in sedes]
    derivados = [root/f'direcciones_{key}.json', root/f'data/{key}/direcciones.json']
    if key == 'c':
        derivados.append(root/'data/d/direcciones.json')
    for path in derivados:
        guardado = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(guardado, dict) or list(guardado.items()) != esperado:
            raise ValueError(f'Derivado del directorio incompatible: {path.relative_to(root)}')
    return sedes
