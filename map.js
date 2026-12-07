/* Packaged festival map. No external requests or native APIs. */
(function(){
  'use strict';
  var festival=window.FESTIVAL;if(!festival.enabled('map'))return;
  var $=function(id){return document.getElementById(id);},app,zoom=1,busy=false,pending=null;
  var source=festival.config.map,key=source.key||[];
  function text(english,chinese){return app.language()==='en'?english:chinese;}
  function refresh(){
    if(!app)return;
    $('map-credit').textContent=festival.text((festival.config.labels||{}).mapCredit,app.language())||festival.mapCredit(app.language());$('map-key-list').parentNode.hidden=!key.length;
    var list=$('map-key-list');list.textContent='';
    key.forEach(function(pair){var row=document.createElement('div'),term=document.createElement('dt'),definition=document.createElement('dd');term.textContent=pair[0];definition.textContent=pair[1];row.appendChild(term);row.appendChild(definition);list.appendChild(row);});
    $('map-save').disabled=busy;
    $('map-save').textContent=busy?text('Preparing…','生成中…'):text('Save map','保存地图');
  }
  function setZoom(value,reset){
    var viewport=$('map-viewport'),image=$('festival-map'),before=image.getBoundingClientRect();
    var x=(viewport.scrollLeft+viewport.clientWidth/2-image.offsetLeft)/(before.width||1),y=(viewport.scrollTop+viewport.clientHeight/2)/(before.height||1);
    var fitWidth=Math.min(viewport.clientWidth,viewport.clientHeight*source.width/source.height);
    zoom=Math.max(1,Math.min(4,value));image.style.width=(fitWidth*zoom)+'px';
    $('map-scale').textContent=Math.round(zoom*100)+'%';$('map-zoom-out').disabled=zoom===1;$('map-zoom-in').disabled=zoom===4;
    viewport.scrollLeft=reset?0:x*image.getBoundingClientRect().width-viewport.clientWidth/2;
    viewport.scrollTop=reset?0:y*image.getBoundingClientRect().height-viewport.clientHeight/2;
  }
  function load(){
    if(pending)return pending;
    pending=new Promise(function(resolve,reject){
      var image=new Image();image.onload=function(){resolve(image);};image.onerror=function(){pending=null;reject(new Error('Map unavailable'));};image.src=source.local;
    });return pending;
  }
  async function save(){
    if(busy)return;busy=true;refresh();
    try{var image=await load(),canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;canvas.getContext('2d').drawImage(image,0,0);await app.presentCanvas(canvas,festival.name(app.language())+' · '+text('Festival map','场地地图'),festival.config.id+'-map.png',$('map-save'));}
    catch(error){app.toast(text('Could not load the map. Please try again.','地图加载失败，请再试一次。'));}
    finally{busy=false;refresh();}
  }
  window.CF_MAP={source:source,load:load,refresh:refresh,show:function(){setZoom(zoom);},init:function(api){
    app=api;$('map-heading').tabIndex=-1;$('festival-map').width=source.width;$('festival-map').height=source.height;$('festival-map').src=source.local;
    $('map-zoom-in').addEventListener('click',function(){setZoom(zoom+.5);});$('map-zoom-out').addEventListener('click',function(){setZoom(zoom-.5);});$('map-fit').addEventListener('click',function(){setZoom(1,true);});$('map-save').addEventListener('click',save);
    $('festival-map').addEventListener('error',function(){$('map-error').hidden=false;});$('festival-map').addEventListener('load',function(){$('map-error').hidden=true;});
    window.addEventListener('resize',function(){if(!$('map-panel').hidden)setZoom(zoom);});
    refresh();$('map-zoom-out').disabled=true;
  }};
}());
