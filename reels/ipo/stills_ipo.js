const http=require('http'),fs=require('fs'),path=require('path');
const srv=http.createServer((q,r)=>{const p=path.join(__dirname,"..","..",decodeURIComponent(q.url.split('?')[0]));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':'text/html'});r.end(d);});}).listen(8776);
(async()=>{const puppeteer=await import('puppeteer-core');
 const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--use-angle=metal','--hide-scrollbars']});
 const pg=await b.newPage();await pg.setViewport({width:1080,height:1920});pg.on('pageerror',e=>console.error('PAGE ERROR',e.message));
 await pg.goto('http://localhost:8776/'+process.argv[2]);await pg.waitForFunction('window.ready===true');
 for(const t of process.argv.slice(3)){await pg.evaluate(x=>window.renderAt(x),+t);await pg.screenshot({path:require("path").join(__dirname,"..",process.env.OUTDIR||"shots",`t${t}.png`)});}
 await b.close();srv.close();})();
