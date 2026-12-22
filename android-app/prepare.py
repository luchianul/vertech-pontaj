"""Pregătește proiectul Android generat de Capacitor: număr de versiune, iconițe, link-uri vertechpontaj://"""
import os, re, shutil
from PIL import Image
N = int(os.environ.get('BUILD_NUM', '1'))
root = os.path.dirname(os.path.abspath(__file__))
app = os.path.join(root, 'android', 'app')

# 1. versiune
g = os.path.join(app, 'build.gradle')
s = open(g).read()
s = re.sub(r'versionCode\s+\d+', f'versionCode {N}', s)
s = re.sub(r'versionName\s+"[^"]*"', f'versionName "1.{N}"', s)
# semnare cu cheia permanentă (calea vine din workflow, variabila VT_KEYSTORE)
ks = os.environ.get('VT_KEYSTORE')
if ks and 'VT_KEYSTORE' not in s:
    s = s.replace('android {', '''android {
    signingConfigs {
        debug {
            storeFile file(System.getenv("VT_KEYSTORE"))
            storePassword "android"
            keyAlias "androiddebugkey"
            keyPassword "android"
        }
    }''', 1)
open(g, 'w').write(s)

# 2. link-uri vertechpontaj://open?u=... deschid aplicația
m = os.path.join(app, 'src', 'main', 'AndroidManifest.xml')
s = open(m).read()
if 'android:scheme="vertechpontaj"' not in s:
    filt = ('<intent-filter><action android:name="android.intent.action.VIEW" />'
            '<category android:name="android.intent.category.DEFAULT" />'
            '<category android:name="android.intent.category.BROWSABLE" />'
            '<data android:scheme="vertechpontaj" /></intent-filter>\n        </activity>')
    s = s.replace('</activity>', filt, 1)
# camera pentru scanerul de documente (Suivi → Numériser)
if 'android.permission.CAMERA' not in s:
    s = s.replace('</manifest>', '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>', 1)
open(m, 'w').write(s)

# 3. iconițe
src = Image.open(os.path.join(root, '..', 'icons', 'icon-512.png')).convert('RGBA')
sizes = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
res = os.path.join(app, 'src', 'main', 'res')
for d, px in sizes.items():
    folder = os.path.join(res, 'mipmap-' + d)
    os.makedirs(folder, exist_ok=True)
    im = src.resize((px, px), Image.LANCZOS)
    for name in ('ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'):
        im.save(os.path.join(folder, name))
shutil.rmtree(os.path.join(res, 'mipmap-anydpi-v26'), ignore_errors=True)  # fără iconițe adaptive: se folosesc PNG-urile de mai sus
print('Android pregătit, versiunea', N)
