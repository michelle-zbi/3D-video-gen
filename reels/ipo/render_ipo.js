// Renders scene.html frame by frame with headless Chrome, then stitches with ffmpeg.
let puppeteer;
const http=require('http'), fs=require('fs'), path=require('path'), {execSync}=require('child_process');
const FPS=30, SECONDS=+(process.env.SECONDS_LEN||9), OUT=process.env.FRAMES||'frames', SCENE=process.env.SCENE||'scene.html', MP4=process.env.MP4||'reel.mp4';
const serve=http.createServer((req,res)=>{
  const p=path.join(__dirname,"..","..",decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p,(e,d)=>{ if(e){res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':'text/html'}); res.end(d); });
}).listen(8775);
(async()=>{ puppeteer=await import('puppeteer-core');
  fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT);
  const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:'new',args:['--use-angle=metal','--enable-unsafe-swiftshader','--hide-scrollbars','--no-sandbox']});
  const page=await browser.newPage();
  await page.setViewport({width:1080,height:1920,deviceScaleFactor:1});
  page.on('pageerror',e=>console.error('PAGE ERROR',e.message));
  page.on('console',m=>console.log('console:',m.text()));
  await page.goto('http://localhost:8775/'+SCENE);
  await page.waitForFunction('window.ready===true',{timeout:30000});
  const n=FPS*SECONDS, t0=Date.now();
  for(let i=0;i<n;i++){
    await page.evaluate(t=>window.renderAt(t),i/FPS);
    await page.screenshot({path:`${OUT}/f${String(i).padStart(4,'0')}.png`,type:'png'});
    if(i%30===0) console.log(`frame ${i}/${n}  ${((Date.now()-t0)/1000).toFixed(0)}s`);
  }
  await browser.close(); serve.close();
  execSync(`ffmpeg -y -framerate ${FPS} -i ${OUT}/f%04d.png -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart ${MP4}`,{stdio:'inherit'});
  console.log('wrote '+MP4);
})().catch(e=>{console.error(e);process.exit(1);});
