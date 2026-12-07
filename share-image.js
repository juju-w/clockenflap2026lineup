/* Shared image footer. The QR is a packaged asset, not a remote service. */
(function(){
  'use strict';
  var festival=window.FESTIVAL,config=festival.config,pending=null;
  var destination=festival.plannerUrl(),qr=(config.share||{}).qr;
  var modules=qr?qr.modules:49;
  function qrSize(width){return modules*Math.max(1,Math.round(width*.22/modules));}
  function height(width){return festival.enabled('qr')?qrSize(width)+96:270;}
  function load(){
    if(!festival.enabled('qr'))return Promise.resolve(null);
    if(pending)return pending;
    pending=new Promise(function(resolve,reject){
      var image=new Image();
      image.onload=function(){resolve(image);};
      image.onerror=function(){pending=null;reject(new Error('Share QR unavailable'));};
      image.src=qr.src;
    });return pending;
  }
  function draw(ctx,width,top,padding,language,meta,image){
    var size=image?qrSize(width):130,x=width-padding-size,textWidth=image?x-padding-36:width-padding*2,english=language==='en';
    ctx.save();ctx.globalAlpha=1;ctx.textBaseline='top';ctx.textAlign='left';
    ctx.fillStyle=festival.theme.forest;ctx.fillRect(0,top,width,height(width));
    ctx.fillStyle='#367367';ctx.fillRect(padding,top,width-padding*2,1);
    ctx.fillStyle='#a7c5b6';ctx.font='500 '+(width>=1400?22:20)+'px Arial, "PingFang SC", sans-serif';
    ctx.fillText(meta,padding,top+48,textWidth);
    ctx.fillStyle=festival.theme.paper;ctx.font='800 '+(width>=1400?40:32)+'px Arial, "PingFang SC", sans-serif';
    var title=festival.enabled('schedule')?(english?'MAKE YOUR OWN TIMETABLE':image?'扫码生成自己的时间表':'生成自己的时间表'):(english?'MAKE YOUR OWN LINEUP':image?'扫码选择想看的艺人':'选择想看的艺人');
    ctx.fillText(title,padding,top+98,textWidth);
    ctx.fillStyle=festival.theme.mint;ctx.font='500 '+(width>=1400?27:23)+'px Arial, "PingFang SC", sans-serif';
    ctx.fillText(english?'Pick your artists · Save & share':'选想看的艺人 · 保存分享',padding,top+155,textWidth);
    ctx.fillStyle='#a7c5b6';ctx.font='500 '+(width>=1400?24:20)+'px Arial, sans-serif';
    ctx.fillText((config.publicUrl||'').replace(/^https?:\/\//,'').replace(/\/$/,''),padding,top+(image?size+20:215),textWidth);
    if(image){ctx.imageSmoothingEnabled=false;ctx.drawImage(image,x,top+48,size,size);}ctx.restore();
  }
  window.CF_SHARE_IMAGE={destination:destination,qrSize:qrSize,height:height,load:load,draw:draw};
}());
