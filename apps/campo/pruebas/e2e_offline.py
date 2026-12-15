# Prueba de extremo a extremo en MODO AVIÓN (criterios de aceptación de la Fase 1).
# Requiere: npm run build, Python + playwright, Chrome y un video falso con el QR:
#   python3 pruebas/generar_qr_video.py   (crea pruebas/qr.y4m con DS024|AREA:TI|ZONA:)
# Ejecutar desde apps/campo:  python3 pruebas/e2e_offline.py
import json, subprocess, sys, time
from playwright.sync_api import sync_playwright

import os
AQUI = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(AQUI, '..', 'dist')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
VIDEO_QR = os.path.join(AQUI, 'qr.y4m')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '4173', '-d', DIST], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

def item(c, rol, ob, art, texto, ev='Ninguna', det=None, frec='Diaria', na=False, area='BASE'):
    return dict(codigo=c, area_ref=area, zona_codigo=None, rol=rol, obligacion_codigo=ob, articulo=art, texto=texto,
                evidencia_tipo=ev, evidencia_detalle=det, frecuencia=frec, permite_na=na, orden=0)

paquete = dict(
    generado_en='2026-12-15T14:00:00Z', matriz_version=1, padron_version=1,
    areas=[dict(id='area-ti', codigo='TI', nombre='Tecnología', tipo='oficina', oculta_s7_t3=True, gps_requerido=False)],
    zonas=[],
    obligaciones=[dict(codigo=c, rol='supervisor', nombre=n, articulo=a) for c, n, a in
                  [('S1', 'Orden y limpieza', '38.2'), ('S2', 'Controlar riesgos / IPERC', '38.3'), ('S4', 'Charla de 5 min', '38.5'), ('S6', 'Emergencias', '38.10')]],
    items=[
        item('DEMO-S-01', 'supervisor', 'S1', '38.2', 'El área está ordenada y limpia', 'Foto'),
        item('DEMO-S-02', 'supervisor', 'S2', '38.3', 'Revisé los IPERC de hoy', 'Dato', 'N.º de IPERC revisados'),
        item('DEMO-S-03', 'supervisor', 'S3', '38.4', 'PETS y EPP en campo', frec='Al salir a campo'),
        item('DEMO-S-04', 'supervisor', 'S4', '38.5', 'Di la charla de 5 minutos', 'Formulario', 'Charla'),
        item('DEMO-S-05', 'supervisor', 'S5', '38.6', 'Atendí reportes', frec='Cuando ocurra'),
        item('DEMO-S-06', 'supervisor', 'S6', '38.10', 'El extintor está vigente', 'Foto', frec='Mensual', area='OFICINAS'),
        item('DEMO-S-07', 'supervisor', 'S6', '38.10', 'Botiquín completo', area='OFICINAS'),
        item('DEMO-S-08', 'supervisor', 'S7', '38.11', 'Bloqueo y señalización', 'Foto', frec='Al intervenir'),
    ],
    trabajadores=[dict(id='t-sup', nombre='Supervisor de Prueba', area_id='area-ti', rol='supervisor', es_auditor=False, supervisor_id=None),
                  dict(id='t-col', nombre='Colaborador de Prueba 1', area_id='area-ti', rol='colaborador', es_auditor=False, supervisor_id='t-sup')],
    firmantes=[], autorizaciones=[], pets=[], capacitaciones=[], peligros=['Ruido'],
    acciones_inmediatas=['Se corrigió en el momento', 'Se detuvo la tarea'], configuracion={}, periodicos=[])
sesion = dict(trabajador_id='t-sup', dni='10000001', codigo='PRUEBA-SUP', nombre='Supervisor de Prueba', rol='supervisor',
              es_auditor=False, area_id='area-ti', supervisor_id=None, token='x' * 40,
              pin=dict(hash='55BEvnSsQyn4A8R/RcdmA1r+lH/yhJI/ZBt7kfSKV08=', salt='MKrXCgh5VkQI6ytSQpD1IQ==', iter=100000),
              intentos=0, bloqueado_hasta=None)

SEMBRAR = """([paq, ses]) => new Promise((ok, mal) => {
  const r = indexedDB.open('ds024-campo');
  r.onsuccess = () => { const tx = r.result.transaction(['kv', 'sesiones'], 'readwrite');
    tx.objectStore('kv').put({clave: 'paquete', valor: paq});
    tx.objectStore('kv').put({clave: 'ultimo_dni', valor: '10000001'});
    tx.objectStore('sesiones').put(ses);
    tx.oncomplete = () => { r.result.close(); ok(true); }; tx.onerror = () => mal(tx.error); };
  r.onerror = () => mal(r.error); })"""

CONTAR = """() => new Promise((ok) => { const r = indexedDB.open('ds024-campo'); r.onsuccess = () => {
  const tx = r.result.transaction(['registros', 'blobs']); const out = {};
  tx.objectStore('registros').getAll().onsuccess = (e) => out.registros = e.target.result.map(x => ({estado: x.estado, n: x.payload.respuestas.length, periodicos: x.payload.periodicos, ev: x.payload.evidencias.length, charla: x.payload.charla}));
  tx.objectStore('blobs').count().onsuccess = (e) => out.blobs = e.target.result;
  tx.oncomplete = () => ok(out); }; })"""

errores = []
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path=CHROME, args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + VIDEO_QR + ''])
    ctx = nav.new_context(viewport={'width': 412, 'height': 860}, permissions=['camera'])
    pag = ctx.new_page()
    pag.on('pageerror', lambda e: errores.append(str(e)))
    pag.goto('http://localhost:4173/')
    pag.get_by_text('Preparar este celular').wait_for()
    pag.screenshot(path='01-primera-vez.png')
    pag.evaluate('async () => { await navigator.serviceWorker.ready; }')
    pag.evaluate(SEMBRAR, [paquete, sesion])

    # ── Modo avión ──
    ctx.set_offline(True)
    pag.reload()
    pag.get_by_text('📷 Escanear QR').wait_for()
    assert pag.get_by_text('Módulo en desarrollo – los datos pueden ser de prueba').is_visible()
    assert pag.get_by_text('Sin conexión').is_visible()
    pag.screenshot(path='02-inicio-offline.png')

    pag.get_by_text('📷 Escanear QR').click()
    pag.get_by_text('Supervisor / Líder de área').wait_for(timeout=15000)
    pag.get_by_text('Supervisor / Líder de área').click()
    pag.locator('input[type=password]').fill('1234')
    pag.get_by_role('button', name='Continuar').click()
    pag.get_by_text('¿Qué harás hoy?').wait_for()
    pag.get_by_text('Continuar al checklist').click()
    pag.get_by_text('Firmar y guardar').wait_for()

    visibles = pag.locator('article').count()
    textos = pag.locator('article p.text-lg').all_inner_texts()
    print('Ítems visibles:', visibles, textos)
    assert visibles == 5, textos
    assert not any('PETS y EPP' in t or 'Bloqueo' in t or 'Atendí' in t for t in textos)
    pag.screenshot(path='03-checklist.png', full_page=True)

    def tarjeta(t): return pag.locator('article', has_text=t)
    def foto(t):
        tarjeta(t).get_by_text('📷 Tomar foto').click()
        pag.locator('div.fixed button', has_text='Tomar foto').click(timeout=15000)
        try:
            pag.locator('video').wait_for(state='detached', timeout=8000)
        except Exception:
            pag.screenshot(path='err-camara.png'); raise

    tarjeta('ordenada').get_by_text('✅ Cumple').click(); foto('ordenada')
    tarjeta('IPERC').get_by_text('✅ Cumple').click(); tarjeta('IPERC').locator('input').fill('3')
    tarjeta('charla').get_by_text('✅ Cumple').click()
    tarjeta('charla').locator('input').first.fill('Riesgo eléctrico')
    tarjeta('charla').get_by_text('Colaborador de Prueba 1').click()
    tarjeta('extintor').get_by_text('✅ Cumple').click(); foto('extintor')
    tarjeta('Botiquín').get_by_text('❌ No cumple').click()

    # firma
    lienzo = pag.locator('canvas')
    lienzo.scroll_into_view_if_needed()
    b = lienzo.bounding_box()
    pag.mouse.move(b['x'] + 30, b['y'] + 40); pag.mouse.down()
    pag.mouse.move(b['x'] + 200, b['y'] + 120, steps=8); pag.mouse.up()

    # ❌ sin comentario ni foto: no se puede guardar
    pag.get_by_text('Firmar y guardar').click()
    pag.get_by_text('Hay ítems incompletos').wait_for()
    assert pag.get_by_text('Escribe un comentario').is_visible()
    pag.screenshot(path='04-x-sin-comentario.png', full_page=True)

    tarjeta('Botiquín').locator('textarea').fill('Faltan gasas')
    tarjeta('Botiquín').locator('select').select_option('Se detuvo la tarea')
    foto('Botiquín')
    # sin selector de galería: no hay ningún input de archivo en la app
    assert pag.locator('input[type=file]').count() == 0

    pag.get_by_text('Firmar y guardar').click()
    pag.get_by_text('Pendiente de envío').wait_for()
    pag.screenshot(path='05-guardado.png')
    datos = pag.evaluate(CONTAR)
    print('IndexedDB:', json.dumps(datos, ensure_ascii=False))
    r = datos['registros'][0]
    assert r['estado'] == 'pendiente' and r['n'] == 5 and r['ev'] == 3 and datos['blobs'] == 4

    # El mensual y el semanal ya no aparecen para el mismo supervisor; los diarios S2/S4 tampoco (ya hechos hoy)
    pag.get_by_text('Volver al inicio').click()
    pag.get_by_text('📷 Escanear QR').click()
    pag.get_by_text('Supervisor / Líder de área').click(timeout=15000)
    pag.locator('input[type=password]').fill('1234')
    pag.get_by_role('button', name='Continuar').click()
    pag.get_by_text('Continuar al checklist').click()
    pag.get_by_text('Hoy no tienes ítems pendientes').wait_for()
    print('Segundo escaneo del día: sin ítems pendientes ✔')
    nav.close()

srv.terminate()
print('Errores de página:', errores or 'ninguno')
