# Frames of the hero film: each car stays put while a line of light sweeps the room from the photo to its renders.
# Usage: python scripts/marketing/hero_film.py public/features/video/accueil.mp4 (Pillow, ffmpeg; no paid call).
import subprocess,sys
from pathlib import Path
from PIL import Image,ImageDraw
W,H,F=1280,960,30
R=str(Path(__file__).resolve().parents[2]/'public/compare')+'/'
S=[('sportive',['before','studio-noir','showroom-lumiere']),('berline',['before','showroom-nuit','studio-noir']),('suv',['before','studio-blanc','showroom-nuit'])]
HOLD=[.9,1.35,1.25];SW=.45
def ease(t): return t*t*(3-2*t)
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(F),'-i','-','-an','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','25','-preset','slow','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for car,rooms in S:
  ims=[Image.open(f'{R}{car}/{r}.webp').convert('RGB').resize((1600,1200),Image.LANCZOS) for r in rooms]
  T=sum(HOLD)+2*SW;n=round(T*F)
  for f in range(n):
    t=f/F; z=1.0+.09*(t/T); w,h=1600/z,1200/z; x,y=(1600-w)/2,(1200-h)*.62
    crop=lambda im: im.resize((W,H),Image.BICUBIC,box=(x,y,x+w,y+h))
    a=HOLD[0];b=a+SW;c=b+HOLD[1];d=c+SW
    if t<a: fr=crop(ims[0])
    elif t<b or c<=t<d:
      i=0 if t<b else 1; k=ease((t-(a if i==0 else c))/SW); X=round(k*(W+20))-10
      fr=crop(ims[i]); n2=crop(ims[i+1])
      if X>0: fr.paste(n2.crop((0,0,min(X,W),H)),(0,0))
      ImageDraw.Draw(fr).rectangle((X-3,0,X+3,H),fill=(255,250,240))
    elif t<c: fr=crop(ims[1])
    else: fr=crop(ims[2])
    p.stdin.write(fr.tobytes())
p.stdin.close();p.wait()
