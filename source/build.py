from PIL import Image
import base64,io,os
D=os.path.dirname(os.path.abspath(__file__))
def b64(path,w,fmt):
    im=Image.open(path);im.thumbnail((w,w));buf=io.BytesIO()
    im.save(buf,fmt,quality=88,method=6) if fmt=='WEBP' else im.save(buf,fmt,optimize=True)
    return f'data:image/{fmt.lower()};base64,'+base64.b64encode(buf.getvalue()).decode()
logo=b64(os.path.join(D,'logo.png'),560,'WEBP'); icon=b64(os.path.join(D,'icon.png'),180,'PNG')
s=open(os.path.join(D,'src.html'),encoding='utf8').read().replace('__LOGO__',logo).replace('__ICON__',icon)
open(os.path.join(D,'..','index.html'),'w',encoding='utf8').write(s)
print(len(s)//1024,'KB')
