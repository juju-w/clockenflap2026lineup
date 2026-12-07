"""Data loading and portable festival contracts. Standard library only."""
from pathlib import Path
from datetime import datetime,date,timedelta
import json,re

def script_data(path):
    return json.loads(path.read_text().split('=',1)[1].strip().removesuffix(';'))

def load(root,preset=None):
    if preset:
        config=json.loads((preset/'festival.json').read_text())
        data=json.loads((preset/'artists.json').read_text())
        schedule=json.loads((preset/'schedule.json').read_text()) if (preset/'schedule.json').exists() else dict(published=False,sets=[],stages=[],sources=[],artists=[])
    else:
        config=script_data(root/'festival-config.js');data=script_data(root/'data.js');schedule=script_data(root/'schedule-data.js')
    validate(config,data,schedule)
    return config,data,schedule

def assets(value):
    if isinstance(value,dict):
        for item in value.values():yield from assets(item)
    elif isinstance(value,list):
        for item in value:yield from assets(item)
    elif isinstance(value,str) and value.startswith('assets/'):yield value

def validate(c,data,schedule):
    def need(ok,message):
        if not ok:raise ValueError(message)
    need(c.get('schemaVersion')==1,'Unsupported festival schemaVersion')
    need(bool(re.fullmatch(r'[a-z0-9][a-z0-9-]*',c.get('id',''))),'Festival id must be a stable slug')
    if c.get('bundleName'):need(bool(re.fullmatch(r'[a-z0-9][a-z0-9-]*',c['bundleName'])),'Bundle name must be a stable slug')
    need(c.get('name') and c.get('year') and c.get('timezone'),'Name, year and IANA timezone are required')
    need(c.get('defaultLanguage','en') in ('en','zh'),'Language must be en or zh')
    days=c.get('days',[]);need(bool(days),'At least one festival day is required')
    day_map={d['id']:d for d in days};need(len(days)==len(day_map),'Duplicate festival day ids')
    for d in days:
        need(bool(re.fullmatch(r'[a-z0-9-]+',d['id'])),'Unsafe day id');date.fromisoformat(d['date']);need(d.get('short') and d.get('label') and d.get('shortDate'),'Day labels are required')
    need(len({d['date'] for d in days})==len(days),'Duplicate calendar dates')
    need([d['date'] for d in days]==sorted(d['date'] for d in days),'Festival days must be chronological')
    for value in c.get('theme',{}).values():need(bool(re.fullmatch(r'#[0-9a-fA-F]{6}',value)),'Theme colors must be six-digit hex')
    modules=c.get('modules',{});need(all(isinstance(v,bool) for v in modules.values()),'Module switches must be booleans')
    need(not modules.get('qr') or c.get('publicUrl','').startswith('https://'),'QR needs the deployed HTTPS publicUrl')
    artists=data.get('artists',[])+data.get('previews',[])+data.get('posterEntries',[])+schedule.get('artists',[])
    artist_map={a['id']:a for a in artists};need(len(artists)==len(artist_map),'Duplicate artist ids')
    need(bool(data.get('artists')),'At least one artist is required')
    for a in artists:
        need(bool(re.fullmatch(r'[a-z0-9]+',a['id'])),'Artist ids must use lowercase letters and digits')
        need(a.get('name'),'Artist name is required')
        if a.get('officialDay'):need(a['officialDay'] in day_map,'Unknown artist day '+a['id'])
    rows=c.get('poster',{}).get('rows')
    if rows:need(sum(len(row) for row in rows)==len(data['artists']) and all(re.fullmatch('[pcm]+',row) for row in rows),'Poster rows must account for every artist exactly once')
    if c.get('map'):
        need(c['map'].get('width',0)>0 and c['map'].get('height',0)>0 and c['map'].get('local'),'Map needs a local file and its real dimensions')
    for ref in assets([c,data,schedule]):need('..' not in Path(ref).parts and not Path(ref).is_absolute(),'Unsafe asset path '+ref)
    if not schedule.get('published'):return
    need(schedule.get('status')=='official' or (c.get('demo') and schedule.get('status')=='demo'),'Only official or explicitly fictional demo schedules can be published')
    stages={s['id'] for s in schedule['stages']};need(len(stages)==len(schedule['stages']),'Duplicate stages')
    sources={s['id'] for s in schedule['sources']};ids=set();intervals=[]
    for s in schedule['sets']:
        need(bool(re.fullmatch('[a-z0-9-]+',s['id'])),'Unsafe performance id');need(s['id'] not in ids,'Duplicate performance id');ids.add(s['id'])
        need(s['day'] in day_map and s['stageId'] in stages,'Unknown performance day or stage')
        need(s['sourceId'] in sources,'Performance requires a source reference')
        start,end=datetime.fromisoformat(s['start']),datetime.fromisoformat(s['end'])
        need(start.tzinfo is not None and end.tzinfo is not None and start<end,'Performance requires ordered timestamps with explicit offsets')
        base=date.fromisoformat(day_map[s['day']]['date']);need(base<=start.date()<=base+timedelta(days=1),'Performance is outside its festival day')
        need(end-start<=timedelta(hours=24),'Performance duration exceeds 24 hours')
        for artist_id in s['artistIds']:
            need(artist_id in artist_map,'Unknown performance artist '+artist_id)
        need(s['artistId'] in s['artistIds'],'Primary artist must be in artistIds')
        for stage,old_start,old_end in intervals:
            need(stage!=s['stageId'] or end<=old_start or start>=old_end,'Two performances overlap on the same stage')
        intervals.append((s['stageId'],start,end))
