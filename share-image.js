/* Shared image footer. The QR is a packaged asset, not a remote service. */
(function(){
  'use strict';
  var pending=null;
  var destination='https://juju-w.github.io/clockenflap2026lineup/?view=schedule';
  function qrSize(width){return 49*Math.max(1,Math.round(width*.22/49));}
  function height(width){return qrSize(width)+96;}
  function load(){
    if(pending)return pending;
    pending=new Promise(function(resolve,reject){
      var image=new Image();
      image.onload=function(){resolve(image);};
      image.onerror=function(){pending=null;reject(new Error('Share QR unavailable'));};
      image.src='assets/share/schedule-qr.svg';
    });return pending;
  }
  function draw(ctx,width,top,padding,language,meta,image){
    var size=qrSize(width),x=width-padding-size,textWidth=x-padding-36,english=language==='en';
    ctx.save();ctx.globalAlpha=1;ctx.textBaseline='top';ctx.textAlign='left';
    ctx.fillStyle='#002c24';ctx.fillRect(0,top,width,height(width));
    ctx.fillStyle='#367367';ctx.fillRect(padding,top,width-padding*2,1);
    ctx.fillStyle='#a7c5b6';ctx.font='500 '+(width>=1400?22:20)+'px Arial, "PingFang SC", sans-serif';
    ctx.fillText(meta,padding,top+48,textWidth);
    ctx.fillStyle='#faead4';ctx.font='800 '+(width>=1400?40:32)+'px Arial, "PingFang SC", sans-serif';
    ctx.fillText(english?'MAKE YOUR OWN TIMETABLE':'扫码生成自己的时间表',padding,top+98,textWidth);
    ctx.fillStyle='#00d9b4';ctx.font='500 '+(width>=1400?27:23)+'px Arial, "PingFang SC", sans-serif';
    ctx.fillText(english?'Pick your artists · Save & share':'选想看的艺人 · 保存分享',padding,top+155,textWidth);
    ctx.fillStyle='#a7c5b6';ctx.font='500 '+(width>=1400?24:20)+'px Arial, sans-serif';
    ctx.fillText('juju-w.github.io/clockenflap2026lineup',padding,top+size+20,textWidth);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(image,x,top+48,size,size);ctx.restore();
  }
  window.CF_SHARE_IMAGE={destination:destination,qrSize:qrSize,height:height,load:load,draw:draw};
}());
