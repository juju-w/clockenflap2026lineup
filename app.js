(function(){
  'use strict';
  var festival=window.FESTIVAL,config=festival.config,dayIds=festival.dayIds;
  var data=window.LINEUP_DATA,artists=data.artists,byId={},selectedDay='all',activeId=null,hoverTimer=null,hovered=null,hoverPoint=null,lastFocus=null,mediaFocus=null,wishFocus=null;
  var previews=data.previews||[];
  var posterProgrammes=data.posterProgrammes||[];
  var $=function(id){return document.getElementById(id);};
  var days=festival.days;
  var billingRows=(config.poster&&config.poster.rows)||[],rowSizes=(config.poster&&config.poster.sizes)||[];
  if(!billingRows.length){for(var i=0;i<artists.length;){var count=Math.min(i<3?3:4,artists.length-i);billingRows.push('pcm'.repeat(2).slice(0,count));i+=count;rowSizes.push(i<=3?61:Math.max(25,48-billingRows.length*2));}}
  var rows=[],offset=0,posterColors={m:'mint',c:'coral',p:'cream'};
  billingRows.forEach(function(colors){
    rows.push(artists.slice(offset,offset+colors.length).map(function(artist,column){
      return [artist.id,posterColors[colors.charAt(column)]];
    }));
    offset+=colors.length;
  });
  var programmeIds=[];
  posterProgrammes.forEach(function(group){
    group.forEach(function(row){
      rows.push(row.map(function(id,column){
        programmeIds.push(id);
        return [id,posterColors['mcp'.charAt(column%3)]];
      }));
    });
  });
  var wishlist={},language=config.defaultLanguage||'en',locales=window.LINEUP_LOCALES;
  ['en','zh'].forEach(function(lang){Object.keys(config.labels||{}).forEach(function(key){locales[lang][key]=festival.text(config.labels[key],lang);});});
  var schedule=festival.enabled('schedule')?window.CF_SCHEDULE:null,setOverrides=readSetOverrides();
  var wishVersion=0,setVersion=0,wishWrite=Promise.resolve(),setWrite=Promise.resolve();
  try{if(localStorage.getItem(festival.storage.language)==='zh')language='zh';}catch(e){}
  var reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  var hoverRequested=null,hoverGeneration=0,hoverFrame=0,hoverAnimation=null,hoverSide=1,hoverSize={width:280,height:360},hoverCurrent=null,hoverTarget=null,hoverTime=0;
  var wishDay='all',wishMode='browse',shareDays=dayIds.reduce(function(o,id){o[id]=true;return o;},{}),removedWish=null,exportURL=null,exportImage=null,exporting=false,exportGeneration=0;
  var artworkRequests=new WeakMap(),artworkPreloads={};
  var layerMotions=new WeakMap(),artistSwitch=0,displayedId=null,contentMotion=null,copyState='';
  var touchPress=null,touchTimer=null,blockedTouchClick=null,blockedTouchUntil=0;
  function t(key){return locales[language][key];}
  function intro(a){return language==='en'?locales.intros[a.id]:a.intro;}
  function genres(a){return a.genres.map(function(g){return language==='en'?(locales.genres[g]||g):g;}).join(' · ');}
  function dayLabel(day){return festival.dayLabel(day,language,true)+' '+(days[day]?days[day].shortDate:'');}
  function applyLanguage(){
    document.documentElement.lang=language==='en'?'en':'zh-CN';
    document.querySelectorAll('[data-i18n]').forEach(function(n){var key=n.dataset.i18n;if(window.CF_PLATFORM.target==='xhs'){if(key==='download')key='saveToAlbum';if(key==='saveHint')key='saveAlbumHint';}n.textContent=t(key);});
    document.querySelectorAll('[data-i18n-html]').forEach(function(n){n.innerHTML=t(n.dataset.i18nHtml);});
    document.querySelectorAll('[data-i18n-aria]').forEach(function(n){n.setAttribute('aria-label',t(n.dataset.i18nAria));});
    document.querySelectorAll('[data-i18n-alt]').forEach(function(n){n.alt=t(n.dataset.i18nAlt);});
    document.querySelectorAll('[data-language]').forEach(function(n){n.setAttribute('aria-pressed',String(n.dataset.language===language));});
    $('lineup').querySelectorAll('[data-artist]').forEach(function(button){
      var a=byId[button.dataset.artist];
      button.firstChild.nodeValue=displayName(a);
      button.setAttribute('aria-label',displayName(a)+', '+dayText(a)+', '+t('artistAction'));
    });
    if(activeId){if(displayedId)localizeArtist(byId[displayedId]);refreshWant();}
    if(hovered){fillHover(byId[hovered]);measureHover();}
    if(!$('wishlist-layer').hidden)renderWishlist();
    $('media-art').dataset.imageFallback=t('imageUnavailable');
    $('copy-album').textContent=t(copyState==='success'?'copied':'copy');
    $('copy-message').textContent=copyState?t(copyState==='success'?'copySuccess':'copyFallback'):'';
    requestAnimationFrame(fitPoster);
    if(schedule)schedule.refresh();
    if(window.CF_MAP)window.CF_MAP.refresh();
    festival.apply(language,locales);
    document.querySelector('.wishlist-note').textContent=schedule?t('pending'):t('schedulePending');
  }
  // Only transform/opacity are animated. Cancelled exits cannot hide a reopened layer.
  function animate(node,frames,duration,easing){
    if(!node.animate)return {finished:Promise.resolve(),cancel:function(){}};
    var animation=node.animate(frames,{duration:reduceMotion.matches?0:duration,easing:easing||'cubic-bezier(.22,1,.36,1)',fill:'both'});
    if(animation.finished)return animation;
    var timer,resolve,reject,finished=new Promise(function(ok,fail){resolve=ok;reject=fail;});
    timer=setTimeout(resolve,reduceMotion.matches?0:duration);
    return {finished:finished,cancel:function(){clearTimeout(timer);animation.cancel();reject(new Error('Cancelled'));}};
  }
  function revealLayer(layer){
    var previous=layerMotions.get(layer);if(previous)previous.forEach(function(a){a.cancel();});
    layer.hidden=false;layer.inert=false;layer.classList.remove('is-closing');document.body.classList.add('has-modal');
    var scrim=layer.querySelector('.scrim'),dialog=layer.querySelector('[role=dialog]');
    var animations=[animate(scrim,[{opacity:0},{opacity:1}],260),animate(dialog,[{opacity:0,transform:'translateY(18px) scale(.975)'},{opacity:1,transform:'translateY(0) scale(1)'}],420)];
    layerMotions.set(layer,animations);
    animations.forEach(function(a){a.finished.then(function(){a.cancel();},function(){});});
  }
  function dismissLayer(layer,done){
    if(layer.hidden||layer.inert)return;
    var dialog=layer.querySelector('[role=dialog]'),scrim=layer.querySelector('.scrim');
    var pose=getComputedStyle(dialog),start={opacity:pose.opacity,transform:pose.transform},startOpacity=getComputedStyle(scrim).opacity;
    var previous=layerMotions.get(layer);if(previous)previous.forEach(function(a){a.cancel();});
    layer.inert=true;layer.classList.add('is-closing');
    var animations=[animate(scrim,[{opacity:startOpacity},{opacity:0}],180),animate(dialog,[start,{opacity:0,transform:'translateY(10px) scale(.985)'}],180,'cubic-bezier(.4,0,1,1)')];
    layerMotions.set(layer,animations);
    Promise.all(animations.map(function(a){return a.finished;})).then(function(){
      if(layerMotions.get(layer)!==animations)return;
      layer.hidden=true;layer.inert=false;animations.forEach(function(a){a.cancel();});syncScroll();if(done)done();
    },function(){});
  }
  artists.concat(previews,data.posterEntries||[]).forEach(function(a){a.genres=a.genres||[];a.albums=a.albums||[];a.intro=a.intro||'';if(a.introEn)locales.intros[a.id]=a.introEn;byId[a.id]=a;});
  if(schedule){
    schedule.data.artists.forEach(function(a){byId[a.id]=a;locales.intros[a.id]=a.introEn;});
    Object.keys(schedule.artistSets).forEach(function(id){
      var a=byId[id];if(!a)return;
      var dates=schedule.artistSets[id].map(function(s){return s.day;});
      if(dates.every(function(d){return d===dates[0];}))a.officialDay=dates[0];
      if(artists.indexOf(a)<0)artists.push(a);
    });
  }
  function readWishlist(){var next={};try{var stored=JSON.parse(localStorage.getItem(festival.storage.wishlist)||'[]');if(Array.isArray(stored))stored.forEach(function(id){if(byId[id]&&byId[id].officialDay)next[id]=true;});return next;}catch(e){return Object.assign({},wishlist);}}
  wishlist=readWishlist();
  /* Persist to Storage JS API (9.46+) with a localStorage mirror for sync reads/fallback. */
  function persistWishlist(){
    var ids=Object.keys(wishlist);++wishVersion;
    try{localStorage.setItem(festival.storage.wishlist,JSON.stringify(ids));}catch(e){}
    if(window.CF_CAP)wishWrite=wishWrite.catch(function(){}).then(function(){return window.CF_CAP.storageSet(festival.storage.wishlist,ids);});
  }
  function hydrateWishlist(){
    if(!window.CF_CAP)return;
    var wishAtStart=wishVersion,setsAtStart=setVersion;
    Promise.all([window.CF_CAP.storageGet(festival.storage.wishlist),window.CF_CAP.storageGet(festival.storage.sets)]).then(function(stored){
      if(Array.isArray(stored[0])&&wishVersion===wishAtStart){
        var next={};stored[0].forEach(function(id){if(byId[id]&&byId[id].officialDay)next[id]=true;});wishlist=next;
        try{localStorage.setItem(festival.storage.wishlist,JSON.stringify(Object.keys(wishlist)));}catch(e){}
      }
      if(schedule&&stored[1]&&typeof stored[1]==='object'&&!Array.isArray(stored[1])&&setVersion===setsAtStart){
        setOverrides=validSetOverrides(stored[1]);try{localStorage.setItem(festival.storage.sets,JSON.stringify(setOverrides));}catch(e){}
      }
      updatePoster();if(activeId)refreshWant();if(!$('wishlist-layer').hidden)renderWishlist();if(schedule)schedule.refresh();
    });
  }
  var shareReady=false;
  function refreshShareVisibility(){var ok=festival.enabled('share')&&!!(window.CF_PLATFORM.canShare&&window.CF_PLATFORM.canShare())&&(window.CF_PLATFORM.target==='web'||shareReady);$('share-card').hidden=!ok;if(exportImage&&window.CF_PLATFORM.target==='xhs')$('share-lineup-image').hidden=!ok;}
  function displayName(a){if(language==='zh'&&a.nameZh)return a.nameZh;if(config.poster&&config.poster.names&&config.poster.names[a.id])return config.poster.names[a.id];return a.name.toUpperCase();}
  function dayText(a){return a.previewDay?dayLabel(a.previewDay)+' · '+t('unconfirmed'):a.officialDay?dayLabel(a.officialDay):t('datePending');}

  function renderPoster(){
    var lineup=$('lineup');
    var mainRows=billingRows.length,otherRows=posterProgrammes.length?posterProgrammes[0].length:0;
    rows.forEach(function(row,index){
      var line=document.createElement('div');line.className='lineup-row';line.dataset.row=index;
      if(index>=mainRows)line.classList.add('programme-row');
      if(index===mainRows||index===mainRows+otherRows)line.classList.add('programme-start');
      row.forEach(function(spec,i){
        var a=byId[spec[0]],button=document.createElement('button');button.type='button';button.className='artist-name '+spec[1];button.dataset.artist=a.id;
        button.appendChild(document.createTextNode(displayName(a)));button.setAttribute('aria-haspopup','dialog');button.disabled=!festival.enabled('artistDetails');
        if(a.previewDay){
          var mark=document.createElement('sup');mark.className='lineup-mark';mark.textContent='*';mark.setAttribute('aria-hidden','true');button.appendChild(mark);
        }
        button.addEventListener('pointerenter',function(event){if(event.pointerType==='touch'||event.pointerType==='pen'||!window.matchMedia('(hover: hover)').matches)return;queueHover(a,button,event);});
        button.addEventListener('pointermove',function(event){if(event.pointerType==='touch'||event.pointerType==='pen')return;if(hoverRequested!==a.id)return;if(hovered===a.id)positionHover(event.clientX,event.clientY);else hoverPoint={x:event.clientX,y:event.clientY};});
        button.addEventListener('pointerleave',function(event){if(event.pointerType!=='touch'&&event.pointerType!=='pen')scheduleHoverHide();});
        button.addEventListener('focus',function(){if(window.matchMedia('(hover: hover)').matches&&window.CF_COMPAT.focusVisible(button)){var rect=button.getBoundingClientRect();queueHover(a,button,{clientX:rect.right,clientY:rect.top+rect.height/2});}});
        button.addEventListener('blur',scheduleHoverHide);
        bindTouchPreview(a,button);
        button.addEventListener('click',function(event){activateArtist(a,event);});
        if(i){var dot=document.createElement('span');dot.className='separator mint';dot.textContent='•';dot.setAttribute('aria-hidden','true');line.appendChild(dot);}
        line.appendChild(button);
      });
      lineup.appendChild(line);
    });updatePoster();fitPoster();
  }
  function fitPoster(){
    festival.fitTitle();
    var lineup=$('lineup'),layout=getComputedStyle(lineup),mobile=window.innerWidth<=600;
    var noGap=document.documentElement.classList.contains('no-flex-gap');
    var scale=Math.min(1,(lineup.clientWidth-parseFloat(layout.paddingLeft)-parseFloat(layout.paddingRight))/1100);
    lineup.querySelectorAll('.lineup-row').forEach(function(line,index){
      if(!line.offsetWidth)return;
      var rowStyle=getComputedStyle(line);
      var available=line.clientWidth-parseFloat(rowStyle.paddingLeft)-parseFloat(rowStyle.paddingRight);
      if(mobile&&noGap)available-=16;
      var size=line.classList.contains('programme-row')?(mobile?14:Math.max(16,Math.floor(20*scale))):
        mobile?(index===0?30:index<3?22:index<8?19:17):Math.max(20,Math.floor((rowSizes[index]||28)*scale));
      line.style.fontSize=size+'px';
      var buttons=line.querySelectorAll('.artist-name');
      buttons.forEach(function(button){button.style.fontSize='';});
      if(mobile){
        buttons.forEach(function(button){
          if(button.scrollWidth>available){
            var fontSize=parseFloat(getComputedStyle(button).fontSize);
            button.style.fontSize=Math.floor(fontSize*available/button.scrollWidth)+'px';
          }
        });
        return;
      }
      var children=Array.from(line.children);
      var measured=children.reduce(function(width,node){
        var style=getComputedStyle(node);
        return width+node.getBoundingClientRect().width+(noGap?(parseFloat(style.marginLeft)||0)+(parseFloat(style.marginRight)||0):0);
      },0);
      if(!noGap)measured+=Math.max(0,children.length-1)*(parseFloat(getComputedStyle(line).columnGap)||0);
      if(measured>available)line.style.fontSize=Math.floor(size*available/measured*.994)+'px';
    });
  }
  function updatePoster(){
    $('lineup').querySelectorAll('[data-artist]').forEach(function(button){
      var a=byId[button.dataset.artist],day=a.officialDay||a.previewDay;
      button.classList.toggle('is-wanted',!!wishlist[a.id]);
      button.classList.toggle('is-dimmed',selectedDay!=='all'&&day!==selectedDay);
    });
    $('lineup').classList.toggle('is-filtered',selectedDay!=='all');
    $('wish-count').textContent=Object.keys(wishlist).length;
  }
  function fillHover(a){
    $('hover-photo').alt=a.name;$('hover-name').textContent=displayName(a);$('hover-day').textContent=dayText(a);
    $('hover-genres').textContent=genres(a);
    var text=intro(a)||t('posterEntry'),firstSentence=text.match(/^.*?[.!?](?:\s|$)/),sentence=language==='en'?(firstSentence?firstSentence[0].trim():text):text.split('。')[0]+'。';
    $('hover-intro').textContent=sentence;
    $('hover-card').querySelector('.hover-open>span').textContent=t($('hover-card').classList.contains('is-touch-preview')?'touchRelease':'hoverOpen');
  }
  // Keep the browser's vertical scrolling; a hold is cancelled before it becomes a swipe.
  function activateArtist(a,event){
    if(event.detail!==0&&blockedTouchClick===a.id&&Date.now()<blockedTouchUntil){event.preventDefault();return;}
    openArtist(a.id);
  }
  function bindTouchPreview(a,button){
    button.addEventListener('pointerdown',function(event){
      if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
      if(event.isPrimary===false){finishTouchPreview(true);return;}
      finishTouchPreview(true);blockedTouchClick=null;blockedTouchUntil=0;
      touchPress={id:a.id,pointerId:event.pointerId,button:button,x:event.clientX,y:event.clientY,held:false};
      var press=touchPress;button.classList.add('is-pressing');warmArtistArtwork(a);
      touchTimer=setTimeout(function(){
        touchTimer=null;if(touchPress!==press)return;
        press.held=true;blockedTouchClick=a.id;blockedTouchUntil=Date.now()+1000;
        queueHover(a,button,{clientX:press.x,clientY:press.y,pointerType:'touch'});
      },380);
    });
    button.addEventListener('contextmenu',function(event){event.preventDefault();});
  }
  function moveTouchPreview(event){
    if(!touchPress||event.pointerId!==touchPress.pointerId)return;
    if(Math.abs(event.clientX-touchPress.x)+Math.abs(event.clientY-touchPress.y)>12)finishTouchPreview(true);
  }
  function finishTouchPreview(cancelled,event){
    if(!touchPress||(event&&event.pointerId!==touchPress.pointerId))return;
    var press=touchPress;touchPress=null;clearTimeout(touchTimer);touchTimer=null;
    press.button.classList.remove('is-pressing');
    if(press.held||cancelled){blockedTouchClick=press.id;blockedTouchUntil=Date.now()+1000;hideHover(true);}
  }
  function measureHover(){var card=$('hover-card');hoverSize={width:card.offsetWidth,height:card.offsetHeight};}
  function queueHover(a,button,event){
    if(hoverRequested===a.id){
      hoverPoint={x:event.clientX,y:event.clientY};
      if(hovered===a.id)positionHover(hoverPoint.x,hoverPoint.y);
      return;
    }
    var switching=!!hoverRequested||!$('hover-card').hidden;
    // A new target never carries the previous artist's card or image pixels.
    hideHover();warmArtistArtwork(a);hoverRequested=a.id;
    $('hover-card').classList.toggle('is-touch-preview',event.pointerType==='touch');
    var generation=hoverGeneration,ready=false,elapsed=false,started=false;
    hoverPoint={x:event.clientX,y:event.clientY};
    var photo=document.createElement('img');photo.id='hover-photo';photo.alt=a.name;photo.decoding='async';
    var previous=$('hover-photo');previous.parentNode.replaceChild(photo,previous);
    function current(){return generation===hoverGeneration&&hoverRequested===a.id&&!activeId&&$('wishlist-layer').hidden;}
    function show(){
      if(!ready||!elapsed||!current())return;
      hovered=a.id;button.classList.add('is-hovered');fillHover(a);
      $('hover-card').dataset.artist=a.id;$('hover-card').hidden=false;measureHover();
      hoverSide=hoverPoint.x+hoverSize.width+40>window.innerWidth?-1:1;
      positionHover(hoverPoint.x,hoverPoint.y,true);
      hoverAnimation=animate($('hover-card'),[{opacity:0},{opacity:1}],150);
    }
    function loaded(ok){
      if(started)return;started=true;
      var decoded=ok&&photo.decode?photo.decode().catch(function(){return null;}):Promise.resolve();
      decoded.then(function(){
        if(!current())return;
        if(!ok||!photo.naturalWidth){hideHover();return;}
        ready=true;show();
      });
    }
    if(a.avatar){
      photo.onload=function(){loaded(true);};photo.onerror=function(){loaded(false);};
      photo.src=a.avatar;if(photo.complete)loaded(photo.naturalWidth>0);
    }else{
      photo.hidden=true;ready=true;
    }
    hoverTimer=setTimeout(function(){hoverTimer=null;elapsed=true;show();},switching?0:65);
  }
  function positionHover(x,y,snap){
    hoverPoint={x:x,y:y};
    if($('hover-card').classList.contains('is-touch-preview')){
      var above=y-hoverSize.height-32,top=above>=16?above:y+42;
      hoverTarget={x:Math.max(16,Math.min(x-hoverSize.width/2,window.innerWidth-hoverSize.width-16)),y:Math.max(16,Math.min(top,window.innerHeight-hoverSize.height-16))};
      hoverCurrent={x:hoverTarget.x,y:hoverTarget.y};paintHover();return;
    }
    var left=hoverSide===1?x+26:x-hoverSize.width-26;
    hoverTarget={x:Math.max(16,Math.min(left,window.innerWidth-hoverSize.width-16)),y:Math.max(16,Math.min(y+18,window.innerHeight-hoverSize.height-16))};
    if(snap||!hoverCurrent){hoverCurrent={x:hoverTarget.x,y:hoverTarget.y};paintHover();}
    if(!hoverFrame){hoverTime=0;hoverFrame=requestAnimationFrame(trackHover);}
  }
  function paintHover(){$('hover-card').style.transform='translate3d('+hoverCurrent.x+'px,'+hoverCurrent.y+'px,0) rotate(2deg)';}
  function trackHover(time){
    hoverFrame=0;if(!hoverTarget||$('hover-card').hidden)return;
    var dt=hoverTime?Math.min(64,time-hoverTime):16;hoverTime=time;
    var ease=reduceMotion.matches?1:1-Math.exp(-dt/65);
    hoverCurrent.x+=(hoverTarget.x-hoverCurrent.x)*ease;hoverCurrent.y+=(hoverTarget.y-hoverCurrent.y)*ease;paintHover();
    if(Math.abs(hoverTarget.x-hoverCurrent.x)+Math.abs(hoverTarget.y-hoverCurrent.y)>.25)hoverFrame=requestAnimationFrame(trackHover);
  }
  function scheduleHoverHide(){hideHover(true);}
  function hideHover(soft){
    ++hoverGeneration;clearTimeout(hoverTimer);hoverTimer=null;
    cancelAnimationFrame(hoverFrame);hoverFrame=0;
    hovered=null;hoverRequested=null;hoverPoint=null;hoverTarget=null;
    document.querySelectorAll('.is-hovered').forEach(function(b){b.classList.remove('is-hovered');});
    var card=$('hover-card'),opacity=card.hidden?0:getComputedStyle(card).opacity;
    if(hoverAnimation)hoverAnimation.cancel();
    if(soft&&!card.hidden){
      var closing=hoverAnimation=animate(card,[{opacity:opacity},{opacity:0}],90);
      closing.finished.then(function(){if(hoverAnimation===closing){card.hidden=true;hoverCurrent=null;closing.cancel();}},function(){});
    }else{card.hidden=true;hoverCurrent=null;}
  }
  // Keep artwork transparent until its pixels are decoded. Tokens ignore stale loads.
  function revealArtwork(image,src,frame){
    var ticket={started:false};artworkRequests.set(image,ticket);
    image.classList.remove('is-ready');image.classList.remove('has-image-error');
    if(frame){frame.dataset.imageStatus='pending';frame.dataset.imageFallback=t('imageUnavailable');}
    function finish(ok){
      if(ticket.started)return;ticket.started=true;
      var decoded=ok&&image.decode?image.decode().catch(function(){return null;}):Promise.resolve();
      decoded.then(function(){
        if(artworkRequests.get(image)!==ticket||!document.documentElement.contains(image)||image.getAttribute('src')!==src)return;
        if(!ok||!image.naturalWidth){image.classList.add('has-image-error');if(frame)frame.dataset.imageStatus='error';return;}
        // Two frames establish the hidden pose even when the image is cached.
        requestAnimationFrame(function(){requestAnimationFrame(function(){
          if(artworkRequests.get(image)!==ticket||!document.documentElement.contains(image))return;
          image.classList.add('is-ready');if(frame)frame.dataset.imageStatus='ready';
        });});
      });
    }
    image.onload=function(){finish(true);};image.onerror=function(){finish(false);};
    image.decoding='async';image.src=src;
    if(image.complete)finish(image.naturalWidth>0);
  }
  function warmArtistArtwork(a){
    [a.avatar].concat(a.albums.map(function(album){return album.cover;})).filter(Boolean).forEach(function(src){
      if(artworkPreloads[src])return;
      var image=new Image();artworkPreloads[src]=true;image.decoding='async';image.src=src;
      if(image.decode)image.decode().catch(function(){});
    });
  }
  function localizeArtist(a){
    $('artist-name').textContent=displayName(a);$('artist-photo').alt=a.name+t('photo');$('artist-day').textContent=dayText(a);$('artist-genres').textContent=genres(a);$('artist-intro').textContent=intro(a)||t('posterEntry');
    $('artist-genres').hidden=!a.genres.length;
    var appearances=schedule?schedule.artistSets[a.id]||[]:[];
    $('schedule-note').hidden=!appearances.length&&!a.previewDay;
    $('schedule-note').textContent=appearances.length?appearances.map(function(set){return dayLabel(set.day)+' · '+festival.text(schedule.stages[set.stageId].name,language)+' · '+schedule.time(set);}).join(' / '):t(a.previewDay?'previewNote':'pending');
    $('listening-note').textContent=a.listeningNote?a.listeningNote[language]:'';
    $('listening-note').hidden=!a.listeningNote;
    $('album-hint').hidden=!a.albums.length;
    $('album-list').querySelectorAll('.album-sleeve').forEach(function(button,i){var album=a.albums[i];button.setAttribute('aria-label',a.name+' — '+album.title+': '+t('hoverOpen'));button.querySelector('img').alt=album.title+t('cover');button.querySelector('.album-art').dataset.imageFallback=t('imageUnavailable');});
  }
  function fillArtist(a){
    displayedId=a.id;
    $('enlarge-portrait').hidden=!a.avatar;
    if(a.avatar)$('artist-photo').src=a.avatar;else $('artist-photo').removeAttribute('src');
    $('artist-name').classList.toggle('long-name',a.name.length>22);
    $('artist-want').hidden=!a.officialDay||!festival.enabled('wishlist');
    $('artist-dialog').querySelector('.artist-pager').hidden=!!a.previewDay;
    var listening=window.CF_PLATFORM.openListening?a.listening||[]:[];
    $('album-section').hidden=!festival.enabled('albums')||!(a.albums.length||listening.length||a.listeningNote);
    $('album-list').textContent='';
    var links=$('listening-links');links.textContent='';links.hidden=!listening.length;
    listening.forEach(function(item){
      var button=document.createElement('button');button.type='button';
      button.textContent=item.title;button.setAttribute('aria-label',item.title);
      button.addEventListener('click',function(){window.CF_PLATFORM.openListening(item.url);});
      links.appendChild(button);
    });
    a.albums.forEach(function(album,index){
      var button=document.createElement('button');button.type='button';button.className='album-sleeve';
      var frame=document.createElement('span');frame.className='album-art';
      var image=document.createElement('img');image.className='album-cover';image.width=480;image.height=480;image.style.setProperty('--artwork-delay',(index*65)+'ms');frame.appendChild(image);
      var title=document.createElement('strong');title.textContent=album.title;var year=document.createElement('small');year.textContent=album.year;
      button.appendChild(frame);button.appendChild(title);button.appendChild(year);button.addEventListener('click',function(){openMedia(album.coverLarge||album.cover,a.name+' — '+album.title,true,button);});$('album-list').appendChild(button);revealArtwork(image,album.cover,frame);
    });
    localizeArtist(a);refreshWant();$('artist-dialog').scrollTop=0;
    // Warm neighbouring portraits and covers ahead of arrow navigation.
    var index=artists.indexOf(a);if(index>=0)[artists[(index+1)%artists.length],artists[(index-1+artists.length)%artists.length]].forEach(warmArtistArtwork);
  }
  function openArtist(id,fromHash){
    if(!festival.enabled('artistDetails'))return;
    var a=byId[id];if(!a)return;
    var switching=activeId&&activeId!==id&&!$('artist-layer').inert;
    if(activeId===id&&!$('artist-layer').hidden)return;
    hideHover();if(!activeId)lastFocus=document.activeElement;
    activeId=id;var token=++artistSwitch;
    $('back-to-wishlist').hidden=$('wishlist-layer').hidden||$('wishlist-layer').inert;$('artist-dialog').classList.toggle('from-wishlist',!$('back-to-wishlist').hidden);
    if(contentMotion)contentMotion.cancel();
    if(!fromHash&&location.hash!=='#artist-'+id)updateHistory('pushState',{artist:id},'#artist-'+id);
    var content=document.querySelector('.artist-content');
    if(switching){
      contentMotion=animate(content,[{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(-8px)'}],100);
      contentMotion.finished.then(function(){
        if(token!==artistSwitch)return;fillArtist(a);contentMotion.cancel();
        contentMotion=animate(content,[{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'translateX(0)'}],280);
        contentMotion.finished.then(function(){if(token===artistSwitch)contentMotion.cancel();},function(){});
      },function(){});
    }else{
      fillArtist(a);revealLayer($('artist-layer'));requestAnimationFrame(function(){$('close-artist').focus({preventScroll:true});});
    }
  }
  function closeArtist(fromHash){
    if(!activeId)return;var id=activeId;activeId=null;++artistSwitch;if(contentMotion)contentMotion.cancel();
    if(!fromHash&&location.hash.indexOf('#artist-')===0)updateHistory('replaceState',null,location.pathname+location.search);
    dismissLayer($('artist-layer'),function(){
      var focus=(lastFocus&&document.contains(lastFocus)&&lastFocus.offsetParent!==null)?lastFocus:document.querySelector('[data-artist="'+id+'"]');
      if(!$('wishlist-layer').hidden&&!$('wishlist-layer').inert)focus=document.querySelector('[data-wish-artist="'+id+'"]')||$('close-wishlist');
      if(focus)focus.focus({preventScroll:true});
    });
  }
  function refreshWant(){var wanted=!!wishlist[activeId];$('artist-want').setAttribute('aria-pressed',String(wanted));$('artist-want').querySelector('span').textContent=language==='en'?(wanted?'Saved':'Want to see'):(wanted?'已想看':'想看');}
  function toggleWant(id){
    if(!festival.enabled('wishlist'))return;
    if(!byId[id].officialDay)return;
    wishlist=readWishlist();
    if(schedule&&schedule.artistSets[id]){applyPerformancePicks(schedule.artistSets[id],!wishlist[id]);return;}
    if(wishlist[id])delete wishlist[id];else{wishlist[id]=true;if(window.CF_CAP)window.CF_CAP.vibrate('light');}
    persistWishlist();
    updatePoster();if(activeId)refreshWant();if(!$('wishlist-layer').hidden)renderWishlist();
    if(schedule)schedule.refresh();
  }
  function stepArtist(direction){if(byId[activeId].previewDay)return;var pool=artists.filter(function(a){return selectedDay==='all'||a.officialDay===selectedDay;});if(selectedDay==='all')pool=pool.concat(programmeIds.map(function(id){return byId[id];}).filter(function(a){return pool.indexOf(a)<0;}));var index=pool.findIndex(function(a){return a.id===activeId;});var next=pool[index<0?(direction>0?0:pool.length-1):(index+direction+pool.length)%pool.length];if(!next)return;updateHistory('replaceState',{artist:next.id},'#artist-'+next.id);openArtist(next.id,true);}
  function openMedia(src,name,isAlbum,origin){
    if(exportURL){URL.revokeObjectURL(exportURL);exportURL=null;}exportImage=null;$('export-controls').hidden=true;
    mediaFocus=origin||document.activeElement;$('media-image').alt=name;$('media-name').textContent=name;$('media-dialog').classList.toggle('is-album',isAlbum);revealArtwork($('media-image'),src,$('media-art'));
    $('copy-controls').hidden=!isAlbum;$('copy-text').value=name;copyState='';$('copy-message').textContent='';$('copy-album').textContent=t('copy');revealLayer($('media-layer'));$('close-media').focus({preventScroll:true});
  }
  function closeMedia(){dismissLayer($('media-layer'),function(){artworkRequests.delete($('media-image'));$('media-image').onload=null;$('media-image').onerror=null;$('media-image').classList.remove('is-ready');$('media-image').removeAttribute('src');exportImage=null;if(exportURL){URL.revokeObjectURL(exportURL);exportURL=null;}if(mediaFocus&&document.contains(mediaFocus))mediaFocus.focus({preventScroll:true});});}
  function syncScroll(){document.body.classList.toggle('has-modal',!$('artist-layer').hidden||!$('media-layer').hidden||!$('wishlist-layer').hidden);}
  async function copyAlbum(){
    copyState=await window.CF_PLATFORM.copyText($('copy-text'));
    $('copy-album').textContent=t(copyState==='success'?'copied':'copy');$('copy-message').textContent=t(copyState==='success'?'copySuccess':'copyFallback');
  }
  async function saveExportImage(){
    if(!exportImage)return;var button=$('download-wishlist');button.disabled=true;
    try{await window.CF_PLATFORM.saveImage(exportImage.blob,exportImage.filename);showToast(t(window.CF_PLATFORM.target==='xhs'?'imageSaved':'downloadStarted'));}
    catch(e){showToast(t('imageSaveError'));}finally{button.disabled=false;}
  }
  async function shareExportImage(){
    if(!exportImage||!window.CF_PLATFORM.shareImage)return;var button=$('share-lineup-image');button.disabled=true;
    try{
      var uri=await new Promise(function(resolve,reject){var r=new FileReader();r.onload=function(){resolve(r.result);};r.onerror=function(){reject(r.error);};r.readAsDataURL(exportImage.blob);});
      await window.CF_PLATFORM.shareImage(uri);showToast(t('shareStarted'));
    }catch(e){showToast(t('shareError'));}finally{button.disabled=false;}
  }
  async function shareCard(){
    if(!window.CF_PLATFORM.shareCard)return;var button=$('share-card');button.disabled=true;
    try{await window.CF_PLATFORM.shareCard();showToast(t('shareStarted'));}
    catch(e){showToast(t('shareError'));}finally{button.disabled=false;}
  }
  var toastTimer;
  function showToast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('show');toastTimer=setTimeout(function(){$('toast').classList.remove('show');},3000);}
  function openWishlist(mode){hideHover();wishlist=readWishlist();wishMode=mode;wishDay='all';removedWish=null;wishFocus=document.activeElement;renderWishlist();revealLayer($('wishlist-layer'));$('close-wishlist').focus({preventScroll:true});}
  function closeWishlist(){++exportGeneration;dismissLayer($('wishlist-layer'),function(){if(wishFocus&&document.contains(wishFocus)&&!activeId)wishFocus.focus({preventScroll:true});});}
  function wishSelection(){return artists.filter(function(a){return wishlist[a.id]&&shareDays[a.officialDay];});}
  function countLabel(count){return language==='en'?count+' '+(count===1?'artist':'artists'):count+' 组';}
  function updateShareDays(counts){
    $('export-days').hidden=!festival.enabled('share')||!Object.keys(wishlist).length;
    $('export-days').querySelectorAll('input').forEach(function(input){
      input.disabled=!counts[input.value];input.checked=!!counts[input.value]&&shareDays[input.value];
    });
    $('export-wishlist').disabled=!wishSelection().length||exporting;
  }
  function renderWishlist(){
    var total=Object.keys(wishlist).length,counts=dayIds.reduce(function(o,id){o[id]=0;return o;},{});
    artists.forEach(function(a){if(wishlist[a.id])counts[a.officialDay]++;});
    var dayCount=Object.keys(counts).filter(function(day){return counts[day]>0;}).length;
    $('wishlist-summary').textContent=language==='en'?countLabel(total)+' picked · '+dayCount+' '+(dayCount===1?'day':'days'):total+' 组想看 · '+dayCount+' 天';
    document.querySelectorAll('[data-wish-mode]').forEach(function(button){button.setAttribute('aria-pressed',String(button.dataset.wishMode===wishMode));});
    var nav=$('wishlist-days');nav.textContent='';
    ['all'].concat(dayIds).forEach(function(day){
      var button=document.createElement('button');button.type='button';button.dataset.wishDay=day;button.setAttribute('aria-pressed',String(wishDay===day));
      var label=document.createElement('span');label.textContent=day==='all'?t('all'):dayLabel(day);
      var count=document.createElement('small');count.textContent=day==='all'?total:counts[day];
      button.appendChild(label);button.appendChild(count);button.addEventListener('click',function(){wishDay=day;renderWishlist();$('wishlist-content').scrollTop=0;nav.querySelector('[data-wish-day="'+day+'"]').focus({preventScroll:true});});nav.appendChild(button);
    });
    updateShareDays(counts);
    var container=$('wishlist-content');container.textContent='';
    var selection=artists.filter(function(a){return (wishMode==='browse'||wishlist[a.id])&&(wishDay==='all'||a.officialDay===wishDay);});
    if(!selection.length){
      var empty=document.createElement('p');empty.className='wishlist-empty';empty.textContent=t(total?'noDay':'emptyPicks');container.appendChild(empty);
    }
    dayIds.forEach(function(day){
      var selected=selection.filter(function(a){return a.officialDay===day;});if(!selected.length)return;
      var section=document.createElement('section');section.className='wish-day wish-day-'+day;section.style.borderColor=days[day].color;
      var heading=document.createElement('h3');heading.style.borderColor=days[day].color;heading.textContent=dayLabel(day);
      var count=document.createElement('span');count.textContent=countLabel(selected.length);heading.appendChild(count);section.appendChild(heading);
      selected.forEach(function(a){
        var row=document.createElement('div');row.className='wish-row';
        var name=document.createElement('button');name.type='button';name.className='wish-artist';name.dataset.wishArtist=a.id;name.setAttribute('aria-haspopup','dialog');
        var photo=document.createElement('img');if(a.avatar)photo.src=a.avatar;photo.hidden=!a.avatar;photo.alt='';photo.width=88;photo.height=66;photo.loading='lazy';
        var info=document.createElement('span'),title=document.createElement('strong'),styles=document.createElement('small');
        title.textContent=language==='zh'&&a.nameZh?a.nameZh:a.name;
        var appearances=schedule?schedule.artistSets[a.id]||[]:[];
        styles.textContent=appearances.length?appearances.map(function(set){return schedule.time(set)+' · '+festival.text(schedule.stages[set.stageId].name,language);}).join(' / '):genres(a);styles.hidden=!styles.textContent;
        info.appendChild(title);info.appendChild(styles);name.appendChild(photo);name.appendChild(info);
        name.addEventListener('click',function(){openArtist(a.id);});
        var pick=document.createElement('button');pick.type='button';pick.className='pick-artist';pick.dataset.pickArtist=a.id;
        pick.setAttribute('aria-pressed',String(!!wishlist[a.id]));pick.setAttribute('aria-label',t(wishlist[a.id]?'unpickArtist':'pickArtist')+title.textContent);
        pick.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-7-7v14"/></svg>';
        if(wishlist[a.id])pick.querySelector('path').setAttribute('d','m5 12 4 4 10-10');
        pick.addEventListener('click',function(){
          if(wishMode==='saved')removedWish=a.id;
          var scroll=container.scrollTop,index=selection.indexOf(a);
          toggleWant(a.id);container.scrollTop=scroll;
          var buttons=container.querySelectorAll('[data-pick-artist]');
          var focus=container.querySelector('[data-pick-artist="'+a.id+'"]')||buttons[Math.min(index,buttons.length-1)]||$('undo-wish');
          focus.focus({preventScroll:true});
        });
        row.appendChild(name);row.appendChild(pick);section.appendChild(row);
      });container.appendChild(section);
    });
    if(removedWish&&wishlist[removedWish])removedWish=null;
    $('undo-wish').hidden=false;$('wish-undo').hidden=!removedWish;
    if(removedWish)$('wish-undo-message').textContent=language==='en'?byId[removedWish].name+t('removed'):t('removed')+' '+byId[removedWish].name;
  }
  function undoWish(){
    if(!removedWish)return;var id=removedWish;removedWish=null;
    if(!readWishlist()[id])toggleWant(id);var button=document.querySelector('[data-pick-artist="'+id+'"]');(button||$('close-wishlist')).focus({preventScroll:true});
  }
  async function exportWishlist(){
    var selected=wishSelection();if(!selected.length||exporting)return;
    exporting=true;var token=++exportGeneration;$('export-wishlist').disabled=true;$('export-wishlist').setAttribute('aria-busy','true');
    try{
      if(document.fonts&&document.fonts.ready)await document.fonts.ready;
      var shareFooter=window.CF_SHARE_IMAGE,qrImage=await shareFooter.load();
      var canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),width=1080,padding=62;
      var columns=selected.length>9?2:1,contentWidth=width-padding*2,cardWidth=(contentWidth-(columns-1)*20)/columns;
      var rowHeight=columns===2?73:selected.length<=5?112:84,dayGap=30,dayHeader=72;
      var groups=dayIds.map(function(day){
        var items=selected.filter(function(a){return a.officialDay===day;});
        return {day:day,items:items,rows:Math.ceil(items.length/columns)};
      }).filter(function(g){return g.items.length;});
      var height=groups.reduce(function(h,g){return h+dayHeader+g.rows*rowHeight+dayGap;},0);
      var footerHeight=shareFooter.height(width);
      canvas.width=width;canvas.height=Math.max(1440,272+height+footerHeight);
      ctx.fillStyle=festival.theme.forest;ctx.fillRect(0,0,width,canvas.height);
      ctx.textBaseline='middle';
      ctx.fillStyle=festival.theme.mint;ctx.font='800 26px Arial, sans-serif';ctx.fillText(festival.banner(language),padding,66);
      ctx.fillStyle=festival.theme.paper;ctx.font='900 90px "Arial Black", Arial, "PingFang SC", sans-serif';
      ctx.fillText(festival.text(config.share&&config.share.myLineup,language)||(language==='en'?'MY LINEUP':'我的阵容'),padding,152,contentWidth);
      ctx.fillStyle=festival.theme.coral;ctx.font='700 26px Arial, sans-serif';
      ctx.fillText(groups.map(function(g){return dayLabel(g.day);}).join('  /  '),padding,224,contentWidth);
      var spare=canvas.height-272-height-footerHeight;
      var y=272+Math.floor(spare*.18);
      groups.forEach(function(g){
        var color=days[g.day].color;
        ctx.fillStyle=color;ctx.fillRect(padding,y,contentWidth,50);
        ctx.fillStyle=festival.theme.forest;ctx.font='900 28px Arial, "PingFang SC", sans-serif';ctx.fillText(dayLabel(g.day),padding+18,y+27);
        ctx.textAlign='right';ctx.font='700 22px Arial, sans-serif';ctx.fillText(countLabel(g.items.length),width-padding-18,y+27);ctx.textAlign='left';
        y+=dayHeader;
        g.items.forEach(function(artist,index){
          var x=padding+index%columns*(cardWidth+20),top=y+Math.floor(index/columns)*rowHeight;
          ctx.fillStyle='#0a4035';ctx.fillRect(x,top,cardWidth,rowHeight-8);
          ctx.fillStyle=color;ctx.fillRect(x,top,5,rowHeight-8);
          ctx.fillStyle=festival.theme.paper;ctx.font='900 '+(columns===2?34:selected.length<=5?54:44)+'px "Arial Black", Arial, "PingFang SC", sans-serif';
          var name=language==='zh'&&artist.nameZh?artist.nameZh:artist.name;
          ctx.fillText(name,x+19,top+(rowHeight-8)/2,cardWidth-36);
        });
        y+=g.rows*rowHeight+dayGap;
      });
      var harbour=document.querySelector('.poster-ground');
      if(spare>=230&&harbour.complete&&harbour.naturalWidth)ctx.drawImage(harbour,0,canvas.height-footerHeight-194,width,190);
      shareFooter.draw(ctx,width,canvas.height-footerHeight,padding,language,(config.author?config.author+' · ':'')+countLabel(selected.length),qrImage);
      var blob=await new Promise(function(resolve,reject){canvas.toBlob(function(result){result?resolve(result):reject(new Error('Empty image'));},'image/png');});
      if(token!==exportGeneration||$('wishlist-layer').hidden||$('wishlist-layer').inert)return;
      var url=URL.createObjectURL(blob);
      openMedia(url,t('myLineup'),false,$('export-wishlist'));
      exportURL=url;exportImage={blob:blob,filename:'my-'+config.id+'-'+groups.map(function(g){return g.day;}).join('-')+'.png'};
      $('export-controls').hidden=false;
      if(window.CF_PLATFORM.target==='xhs')refreshShareVisibility();
      else $('share-lineup-image').hidden=!festival.enabled('share')||!(window.CF_PLATFORM.canShareFile&&window.CF_PLATFORM.canShareFile(blob,exportImage.filename));
    }catch(e){showToast(t('exportError'));}
    finally{exporting=false;$('export-wishlist').disabled=!wishSelection().length;$('export-wishlist').removeAttribute('aria-busy');}
  }
  async function shareLineupImage(){
    if(window.CF_PLATFORM.target==='xhs')return shareExportImage();
    if(!exportImage||!window.CF_PLATFORM.shareFile)return;
    try{await window.CF_PLATFORM.shareFile(exportImage.blob,exportImage.filename);}
    catch(e){if(e.name!=='AbortError')showToast(t('shareLineupError'));}
  }
  function validSetOverrides(stored){
    var result={};if(!stored||typeof stored!=='object'||Array.isArray(stored))return result;
    Object.keys(stored).forEach(function(id){if(schedule&&schedule.sets[id]&&typeof stored[id]==='boolean')result[id]=stored[id];});return result;
  }
  function readSetOverrides(){try{return validSetOverrides(JSON.parse(localStorage.getItem(festival.storage.sets)||'{}'));}catch(e){return {};}}
  function persistSetOverrides(){
    var snapshot=Object.assign({},setOverrides);++setVersion;
    try{localStorage.setItem(festival.storage.sets,JSON.stringify(snapshot));}catch(e){}
    if(window.CF_CAP)setWrite=setWrite.catch(function(){}).then(function(){return window.CF_CAP.storageSet(festival.storage.sets,snapshot);});
  }
  function setPicked(id){
    if(Object.prototype.hasOwnProperty.call(setOverrides,id))return setOverrides[id]===true;
    var set=schedule.sets[id];return !!set&&set.artistIds.some(function(aid){return !!wishlist[aid];});
  }
  function applyPerformancePicks(performances,picked){
    var related={};
    performances.forEach(function(set){setOverrides[set.id]=picked;set.artistIds.forEach(function(id){related[id]=true;});});
    Object.keys(related).forEach(function(id){
      if((schedule.artistSets[id]||[]).some(function(s){return setPicked(s.id);}))wishlist[id]=true;
      else delete wishlist[id];
    });
    persistSetOverrides();persistWishlist();updatePoster();
    if(activeId)refreshWant();if(!$('wishlist-layer').hidden)renderWishlist();schedule.refresh();
    if(picked&&window.CF_CAP)window.CF_CAP.vibrate('light');
  }
  function toggleSet(id){
    if(!festival.enabled('wishlist'))return;
    var set=schedule.sets[id];if(!set)return;
    wishlist=readWishlist();applyPerformancePicks([set],!setPicked(id));
  }
  function setDay(day){
    hideHover();selectedDay=day;
    document.querySelectorAll('[data-day]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.day===day));});
    updatePoster();if(schedule)schedule.refresh(day);
  }
  function setView(view){
    if(view!=='lineup'&&!festival.enabled(view))view='lineup';
    hideHover();$('lineup-panel').hidden=view!=='lineup';$('schedule-panel').hidden=view!=='schedule';
    $('map-panel').hidden=view!=='map';
    document.querySelectorAll('[data-view]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.view===view));});
    if(view==='schedule'){if(selectedDay==='all')setDay(dayIds[0]);else schedule.refresh(selectedDay);}
    else if(view==='map')window.CF_MAP.show();
    else requestAnimationFrame(fitPoster);
  }
  async function presentCanvas(canvas,title,filename,focus){
    var blob=await new Promise(function(resolve,reject){canvas.toBlob(function(result){result?resolve(result):reject(new Error('Empty image'));},'image/png');});
    var url=URL.createObjectURL(blob);openMedia(url,title,false,focus);exportURL=url;exportImage={blob:blob,filename:filename};$('export-controls').hidden=false;
    if(window.CF_PLATFORM.target==='xhs')refreshShareVisibility();
    else $('share-lineup-image').hidden=!festival.enabled('share')||!(window.CF_PLATFORM.canShareFile&&window.CF_PLATFORM.canShareFile(blob,filename));
  }
  document.querySelectorAll('[data-view]').forEach(function(b){b.addEventListener('click',function(){setView(b.dataset.view);});});
  $('schedule-map').addEventListener('click',function(){setView('map');$('map-heading').focus({preventScroll:true});});
  function activeDialog(){if(!$('media-layer').hidden&&!$('media-layer').inert)return $('media-dialog');if(!$('artist-layer').hidden&&!$('artist-layer').inert)return $('artist-dialog');if(!$('wishlist-layer').hidden&&!$('wishlist-layer').inert)return $('wishlist-dialog');return null;}
  function handleKeys(event){
    var dialog=activeDialog();if(!dialog){if(event.key==='Escape')hideHover();return;}
    if(event.key==='Escape'){event.preventDefault();if(dialog===$('media-dialog'))closeMedia();else if(dialog===$('wishlist-dialog'))closeWishlist();else closeArtist();return;}
    if(event.key==='Tab'){
      var nodes=Array.from(dialog.querySelectorAll('button:not([disabled]),input,a[href],[tabindex="0"]')).filter(function(node){return !!(node.offsetWidth||node.offsetHeight||node.getClientRects().length);});
      if(!nodes.length){event.preventDefault();dialog.focus();return;}var first=nodes[0],last=nodes[nodes.length-1];
      if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
    }
    if(dialog===$('artist-dialog')&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){
      if(event.key==='ArrowRight'){event.preventDefault();stepArtist(1);}if(event.key==='ArrowLeft'){event.preventDefault();stepArtist(-1);}
    }
  }
  function updateHistory(method,state,url){if(window.CF_PLATFORM.target==='xhs')return;try{history[method](state,'',url);}catch(e){}}
  function fromLocation(){var match=location.hash.match(/^#artist-([a-z0-9]+)$/);if(match&&byId[match[1]])openArtist(match[1],true);else closeArtist(true);}
  function setupFestivalControls(){
    var nav=document.querySelector('.day-nav');nav.textContent='';
    ['all'].concat(dayIds).forEach(function(day){var button=document.createElement('button');button.type='button';button.dataset.day=day;button.dataset.i18n=day==='all'?'all':'festivalDay'+day;['en','zh'].forEach(function(lang){if(day!=='all')locales[lang]['festivalDay'+day]=festival.dayLabel(day,lang,true);});button.setAttribute('aria-pressed',String(day==='all'));button.addEventListener('click',function(){setDay(day);});nav.appendChild(button);});
    var checks=document.querySelector('.export-day-options');checks.textContent='';
    dayIds.forEach(function(day){var label=document.createElement('label'),input=document.createElement('input'),caption=document.createElement('span');input.type='checkbox';input.value=day;input.checked=true;caption.dataset.i18n='festivalDay'+day;label.appendChild(input);label.appendChild(caption);checks.appendChild(label);});
  }
  $('close-artist').addEventListener('click',function(){closeArtist();});document.querySelector('#artist-layer>.scrim').addEventListener('click',function(){closeArtist();});
  $('artist-want').addEventListener('click',function(){if(activeId)toggleWant(activeId);});$('previous-artist').addEventListener('click',function(){stepArtist(-1);});$('next-artist').addEventListener('click',function(){stepArtist(1);});
  $('enlarge-portrait').addEventListener('click',function(){if(activeId)openMedia(byId[activeId].avatarLarge||byId[activeId].avatar,byId[activeId].name,false,this);});
  $('close-media').addEventListener('click',closeMedia);document.querySelector('.media-scrim').addEventListener('click',closeMedia);$('copy-album').addEventListener('click',copyAlbum);
  $('download-wishlist').addEventListener('click',saveExportImage);$('back-to-wishlist').addEventListener('click',function(){closeArtist();});$('undo-wish').addEventListener('click',undoWish);$('export-wishlist').addEventListener('click',exportWishlist);
  $('plan-lineup').addEventListener('click',function(){openWishlist('browse');});
  $('open-wishlist').addEventListener('click',function(){openWishlist('saved');});
  $('share-card').addEventListener('click',shareCard);
  $('share-lineup-image').addEventListener('click',shareLineupImage);
  document.querySelectorAll('[data-wish-mode]').forEach(function(button){
    button.addEventListener('click',function(){wishMode=button.dataset.wishMode;removedWish=null;renderWishlist();$('wishlist-content').scrollTop=0;});
  });
  $('export-days').addEventListener('change',function(event){
    shareDays[event.target.value]=event.target.checked;
    ++exportGeneration;
    $('export-wishlist').disabled=!wishSelection().length||exporting;
  });
  $('close-wishlist').addEventListener('click',closeWishlist);document.querySelector('.wishlist-scrim').addEventListener('click',closeWishlist);
  document.addEventListener('pointermove',moveTouchPreview,{passive:true});
  document.addEventListener('pointerup',function(event){finishTouchPreview(false,event);});
  document.addEventListener('pointercancel',function(event){finishTouchPreview(true,event);});
  document.addEventListener('pointerdown',function(event){if(event.isPrimary===false)finishTouchPreview(true);});
  window.addEventListener('blur',function(){finishTouchPreview(true);hideHover();});
  document.addEventListener('visibilitychange',function(){if(document.hidden){finishTouchPreview(true);hideHover();}});
  document.addEventListener('keydown',handleKeys);window.addEventListener('popstate',fromLocation);window.addEventListener('hashchange',fromLocation);window.addEventListener('resize',function(){finishTouchPreview(true);hideHover();requestAnimationFrame(fitPoster);});window.addEventListener('scroll',function(){finishTouchPreview(true);hideHover();},{passive:true});
  window.addEventListener('storage',function(event){if(event.key===festival.storage.wishlist||event.key===festival.storage.sets||event.key===null){++wishVersion;++setVersion;wishlist=readWishlist();setOverrides=readSetOverrides();updatePoster();if(activeId)refreshWant();if(!$('wishlist-layer').hidden)renderWishlist();if(schedule)schedule.refresh();}});
  document.querySelectorAll('[data-language]').forEach(function(button){button.addEventListener('click',function(){language=button.dataset.language;try{localStorage.setItem(festival.storage.language,language);}catch(e){}applyLanguage();});});
  if(schedule)schedule.init({
    language:function(){return language;},artist:function(id){return byId[id];},setPicked:setPicked,toggleSet:toggleSet,setDay:setDay,
    openArtist:openArtist,presentCanvas:presentCanvas,showImage:function(src,title,focus){openMedia(src,title,false,focus);},toast:showToast
  });
  if(festival.enabled('map')&&window.CF_MAP)window.CF_MAP.init({language:function(){return language;},presentCanvas:presentCanvas,toast:showToast});
  setupFestivalControls();renderPoster();applyLanguage();fromLocation();
  var initialView=location.search.match(/[?&]view=(map|schedule)(?:&|$)/);if(initialView)setView(initialView[1]);
  hydrateWishlist();
  if(window.CF_CAP){window.CF_CAP.getBuildVersion().then(function(v){shareReady=window.CF_CAP.atLeast(v,9530);refreshShareVisibility();});}else{refreshShareVisibility();}
  var warmPortraits=function(){artists.filter(function(a){return !!a.avatar;}).forEach(function(a){var image=new Image();image.decoding='async';image.src=a.avatar;if(image.decode)image.decode().catch(function(){});});};
  if(window.requestIdleCallback)window.requestIdleCallback(warmPortraits,{timeout:2000});else setTimeout(warmPortraits,500);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitPoster);
}());
