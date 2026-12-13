// usage: node render.js out id startLocal dur alpha
const {chromium}=require(process.env.PW);const {spawn}=require('child_process');const path=require('path');
(async()=>{const [out,id,st,du,alpha]=process.argv.slice(2);const s0=+st,d=+du,A=alpha=='1';
const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1080,height:1920}});
await pg.goto('file://'+path.resolve('film.html'));await pg.evaluate('document.fonts.ready');await pg.waitForTimeout(300);
const args=A?['-y','-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-c:v','qtrle',out]:['-y','-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-crf','15','-pix_fmt','yuv420p',out];
const ff=spawn('ffmpeg',args,{stdio:['pipe','inherit','inherit']});
const n=Math.round(d*30);
for(let f=0;f<n;f++){await pg.evaluate(([id,t])=>render(id,t),[id,s0+f/30]);
 await pg.evaluate(()=>Promise.all([...document.images].filter(i=>i.offsetParent).map(i=>i.decode().catch(()=>{}))));
 const buf=await pg.screenshot({type:A?'png':'jpeg',quality:A?undefined:93,omitBackground:A});
 if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));}
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();console.log(out,n);})();
