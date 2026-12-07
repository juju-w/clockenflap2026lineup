"""Build a static website or offline Xiaohongshu bundle, with no dependencies."""
from pathlib import Path
from html.parser import HTMLParser
import argparse, shutil, re, zipfile, hashlib, json, subprocess
from festival_config import load, assets
from urllib.parse import urlencode, parse_qsl, urlunsplit
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ['festival-config.js', 'festival.js', 'index.html', 'style.css', 'app.js', 'data.js', 'schedule-data.js', 'schedule.js', 'map.js', 'share-image.js', 'locales.js', 'compat.js', 'icon.svg']

class References(HTMLParser):
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'script' and ('type' in attrs or 'src' not in attrs):
            raise ValueError('Scripts must be external classic scripts')
        if any(k.startswith('on') for k in attrs):
            raise ValueError('Inline event handlers are not allowed')
        if tag in ('iframe', 'object', 'base'):
            raise ValueError('Unsupported embedded content')
        for key in ('src', 'href'):
            ref = attrs.get(key, '')
            if not ref: continue
            if ref.startswith(('http:', 'https:', '/', 'javascript:')):
                raise ValueError('Non-local runtime reference: ' + ref)
            if ref.startswith('./') and not (self.folder / urlsplit(ref).path).exists():
                raise ValueError('Missing runtime reference: ' + ref)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('target', choices=['web', 'xhs'])
    parser.add_argument('--festival', type=Path, help='Folder containing festival.json and artists.json')
    args = parser.parse_args()
    preset=args.festival.resolve() if args.festival else None
    config,payload,schedule=load(ROOT,preset)
    label=config['id']+'-'+args.target if preset else args.target
    output = ROOT / 'dist' / label
    if output.exists(): shutil.rmtree(output)
    output.mkdir(parents=True)
    for name in RUNTIME + ['platform-' + args.target + '.js']:
        shutil.copy2(ROOT / name, output / name)
    if preset:
        refs=set(assets([config,payload,schedule]))
        for ref in refs:
            if ref==config.get('share',{}).get('qr',{}).get('src'):continue
            source=preset/ref if (preset/ref).is_file() else ROOT/ref
            if not source.is_file():raise ValueError('Missing preset asset: '+ref)
            target=output/ref;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
        script="const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),c);c.window.LINEUP_LOCALES.intros={};console.log(JSON.stringify(c.window.LINEUP_LOCALES));"
        locales=subprocess.run(['node','-e',script,str(ROOT/'locales.js')],check=True,capture_output=True,text=True,timeout=30).stdout.strip()
        (output/'locales.js').write_text('window.LINEUP_LOCALES='+locales+';\n')
    else:
        shutil.copytree(ROOT / 'assets', output / 'assets')
    (output/'data.js').write_text('window.LINEUP_DATA='+json.dumps(payload,ensure_ascii=False,separators=(',',':'))+';\n')
    (output/'schedule-data.js').write_text('window.CF_SCHEDULE_DATA='+json.dumps(schedule,ensure_ascii=False,separators=(',',':'))+';\n')
    modules=config.get('modules',{})
    if modules.get('qr',True) and modules.get('share',True) and modules.get('wishlist',True):
        parts=urlsplit(config['publicUrl']);query=dict(parse_qsl(parts.query));query['view']='schedule' if modules.get('schedule',True) and schedule.get('published') and schedule.get('sets') else 'lineup'
        destination=urlunsplit((parts.scheme,parts.netloc,parts.path,urlencode(query),''))
        ref='assets/share/schedule-qr.svg'
        size=subprocess.run(['node',str(ROOT/'scripts/make-qr.js'),destination,str(output/ref)],capture_output=True,text=True,timeout=30,check=True).stdout.strip()
        config.setdefault('share',{})['qr']={'src':ref,'modules':int(size)}
    else:config.setdefault('share',{}).pop('qr',None)
    (output/'festival-config.js').write_text('window.FESTIVAL_CONFIG='+json.dumps(config,ensure_ascii=False,separators=(',',':'))+';\n')
    if args.target == 'xhs':
        entry = output / 'index.html'
        entry.write_text(entry.read_text().replace('platform-web.js', 'platform-xhs.js'))
    elif not preset and (ROOT/'web-assets/manifest.json').exists():
        manifest = json.loads((ROOT / 'web-assets' / 'manifest.json').read_text())
        large = {record['thumbnail']: record['large'] for record in manifest}
        shutil.copytree(ROOT / 'web-assets' / 'images', output / 'assets' / 'large')
        data_file = output / 'data.js'
        payload = json.loads(data_file.read_text().split('=', 1)[1].strip().removesuffix(';'))
        for artist in payload['artists'] + payload.get('previews', []):
            if artist['avatar'] in large: artist['avatarLarge'] = large[artist['avatar']]
            for album in artist['albums']:
                if album['cover'] in large: album['coverLarge'] = large[album['cover']]
        data_file.write_text('window.LINEUP_DATA=' + json.dumps(payload, ensure_ascii=False,
            separators=(',', ':')) + ';\n')
    # Pages caches scripts independently of HTML. A changed file gets a fresh URL.
    entry = output / 'index.html'
    def version(match):
        ref = match.group(2)
        digest = hashlib.sha256((output / ref).read_bytes()).hexdigest()[:12]
        return match.group(1) + ref + '?v=' + digest + match.group(3)
    entry.write_text(re.sub(r'((?:src|href)=")([.]/[^"?]+\.(?:js|css))(\")', version, entry.read_text()))
    check = References(); check.folder = output; check.feed((output / 'index.html').read_text())
    payload = json.loads((output / 'data.js').read_text().split('=', 1)[1].strip().removesuffix(';'))
    for artist in payload['artists'] + payload.get('previews', []):
        refs = [artist.get('avatar')] + [album['cover'] for album in artist.get('albums',[])]
        extras = [artist.get('avatarLarge')] + [album.get('coverLarge') for album in artist.get('albums',[])]
        if args.target == 'xhs' and (any(extras) or (output / 'assets' / 'large').exists()):
            raise ValueError('Web large images must not enter the offline bundle')
        for ref in [ref for ref in refs + extras if ref]:
            if not ref.startswith('assets/') or '..' in ref or not (output / ref).is_file():
                raise ValueError('Invalid image reference: ' + ref)
    files = sorted(p for p in output.rglob('*') if p.is_file())
    if args.target == 'xhs' and len(files) > 200: raise ValueError('More than 200 runtime files')
    for path in files:
        if path.suffix not in {'.html','.css','.js','.json','.svg','.webp','.jpg','.jpeg','.png','.gif','.woff','.woff2'}:
            raise ValueError('Unsupported runtime file: ' + str(path))
        if path.is_symlink(): raise ValueError('Symlinks are not allowed')
    if args.target == 'xhs':
        js = '\n'.join(p.read_text() for p in files if p.suffix == '.js')
        for pattern in [r'navigator\.clipboard', r'execCommand\s*\(', r'\bfetch\s*\(', r'XMLHttpRequest', r'new\s+(?:Worker|SharedWorker|WebSocket|EventSource)', r'window\.(?:open|prompt)\s*\(', r'\beval\s*\(', r'new\s+Function\s*\(', r'WebAssembly\.', r'\.download\s*=']:
            if re.search(pattern, js): raise ValueError('Forbidden container capability: ' + pattern)
        if re.search(r'<a\b[^>]*\bdownload', (output/'index.html').read_text()):
            raise ValueError('Downloads are not allowed in the offline container')
    archive = ROOT / 'dist' / (config.get('bundleName',config['id'])+'-' + args.target + '.zip')
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in files: z.write(path, path.relative_to(output))
    size = archive.stat().st_size
    if args.target == 'xhs' and size > 10*1024*1024: raise ValueError('ZIP exceeds 10 MiB')
    print(f'{args.target}: {len(files)} files, {size/1024/1024:.2f} MiB, {archive}')
    if args.target == 'xhs' and size > 2*1024*1024: print('WARN: above the recommended 2 MiB budget; images retained for readability.')

if __name__ == '__main__': main()
