from pathlib import Path
import json, zipfile, hashlib
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
name="Adhkari" if manifest.get("short_name")=="Adhkari" else "Top-or-Bottom"
version=manifest.get('version_name',manifest['version'])
folders=['core','ui','audio','icons'] if name=='Adhkari' else ['core','content','popup','icons']
files=[root/'manifest.json',root/manifest['background']['service_worker']]
for folder in folders:
    files.extend(p for p in (root/folder).rglob('*') if p.is_file() and p.suffix in ('.js','.css','.html','.png','.wav') and p.name!='source.png')
output=root/'dist'; output.mkdir(exist_ok=True)
archive=output/f'{name}-v{version}.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for path in sorted(files):
        info=zipfile.ZipInfo(path.relative_to(root).as_posix(),(2026,11,28,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED; z.writestr(info,path.read_bytes())
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None and 'manifest.json' in z.namelist()
    for icon in manifest['icons'].values(): assert icon in z.namelist()
    assert manifest['action']['default_popup'] in z.namelist()
(output/(archive.name+'.sha256')).write_text(hashlib.sha256(archive.read_bytes()).hexdigest()+'  '+archive.name+'\n')
print(archive)
