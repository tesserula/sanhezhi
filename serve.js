
'use strict';
// Development server for the unpacked game. All published files are local.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.woff2':'font/woff2',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png',
  '.txt':'text/plain; charset=utf-8', '.md':'text/plain; charset=utf-8',
  '.mp4':'video/mp4', '.bin':'application/octet-stream', '.tsv':'text/tab-separated-values; charset=utf-8'
};
const port=Number(process.env.PORT||4173);
const server=http.createServer((request,response)=>{
  let file;
  try {
    const url=new URL(request.url,'http://127.0.0.1/');
    file=decodeURIComponent(url.pathname.slice(1))||'index.html';
  }catch{response.writeHead(400);response.end();return}
  const type=types[path.extname(file)],location=path.resolve(__dirname,file);
  if(!type||!location.startsWith(__dirname+path.sep)){
    response.writeHead(404);response.end();return;
  }
  fs.stat(location,(error,stat)=>{
    if(error||!stat.isFile()){response.writeHead(404);response.end();return}
    response.writeHead(200,{
      'Content-Type':type, 'Content-Length':stat.size, 'Cache-Control':'no-cache'
    });
    if(request.method==='HEAD'){response.end();return}
    fs.createReadStream(location).on('error',()=>response.end()).pipe(response);
  });
});
server.listen(port,'127.0.0.1',()=>console.log(`山河志 · 三国  http://127.0.0.1:${port}/`));

