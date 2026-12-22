#!/usr/bin/env python3
"""Generate a neutral demo icon, or extract existing owned sprite frames."""
from pathlib import Path
from PIL import Image, ImageDraw
import argparse, math
p=argparse.ArgumentParser()
p.add_argument('destination',type=Path)
p.add_argument('--sprite',type=Path)
a=p.parse_args(); d=a.destination
for sub in ('idle','look'):(d/sub).mkdir(parents=True,exist_ok=True)
if a.sprite:
 im=Image.open(a.sprite).convert('RGBA')
 if im.size!=(1536,2288):p.error('expected v2 RGBA atlas 1536x2288')
 for row,count,dst,start in [(0,6,'idle',0),(9,8,'look',0),(10,8,'look',8)]:
  for i in range(count):
   f=im.crop((i*192,row*208,(i+1)*192,(row+1)*208))
   if not f.getchannel('A').getbbox():p.error('empty frame')
   f.save(d/dst/f'{i+start}.png')
 (im.crop((0,0,192,208))).save(d/'avatar.png')
else:
 def frame(dx=0,dy=0,bob=0):
  im=Image.new('RGBA',(192,208));dr=ImageDraw.Draw(im)
  dr.rounded_rectangle((30,42+bob,162,164+bob),radius=34,fill='#232e36',outline='#6ac8a0',width=5)
  dr.rounded_rectangle((46,63+bob,146,141+bob),radius=24,fill='#101820')
  for x in (76,116):dr.ellipse((x+dx-9,101+dy+bob-9,x+dx+9,101+dy+bob+9),fill='#83f0b2')
  return im
 for i,bob in enumerate([0,-2,-3,-2,0,1]):frame(bob=bob).save(d/'idle'/f'{i}.png')
 for i in range(16):
  r=i*math.pi/8;frame(round(math.sin(r)*9),round(-math.cos(r)*9)).save(d/'look'/f'{i}.png')
 frame().save(d/'avatar.png')
