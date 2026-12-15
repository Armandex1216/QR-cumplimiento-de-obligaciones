# Genera pruebas/qr.y4m: un video de 3 s con el QR DS024|AREA:TI|ZONA: para simular la cámara.
# Requiere: pip install qrcode pillow, y ffmpeg.
import os, subprocess
import qrcode
from PIL import Image

aqui = os.path.dirname(os.path.abspath(__file__))
q = qrcode.make('DS024|AREA:TI|ZONA:', box_size=12, border=4).convert('RGB').resize((420, 420))
lienzo = Image.new('RGB', (640, 480), 'white')
lienzo.paste(q, (110, 30))
png = os.path.join(aqui, 'qr.png')
lienzo.save(png)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', png, '-t', '3', '-r', '10', '-pix_fmt', 'yuv420p',
                os.path.join(aqui, 'qr.y4m')], check=True)
print('Listo: pruebas/qr.y4m')
