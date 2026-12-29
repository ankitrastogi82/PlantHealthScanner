import glob,base64
from PIL import Image
fs=sorted(glob.glob('shots/*.png'));o=Image.new('RGB',(330*len(fs),710))
for i,f in enumerate(fs):o.paste(Image.open(f).convert('RGB').resize((320,710)),(330*i,0))
o.save('shots/s.jpg',quality=60);b=base64.b64encode(open('shots/s.jpg','rb').read()).decode()
for i in range(0,len(b),4000):print('B64:'+b[i:i+4000])
