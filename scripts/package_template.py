"""Package the reusable source kit, excluding Clockenflap artwork and profiles."""
from pathlib import Path
import shutil,zipfile,json,subprocess
from festival_config import load
ROOT=Path(__file__).resolve().parents[1]
kit=ROOT/'dist/festival-template'
if kit.exists():shutil.rmtree(kit)
kit.mkdir(parents=True)
preset=ROOT/'examples/weekender';config,data,schedule=load(ROOT,preset)
for name in ['index.html','style.css','festival.js','app.js','schedule.js','map.js','share-image.js','compat.js','platform-web.js','platform-xhs.js','icon.svg','LICENSE']:
    shutil.copy2(ROOT/name,kit/name)
script="const fs=require('fs'),vm=require('vm'),c={window:{}};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),c);c.window.LINEUP_LOCALES.intros={};console.log(JSON.stringify(c.window.LINEUP_LOCALES));"
locales=subprocess.run(['node','-e',script,str(ROOT/'locales.js')],capture_output=True,text=True,check=True,timeout=30).stdout.strip()
(kit/'locales.js').write_text('window.LINEUP_LOCALES='+locales+';\n')
for name,global_name,obj in [('festival-config','FESTIVAL_CONFIG',config),('data','LINEUP_DATA',data),('schedule-data','CF_SCHEDULE_DATA',schedule)]:
    (kit/(name+'.js')).write_text('window.'+global_name+'='+json.dumps(obj,ensure_ascii=False,indent=2)+';\n')
(kit/'scripts').mkdir();(kit/'docs').mkdir()
for name in ['build.py','festival_config.py','make-qr.js','package_template.py']:
    shutil.copy2(ROOT/'scripts'/name,kit/'scripts'/name)
shutil.copytree(ROOT/'scripts/vendor',kit/'scripts/vendor')
shutil.copytree(preset,kit/'examples/weekender');shutil.copytree(preset/'assets',kit/'assets')
shutil.copy2(ROOT/'docs/FESTIVAL-TEMPLATE.md',kit/'docs/FESTIVAL-TEMPLATE.md')
(kit/'README.md').write_text('# Festival template\n\n可复用的音乐节阵容、艺人介绍、想看、时间表和分享图。\n\n先读 [使用说明](docs/FESTIVAL-TEMPLATE.md)。默认资料是明确标注的虚构双日示例。\n\n```sh\npython3 scripts/build.py web\npython3 scripts/build.py xhs\n```\n\n也可以复制 examples/weekender，修改 JSON 后使用 --festival 构建。设置自己的 publicUrl 后启用 qr，构建会自动生成二维码。无需 npm install，无后端、运行时无网络依赖。Python 3.9+ 和 Node.js 18+ 用于构建。\n')
(kit/'AGENTS.md').write_text('# Festival template\n\nPreserve classic ES2017 scripts, local assets and platform adapters. Read docs/FESTIVAL-TEMPLATE.md before changing data. Keep artist and performance IDs stable. Do not invent official stage times or map coordinates. Build web and xhs, and verify desktop/mobile rendering before release. Demo records must remain clearly marked as fictional.\n')
archive=ROOT/'dist/festival-template.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for p in sorted(kit.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(kit))
print(str(archive)+' · '+str(archive.stat().st_size)+' bytes')
