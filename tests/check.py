import json, pathlib, subprocess, tempfile, os
from PIL import Image
root=pathlib.Path(__file__).resolve().parents[1]
d=root/'desklet'/'mrdot-chat@community'
assert json.loads((d/'metadata.json').read_text())['uuid']=='mrdot-chat@community'
for f in (root/'bin').iterdir(): compile(f.read_text(),str(f),'exec')
subprocess.run(['bash','-n',str(root/'install.sh')],check=True)
subprocess.run(['node','--check',str(d/'desklet.js')],check=True)
with tempfile.TemporaryDirectory() as tmp:
 home=pathlib.Path(tmp)
 subprocess.run(['bash',str(root/'install.sh')],env={**os.environ,'HOME':str(home)},check=True)
 w=home/'.local/share/cinnamon/desklets/mrdot-chat@community'
 for folder,n in [('idle',6),('look',16)]:
  for i in range(n):
   with Image.open(w/folder/f'{i}.png') as im:assert im.size==(192,208) and im.getchannel('A').getbbox()
 helper=home/'.local/bin/mrdot-widget-status'
 subprocess.run([str(helper),'working'],env={**os.environ,'HOME':str(home)},check=True)
 data=json.loads((home/'.cache/mrdot-widget-release-status.json').read_text());assert data['state']=='working'
 assert (home/'.config/systemd/user/mrdot-widget-call.service').exists()
 assert (home/'.config/systemd/user/mrdot-widget-mic-hotkey.service').exists()
 helper=home/'.local/bin/mrdot-widget-preferences'
 prefs=json.loads(subprocess.check_output([str(helper),'--check'],env={**os.environ,'HOME':str(home)},text=True));assert prefs['show_mic_dot'] is True and prefs['mic_on_color']=='#70e4a4'
 for size in (16,24):
  for name in ('chat','mic-on','mic-off','pin-on','pin-off','working','waiting','ready','settings'):
   with Image.open(w/'controls/pixel-v1'/str(size)/(name+'.png')) as im:assert im.size==(size,size)
print('Checks passed: isolated install, 22 demo frames, pixel icons, JS/Python syntax, status/preferences CLI, optional service files')

# Exercise both frontend resolvers without starting Cinnamon/GTK or call services.
import ast
samples=[
 ({'scope':'mint','state':'working','updated':820},1000,'working','Работаю'),
 ({'scope':'mint','state':'working','updated':819},1000,'unknown','3 мин назад'),
 ({'scope':'mint','state':'waiting','updated':700},1000,'unknown','5 мин назад'),
 ({'scope':'mint','state':'waiting','updated':700},1060,'unknown','6 мин назад'),
 ({'scope':'cloud','state':'working','updated':999},1000,'unknown','Нет свежего явного сигнала Dot'),
 ({'scope':'mint','state':'working','updated':1001},1000,'unknown','Нет данных'),
 ({'scope':'mint','state':'working','updated':'999'},1000,'unknown','Нет данных'),
 (None,1000,'unknown','Нет данных'),
]
tree=ast.parse((root/'bin'/'mrdot-widget-float').read_text())
names={'PIXEL_STATES','PIXEL_LABELS','PIXEL_TIPS'}
stmts=[n for n in tree.body if (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in names for t in n.targets)) or (isinstance(n,ast.FunctionDef) and n.name in ('work_status','local_work_status'))]
ns={}
exec(compile(ast.Module(body=stmts,type_ignores=[]),'resolver','exec'),ns)
js=(d/'desklet.js').read_text()
prefix=js[js.index('const PIXEL_STATES'):js.index('class MrDotDesklet')]
code=prefix+'\nconsole.log(JSON.stringify('+json.dumps([[v,now] for v,now,_,_ in samples])+'.map(([v,t])=>workStatus(v,t))));'
out=json.loads(subprocess.check_output(['node','-e',code],text=True))
for (v,now,key,fragment),actual in zip(samples,out,strict=True):
    pykey,pytip,display=ns['work_status'](v,now)
    assert (pykey,pytip)==(actual['key'],actual['label'])
    assert pykey==key and fragment in pytip
print('Status checks passed: fresh/stale boundary, stale age refresh, scope, future/invalid/missing values, JS/Python parity')

# Verify real call-monitor freshness independently of the work signal.
calls=[
 ({'scope':'mint','state':'waiting','updated':700},1000,{'state':'active','updated':999},'online','Звонок'),
 (None,1000,{'state':'idle','updated':999},'online','Mint'),
 ({'scope':'mint','state':'unknown','updated':999},1000,{'state':'active','updated':999},'online','Звонок'),
 (None,1000,{'state':'unknown','updated':999},'online','Mint'),
 (None,1000,{'state':'active','updated':996},'unknown','Нет данных'),
 (None,1000,{'state':'active','updated':1001},'unknown','Нет данных'),
 ({'scope':'mint','state':'working','updated':999},1000,{'state':'active','updated':999},'working','Работаю'),
]
code=prefix+'\nconsole.log(JSON.stringify('+json.dumps([[v,t,c] for v,t,c,_,_ in calls])+'.map(([v,t,c])=>workStatus(v,t,c))));'
out=json.loads(subprocess.check_output(['node','-e',code],text=True))
for (v,now,call,key,display),actual in zip(calls,out,strict=True):
    pykey,pytip,pytext=ns['work_status'](v,now,call)
    assert (pykey,pytip)==(actual['key'],actual['label'])
    assert pykey==key and pytext==display
    assert actual.get('text',ns['PIXEL_LABELS'][key])==display
print('Call-monitor fallback checks passed: active, idle, ambiguous monitor, expired, future, local work priority')

dotcases=[
 (None,1000,None,{'scope':'dot','state':'browser','updated':999,'ttl':30},'browser','Браузер'),
 ({'scope':'mint','state':'working','updated':999},1000,None,{'scope':'dot','state':'waiting','updated':999,'ttl':30},'waiting','Жду'),
 (None,1000,{'state':'active','updated':999},{'scope':'dot','state':'browser','updated':960,'ttl':30},'online','Звонок'),
 (None,1000,None,{'scope':'dot','state':'working','updated':999,'ttl':181},'unknown','Нет данных'),
 (None,1000,None,{'scope':'dot','state':'idle','updated':999,'ttl':30},'idle','Ожидание'),
 (None,1000,None,{'scope':'mint','state':'browser','updated':999,'ttl':30},'unknown','Нет данных'),
]
code=prefix+'\nconsole.log(JSON.stringify('+json.dumps([[v,t,c,d] for v,t,c,d,_,_ in dotcases])+'.map(([v,t,c,d])=>workStatus(v,t,c,d))));'
out=json.loads(subprocess.check_output(['node','-e',code],text=True))
for (v,now,call,dot,key,display),actual in zip(dotcases,out,strict=True):
    pykey,pytip,pytext=ns['work_status'](v,now,call,dot)
    assert (pykey,pytip)==(actual['key'],actual['label'])
    assert pykey==key and pytext==display
    assert actual.get('text',ns['PIXEL_LABELS'][key])==display
with tempfile.TemporaryDirectory() as tmp:
    env={**os.environ,'HOME':tmp}
    subprocess.run([str(root/'bin'/'mrdot-widget-status'),'browser','--scope','dot','--ttl','30'],env=env,check=True)
    data=json.loads((pathlib.Path(tmp)/'.cache/mrdot-widget-release-dot-status.json').read_text())
    assert data['scope']=='dot' and data['state']=='browser' and data['ttl']==30
    assert not (pathlib.Path(tmp)/'.cache/mrdot-widget-release-status.json').exists()
print('Explicit Dot protocol checks passed: scope, precedence, expiration, rejection, idle and browser, isolated writer')

# Rapid click events must never enter the window manager drag path.
import math, types
drag_names={'cancel_pointer','press','motion','release','key_cancel'}
drag_nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in drag_names]
events=types.SimpleNamespace(BUTTON_PRESS=1,_2BUTTON_PRESS=2,_3BUTTON_PRESS=3)
gdk=types.SimpleNamespace(EventType=events,ModifierType=types.SimpleNamespace(BUTTON1_MASK=256),KEY_Escape=9)
actions=[]
mock_position=[100,100]
def mock_move(x,y):
    mock_position[:]=[x,y];actions.append('move')
mock_win=types.SimpleNamespace(get_position=lambda:tuple(mock_position),move=mock_move)
drag_ns={'Gdk':gdk,'math':math,'state':{'press':None,'dragging':False},'win':mock_win,'toggle_menu':lambda:actions.append('click'),'popup':lambda *a:None}
exec(compile(ast.Module(body=drag_nodes,type_ignores=[]),'drag-test','exec'),drag_ns)
def mouse_event(type=1,button=1,x=0,y=0,state=256,keyval=9):
    return types.SimpleNamespace(type=type,button=button,x_root=x,y_root=y,state=state,keyval=keyval,time=1)
for i in range(3):
    drag_ns['press'](None,mouse_event())
    drag_ns['press'](None,mouse_event(type=2+i%2))
    drag_ns['release'](None,mouse_event())
assert actions==['click','click','click']
drag_ns['press'](None,mouse_event());drag_ns['motion'](None,mouse_event(x=4));drag_ns['release'](None,mouse_event())
assert actions[-1]=='click'
drag_ns['press'](None,mouse_event());drag_ns['motion'](None,mouse_event(x=15));drag_ns['motion'](None,mouse_event(x=30));drag_ns['release'](None,mouse_event())
assert actions.count('move')==2 and mock_position==[130,100] and not drag_ns['state']['dragging']
drag_ns['press'](None,mouse_event());drag_ns['key_cancel'](None,mouse_event());drag_ns['release'](None,mouse_event())
assert actions[-1]=='move'
drag_ns['press'](None,mouse_event());drag_ns['motion'](None,mouse_event(x=20,state=0));drag_ns['release'](None,mouse_event())
assert actions[-1]=='move'
drag_ns['press'](None,mouse_event());drag_ns['release'](None,mouse_event());assert actions[-1]=='click'
print('GTK rapid click, threshold drag, release, Escape and missed button-up checks passed')

# Pin handoff from Cinnamon to GTK uses the actual avatar center. Returning
# from GTK moves by the difference between centers, not by stale GSettings.
js=(d/'desklet.js').read_text()
start=js.index('    _avatarCenter() {')
end=js.index('    _persistSafePosition(snap=true)',start)
methods=js[start:end]
code="""let pos=[100,100],saved=null,removed=false,spawned=null;
let handoff={version:1,x:540,y:350,updated:Date.now()/1000};
const GLib={get_home_dir:()=>'/test',get_monotonic_time:()=>20000000,file_get_contents:()=>[true,JSON.stringify(handoff)]};
const ByteArray={toString:x=>x};
const Gio={File:{new_for_path:()=>({delete:()=>{removed=true}})}};
const Util={spawn:x=>{spawned=x}};
class Test{
"""+methods+"""
_persistSafePosition(snap){saved={pos:pos.slice(),snap};}
}
let t=new Test();
t.avatar={get_transformed_position:()=>[pos[0]+10,pos[1]+60],get_transformed_size:()=>[100,88]};
t.actor={get_position:()=>pos.slice(),set_position:(x,y)=>{pos=[x,y]}};
t._restoreFloatingPosition();
if(!removed||saved.snap!==false||t._avatarCenter().join(',')!=='540,350')throw Error('handoff restore not centered');
t._pinCurrentPosition();
if(spawned.slice(-3).join(',')!=='--anchor,540,350')throw Error('stale pin coordinates');
const prev=spawned;t._pinCurrentPosition();if(spawned!==prev)throw Error('duplicate spawn');
handoff.updated-=200;let before=pos.slice();removed=false;t._restoreFloatingPosition();
if(removed||pos.join(',')!==before.join(','))throw Error('stale handoff applied');
console.log('Cinnamon return/re-pin checks passed: current center, no duplicate, no obsolete handoff');
"""
subprocess.run(['node','-e',code],check=True)
