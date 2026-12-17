from playwright.sync_api import sync_playwright
import sys,re,pathlib
out=pathlib.Path(__file__).parent/sys.argv[1]
stamp=dict(createdAt='2026-01-01',updatedAt='2026-02-01')
ies=dict(**stamp,id='i1',name='Universidad de Prueba del Caribe',taxId='900000000',status='ACTIVE',contactInfo={'email':'qa@example.com'})
period=dict(**stamp,id='a1',code='2026-1',startDate='2026-01-12',endDate='2026-06-20',gradeDeadline='2026-06-30',gradeCutoffWindows=[],selfReportWindows=[],status='OPEN')
students=[dict(**stamp,id=str(i),fullName=n,documentNumber='1000000'+str(i),email=n.split()[0].lower()+'@example.com',phone='0000000',originSchool='Colegio de prueba',iesId='i1',programId='p1',currentSemester=i+1,admissionDate='2025-01-01',cohortYear=2025,status='ACTIVE' if i!=1 else 'DEFERRED') for i,n in enumerate(['Camila Torres Díaz','Mateo Díaz Pérez','Valentina González Rodríguez','Samuel López','Isabella García','Juan Manuel Álvarez'])]
program=dict(**stamp,id='p1',iesId='i1',ies=ies,name='Ingeniería de Sistemas',active=True,durationSemesters=10,schedule='DAY',beneficiaryCount=6)
date='2026-02-01T10:00:00-05:00'
account=dict(id='u-1',email='qa@example.com',name='Laura Martínez',role='ADMIN',status='ACTIVE',iesId=None,studentId=None,createdAt=date,updatedAt=date)
entry=dict(id='e1',userId='u1',userRole='ADMIN',entity='IES',entityId='i1',createdAt=date,action='UPDATE',iesId='i1',studentId=None,reason='Corrección de información de contacto',sourceIp=None,oldValue=None,newValue=None)
def mock(r):
 from urllib.parse import urlparse,parse_qs
 u=urlparse(r.request.url); k=u.path.split('/v1/')[-1]; q=parse_qs(u.query)
 data={'audit-entries':[entry],'users':[account],'programs':[program],'ies':[ies],'academic-periods':[period],'beneficiaries':students}.get(k,[])
 if 'search' in q:data=[x for x in data if q['search'][0].lower() in x.get('fullName','').lower()]
 if 'status' in q:data=[x for x in data if q['status'][0]==x['status']]
 body={'programs/p1':program,'auth/refresh':{'token':'qa'},'auth/me':dict(id='u-admin',sessionId='qa',email='admin@example.com',name='Laura Martínez',role='ADMIN',scope={'type':'GLOBAL'},permissions=['ies:configure','grading-model:configure','students:manage','period-closure:approve','period:reopen','users:manage','audit-log:view']),'ies/i1':ies,'program-stats':dict(total=12,active=10,inactive=2,linkedBeneficiaries=6)}.get(k,dict(data=data,meta=dict(page=1,total=len(data),totalPages=1,limit=100,hasNext=False,hasPrev=False)))
 r.fulfill(json=body)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page();p.set_default_timeout(3500)
 p.route('**/api/v1/**',mock);p.route('https://**',lambda r:r.abort())
 p.on('pageerror',lambda e:print('ERROR',e))
 def shot(name):
  p.wait_for_timeout(130);p.evaluate('document.fonts.ready')
  print(w,name,p.evaluate('document.documentElement.scrollWidth-innerWidth'),p.locator('main').inner_text()[:56].replace('\n',' '),flush=True)
  p.screenshot(path=str(out/f'{w}-{name}.png'))
 for w in ([390,1440] if sys.argv[1]!='after' else [390,1440,320,768,1024]):
  p.set_viewport_size(dict(width=w,height=844 if w<500 else 900))
  routes=['login','','estudiantes','instituciones','periods','beneficiarios','beneficiarios/cargar-excel','bitacora','usuarios','instituciones/i1/programas','instituciones/i1/modelo','help','request-otp','forgot-password','reset-password']
  for path in routes:
   try:
    p.goto('http://127.0.0.1:4177/'+path,timeout=20000)
    p.wait_for_function('document.querySelector("main") && !document.querySelector("main").textContent.includes("Verificando sesión")')
    p.wait_for_timeout(440 if path in ['beneficiarios','usuarios','instituciones','periods','instituciones/i1/programas'] else 150)
    shot(path.replace('/','-') or 'inicio')
    if path=='login' and w==390:
     p.locator('#email').fill('qa@example.com')
     p.locator('#login-password').fill('test-fixture')
     with p.expect_request('**/api/v1/auth/login') as sent:
      p.get_by_role('button',name='Ingresar').click()
     assert sent.value.post_data_json==dict(email='qa@example.com',password='test-fixture',rememberMe=True)
     p.wait_for_url('http://127.0.0.1:4177/')
     print('Login passed')
     p.goto('http://127.0.0.1:4177/login')
    if path=='estudiantes':
     if sys.argv[1]=='after':
      assert p.get_by_role('button',name=re.compile('Ver detalle de Camila')).first.bounding_box()['y'] < 760
      p.get_by_placeholder('Nombre o documento').fill('Camila');p.wait_for_timeout(600)
      assert 'Mateo Díaz' not in p.locator('main').inner_text()
     p.get_by_role('button',name=re.compile('Ver detalle de Camila')).first.click()
     p.wait_for_timeout(320);shot('detalle');p.keyboard.press('Escape');p.wait_for_timeout(350)
     if sys.argv[1]=='after':assert p.get_by_placeholder('Nombre o documento').input_value()=='Camila'
    if path=='instituciones':
     p.get_by_text('Nueva institución',exact=True).first.click();p.wait_for_timeout(280);shot('nueva')
    if path=='periods':
     p.locator('[title="Cerrar periodo"]').first.click();p.wait_for_timeout(270);shot('cierre')
     p.get_by_text('Cancelar',exact=True).first.click()
    if path=='beneficiarios/cargar-excel':
     p.locator('input[type=file]').set_input_files(dict(name='prueba.txt',mimeType='text/plain',buffer=b'qa'))
     assert '2 MB' in p.get_by_role('alert').inner_text()
    if path=='estudiantes' and w==390:
     p.get_by_role('button',name='Filtros',exact=True).click()
     p.locator('#criteria select').last.select_option('DEFERRED')
     p.wait_for_timeout(500);assert 'No hay estudiantes' in p.locator('main').inner_text()
     p.get_by_text('Limpiar filtros').click()
     p.wait_for_timeout(500);assert 'Mateo Díaz' in p.locator('main').inner_text()
    if path=='' and w==390:
     p.get_by_role('button',name='Menú',exact=True).click();p.wait_for_timeout(300);shot('menu')
     p.keyboard.press('Escape')
     assert p.evaluate('document.activeElement.getAttribute("aria-label")')=='Menú'
    if w==390 and path in ['login','','estudiantes']:
     p.emulate_media(color_scheme='dark',reduced_motion='reduce');shot((path or 'inicio')+'-dark');p.emulate_media(color_scheme='light',reduced_motion='no-preference')
   except Exception as e:print('ISSUE',w,path,str(e)[:180],flush=True)
 b.close()
