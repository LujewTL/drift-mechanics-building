// Static file server for the game: node serve.mjs [port]  ->  http://127.0.0.1:5173
import http from 'node:http';import {exec} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),port=+(process.argv.slice(2).find(a=>/^[0-9]+$/.test(a))||process.env.PORT||5173),open=process.argv.includes('--open');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
http.createServer((req,res)=>{
 let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/')p='/index.html';
 const f=path.resolve(root,'.'+p);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end('not found');return;}
 res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cache-control':'no-cache'});fs.createReadStream(f).pipe(res);
}).on('error',e=>{if(e.code==='EADDRINUSE'){console.log(`Port ${port} is already in use: the game is probably already running at http://127.0.0.1:${port}`);if(open)exec(`start "" http://127.0.0.1:${port}`);}else console.error(e);})
 .listen(port,'127.0.0.1',()=>{const url=`http://127.0.0.1:${port}`;console.log(`Slip Angle is running at ${url}
Keep this window open while you play. Close it to stop the game.`);if(open)exec(process.platform==='win32'?`start "" ${url}`:`xdg-open ${url}`);});
