// Render the original Vivu AI mark for legacy, adaptive and themed launchers.
const { chromium } = require('playwright');
const fs = require('node:fs');
const out = require('node:path').join(__dirname, '../assets/');
const background = '<rect width="1024" height="1024" fill="url(#sky)"/>';
function icon(scale, mono, bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="sky" x1="0" x2=".8" y1="0" y2="1"><stop stop-color="#16aff9"/><stop offset=".55" stop-color="#2563eb"/><stop offset="1" stop-color="#233ac3"/></linearGradient>
    <linearGradient id="wing" x1="0" x2=".7" y1=".6" y2="0"><stop stop-color="#55e5ff"/><stop offset="1" stop-color="#fff"/></linearGradient>
    <linearGradient id="gold" x1="0" x2=".4" y1="0" y2="1"><stop stop-color="#fff299"/><stop offset="1" stop-color="#ffac24"/></linearGradient>
  </defs>
  ${bg ? background : ''}
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <path fill="${mono?'white':'url(#wing)'}" d="M510 800 263 462a165 165 0 0 1 146-245c33 0 66 9 92 25l-61 104c-54-24-100 29-66 80l206 277z"/>
    <path fill="white" d="M508 801c-12-3-22-14-31-26l-87-118 66-100 61 71 164-236c21-32 61-46 98-34l35 12c-7 39-20 73-41 106L550 783q-19 25-42 18z"/>
    <path fill="${mono?'white':'url(#gold)'}" d="M602 171q15-36 29 0c20 79 47 107 120 127q33 13 0 25c-73 20-100 48-120 127q-14 35-29 0c-20-79-47-107-120-127q-33-12 0-25c73-20 100-48 120-127z"/>
  </g></svg>`;
}
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
 const page=await b.newPage();
 for(const [name,size,scale,mono,bg] of [['icon',1024,1.12,false,true],['android-icon-foreground',1024,0.90,false,false],['android-icon-monochrome',1024,0.90,true,false],['android-icon-background',1024,0,false,true],['favicon',64,1.18,false,true],['splash-icon',1024,1.08,false,true]]){
  const png=await page.evaluate(async({svg,size})=>{const c=document.createElement('canvas');c.width=c.height=size;const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();c.getContext('2d').drawImage(img,0,0,size,size);return c.toDataURL().split(',')[1]}, {svg:icon(scale,mono,bg),size});
  fs.writeFileSync(out+name+'.png',Buffer.from(png,'base64'));
 }
 } finally {await b.close()}
})();
