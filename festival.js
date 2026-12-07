/* Shared festival configuration and feature boundaries. Classic ES2017. */
(function(){
 'use strict';
 var config=window.FESTIVAL_CONFIG;
 if(!config||config.schemaVersion!==1||!config.id||!config.days||!config.days.length)throw new Error('A festival configuration with dated days is required');
 config.author=config.author||'';
 var ids=config.days.map(function(d){return d.id;}),days={},theme=Object.assign({forest:'#002c24',mint:'#00d9b4',coral:'#ffa3ad',paper:'#faead4',ink:'#002c24'},config.theme);
 function blend(a,b,mix){var n=function(hex,i){return parseInt(hex.slice(i,i+2),16);};return '#'+[1,3,5].map(function(i){return Math.round(n(a,i)*(1-mix)+n(b,i)*mix).toString(16).padStart(2,'0');}).join('');}
 theme.panel=theme.panel||blend(theme.forest,theme.paper,.08);theme.surface=theme.surface||blend(theme.forest,theme.paper,.04);theme.border=theme.border||blend(theme.forest,theme.paper,.23);
 config.days.forEach(function(day,index){days[day.id]=day;day.color=day.color||[theme.coral,theme.mint,'#fff08c'][index%3];});
 var storage=Object.assign({wishlist:config.id+'-wishlist',sets:config.id+'-sets',language:config.id+'-language'},config.storage);
 function text(value,language){return typeof value==='string'?value:(value&&(value[language]||value.en||value.zh))||'';}
 function name(language){return text(config.name,language);}
 function enabled(module){
  if((config.modules||{})[module]===false)return false;
  if(module==='schedule')return !!(window.CF_SCHEDULE_DATA&&window.CF_SCHEDULE_DATA.published&&window.CF_SCHEDULE_DATA.sets.length&&window.CF_SCHEDULE_DATA.stages.length);
  if(module==='map')return !!(config.map&&config.map.local);
  if(module==='qr')return enabled('share')&&!!(config.share&&config.share.qr&&config.publicUrl);
  if(module==='share')return enabled('wishlist');
  return true;
 }
 function dayLabel(id,language,short){var day=days[id];if(!day)return language==='en'?'Date TBA':'日期待公布';return short?text(day.short,language):text(day.label,language);}
 function banner(language){if(config.demo)return language==='en'?'TEMPLATE DEMO · FICTIONAL PROGRAMME':'模板演示 · 虚构艺人与时间';return (name(language)+' '+config.year+'  /  '+text(config.location,language)).toUpperCase();}
 function plannerUrl(){if(!config.publicUrl)return '';var url=new URL(config.publicUrl);url.hash='';url.searchParams.set('view',enabled('schedule')?'schedule':'lineup');return url.href;}
 function checkedMap(language){var map=config.map||{};return 'Map © '+(map.credit||name(language))+(map.checked?' · '+map.checked:'');}
 function fitTitle(){var title=document.querySelector('.poster-title');if(!title||!title.clientWidth)return;title.style.fontSize='';if(title.scrollWidth>title.clientWidth)title.style.fontSize=Math.floor(parseFloat(getComputedStyle(title).fontSize)*title.clientWidth/title.scrollWidth)+'px';}
 function apply(language,locales){
  var $=function(id){return document.getElementById(id);};
  document.title=config.siteTitle||name(language)+' '+config.year;
  var meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=theme.forest;
  document.querySelector('meta[name=description]').content=text(config.description,language)||name(language)+' '+config.year+' · Lineup and personal timetable';
  Object.keys(theme).forEach(function(key){document.documentElement.style.setProperty('--'+key,theme[key]);});
  if(!enabled('share'))document.getElementById('plan-lineup').textContent=language==='en'?'Pick artists':'选艺人';
  document.querySelector('.wordmark').textContent=config.wordmark||name(language);
  document.querySelector('.poster-title').textContent=name(language);
  document.querySelector('.poster-date').textContent=text(config.dates,language);document.querySelector('.poster-date').dateTime=config.days[0].date;
  document.querySelectorAll('[data-festival-name]').forEach(function(node){node.textContent=name(language).toUpperCase()+' '+config.year;});
  document.querySelector('[data-festival-map-meta]').textContent=text(config.dates,language)+' · '+text(config.venue,language);
  document.querySelectorAll('[data-module]').forEach(function(node){node.hidden=!enabled(node.dataset.module);});
  document.querySelectorAll('[data-view]').forEach(function(node){node.hidden=node.dataset.view!=='lineup'&&!enabled(node.dataset.view);});
  document.querySelector('.view-tabs').hidden=!enabled('schedule')&&!enabled('map');
  var art=config.poster||{};
  [['.masthead-meta img',art.headerArt],['.poster-ground',art.footerArt]].forEach(function(pair){var image=document.querySelector(pair[0]);image.hidden=!pair[1];if(pair[1]&&image.getAttribute('src')!==pair[1])image.src=pair[1];});
  if(config.demo){$('festival-demo').hidden=false;$('festival-demo').textContent=language==='en'?'Template demo · fictional artists and times':'模板演示 · 艺人和时间均为虚构';}
  document.querySelector('.bottom-rail>[data-i18n=creator]').textContent=(config.author?config.author+' · ':'')+(language==='en'?'Fan-made':'乐迷制作');
 }
 window.FESTIVAL={config:config,dayIds:ids,days:days,theme:theme,storage:storage,text:text,name:name,enabled:enabled,dayLabel:dayLabel,banner:banner,plannerUrl:plannerUrl,mapCredit:checkedMap,fitTitle:fitTitle,apply:apply};
}());
