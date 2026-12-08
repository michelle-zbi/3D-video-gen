// usage: [PBR=1] [SUFFIX=_x] node huss/proptest/shoot.cjs view1 view2 ...   (writes huss/proptest/shot_<view>.png)
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','..');
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});r.end(d);});});
srv.listen(0,async()=>{const port=srv.address().port;const puppeteer=(await import('puppeteer-core')).default;
 const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--use-angle=metal','--hide-scrollbars','--no-sandbox']});
 try{const pg=await b.newPage();const sq=process.env.SQUARE;await pg.setViewport({width:1080,height:sq?1080:1920});
 pg.on('pageerror',e=>console.error('PAGE ERROR',e.message));pg.on('console',m=>console.log('console:',m.text()));
 await pg.goto(`http://localhost:${port}/huss/proptest/index.html${process.env.PBR?'?pbr=1':''}`);await pg.waitForFunction('window.ready===true',{timeout:120000});
 console.log(JSON.stringify(await pg.evaluate(()=>window.counts)));
 for(const v of process.argv.slice(2)){await pg.evaluate(x=>window.setView(x),v);await pg.screenshot({path:path.join(__dirname,`shot_${v}${process.env.SUFFIX||''}.png`)});console.log('shot',v);}
 }catch(e){console.error(e);}
 await b.close();srv.close();});
