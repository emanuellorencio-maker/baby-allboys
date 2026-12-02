"""Calendario de Clausura cuando FEFI solo ofrece las fichas de cada fecha."""
from datetime import date

from fefi_selector import bloque_filas, fecha_titulo, texto, unico
from scraper import canon

MESES = dict(zip(
    'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(),
    range(1, 13),
))


def calendario_block(panel, cfg, publicado, torneo_id):
    """Cruzar cada ficha con el último fixture publicado de la misma tira y torneo."""
    fechas = {f'F{n}' for n in range(1, 16)}
    if not publicado or len(publicado) != 15 or {p['fecha_id'] for p in publicado} != fechas:
        raise ValueError('Falta el fixture publicado completo para contrastar el calendario')
    propio = canon(cfg['equipo'])
    secciones = panel.select('section.fefit-fecha')
    por_fecha = {'F' + s.get('data-panel', ''): s for s in secciones}
    if len(secciones) != 15 or por_fecha.keys() != fechas:
        raise ValueError('Fechas ausentes o duplicadas en el calendario')

    filas = []
    for partido in publicado:
        fid = partido['fecha_id']
        seccion = por_fecha[fid]
        numero, fecha = fecha_titulo(texto(unico(seccion, '.fefit-fecha__titulo')))
        if numero != fid or partido['torneo'] != torneo_id:
            raise ValueError(f'{fid}: fecha o torneo distinto del fixture publicado')
        dia, mes = fecha.split(' - ')[1].lower().replace('setiembre', 'septiembre').split(' de ')
        anio = int(torneo_id.removeprefix('clausura-'))
        iso = date(anio, MESES[mes], int(dia)).isoformat()
        admitidas = {partido['fecha_iso']}
        repro = partido.get('reprogramacion')
        if repro and repro['fecha_confirmada'] == partido['fecha_iso']:
            admitidas.add(repro['fecha_original'])
        if iso not in admitidas:
            raise ValueError(f'{fid}: cambió la fecha del fixture publicado')

        esperados = (canon(partido['local']), canon(partido['visitante']))
        if esperados.count(propio) != 1:
            raise ValueError(f'{fid}: fixture publicado de otra tira o partido ambiguo')
        encontrados = 0
        for ficha in seccion.select('article.fefit-partido'):
            if 'fefit-partido--libre' in ficha['class']:
                if canon(texto(unico(ficha, '.fefit-libre__eq strong'))) != propio:
                    continue
                if ('LIBRE' not in esperados or partido['condicion'] != 'Libre'
                        or texto(unico(ficha, '.fefit-libre__txt')).casefold() != 'fecha libre'):
                    raise ValueError(f'{fid}: libre distinto del fixture publicado')
            else:
                tabla = unico(ficha, 'table.fefit-res')
                equipos = tuple(canon(texto(unico(row, 'th.fefit-res__eq')))
                                for row in tabla.select('tbody tr'))
                etiqueta = tuple(canon(e) for e in ficha.get('aria-label', '').split(' vs '))
                if len(equipos) != 2 or equipos != etiqueta:
                    raise ValueError(f'{fid}: identidad ambigua en la ficha de partido')
                if propio not in equipos:
                    continue
                if equipos != esperados or 'LIBRE' in equipos:
                    raise ValueError(f'{fid}: local o visitante distinto del fixture publicado')
            encontrados += 1
        if encontrados != 1:
            raise ValueError(f'{fid}: falta o se repite la ficha del equipo')
        # En un libre FEFI solo identifica al club. La orientación proviene del
        # fixture ya cotejado. Para un partido, ambas filas confirman el orden.
        filas.extend(([fecha], [partido['local'], 'vs', partido['visitante']]))
    return bloque_filas(filas)
