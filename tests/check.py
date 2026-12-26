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
