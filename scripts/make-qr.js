/* Build-time only. QRCode generator copyright Kazuhiko Arase, MIT (vendor license). */
const fs=require('fs'),path=require('path'),QRCode=require('./vendor/qr-code'),levels=require('./vendor/qr-code/QRErrorCorrectLevel');
const [url,filename]=process.argv.slice(2);if(!url||!filename)throw new Error('Usage: node scripts/make-qr.js <https-url> <output.svg>');
if(new URL(url).protocol!=='https:')throw new Error('QR destination must use HTTPS');
const destination=new URL(url).href;
const qr=new QRCode(-1,levels.Q);qr.addData(destination);qr.make();const n=qr.getModuleCount(),size=n+8;let d='';
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))d+=`M${x+4} ${y+4}h1v1h-1z`;
fs.mkdirSync(path.dirname(filename),{recursive:true});const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
fs.writeFileSync(filename,`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><title>Make your own festival plan</title><desc>${escape(destination)}</desc><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${d}"/></svg>\n`);console.log(size);
