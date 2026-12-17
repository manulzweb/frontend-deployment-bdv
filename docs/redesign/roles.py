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
 w=390
 p.set_viewport_size(dict(width=390,height=844))
 p.set_default_timeout(10000)
 base='http://127.0.0.1:4177'
 for role,scope,word in [('SUPERVISOR',dict(type='GLOBAL'),'Todas las IES'),('IES_OPERATOR',dict(type='IES',iesId='i1'),ies['name'])]:
  p.route('**/auth/me',lambda r:r.fulfill(json=dict(id='qa',sessionId='fixture',name='Usuario QA',email='qa@example.com',role=role,scope=scope,permissions=['reports:view'])))
  p.goto(base+'/')
  p.get_by_text(word,exact=True).first.wait_for()
  print(role,'scope OK')
  p.unroute('**/auth/me')
 p.route('**/program-stats',lambda r:r.fulfill(status=500,json=dict(message='Prueba')))
 p.goto(base+'/')
 p.get_by_role('alert').first.wait_for()
 assert 'No se pudieron cargar' in p.locator('main').inner_text()
 print('Dashboard failure OK')
 p.goto(base+'/estudiantes')
 p.get_by_role('button',name=re.compile('Ver detalle de Camila')).first.wait_for()
 p.evaluate('window.scrollTo(0,300)')
 initial=p.evaluate('scrollY')
 p.get_by_role('button',name=re.compile('Ver detalle de Mateo')).first.click()
 p.wait_for_timeout(600)
 p.keyboard.press('Escape')
 p.wait_for_timeout(450)
 print('Scroll before/after',initial,p.evaluate('scrollY'))
 p.set_viewport_size(dict(width=1280,height=900))
 p.wait_for_timeout(200)
 print('Table overflow 1280',p.locator('.student-grid').evaluate('(e)=>e.scrollWidth-e.clientWidth'))
 b.close()
