// SPDX-License-Identifier: MPL-2.0

'use strict';
// Development server for the unpacked game. All published files are local.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.woff2':'font/woff2',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.xml':'application/xml; charset=utf-8',
  '.txt':'text/plain; charset=utf-8', '.md':'text/plain; charset=utf-8',
  '.mp4':'video/mp4', '.bin':'application/octet-stream', '.tsv':'text/tab-separated-values; charset=utf-8',
  '.glb':'model/gltf-binary', '.wasm':'application/wasm', '.mp3':'audio/mpeg'
};
const port=Number(process.env.PORT||4173);
const server=http.createServer((request,response)=>{
  let file;
  try {
    const url=new URL(request.url,'http://127.0.0.1/');
    file=decodeURIComponent(url.pathname.slice(1));
    if(!file||file.endsWith('/'))file+='index.html';
  }catch{response.writeHead(400);response.end();return}
  const type=types[path.basename(file)==='LICENSE'?'.txt':path.extname(file)],location=path.resolve(root,file);
  if(!type||!location.startsWith(root+path.sep)){
    response.writeHead(404);response.end();return;
  }
  fs.stat(location,(error,stat)=>{
    if(error||!stat.isFile()){response.writeHead(404);response.end();return}
    const headers={'Content-Type':type,'Content-Length':stat.size,'Cache-Control':'no-cache'};
    let slice;
    if(type==='video/mp4'||type==='audio/mpeg'){
      // Chrome and Safari request single byte ranges when scrubbing a clip.
      headers['Accept-Ranges']='bytes';
      const range=request.method==='GET'&&/^bytes=(\d*)-(\d*)$/i.exec(request.headers.range||'');
      if(range&&(range[1]||range[2])){
        const start=range[1]?Number(range[1]):Math.max(0,stat.size-Number(range[2]));
        const end=range[1]&&range[2]?Math.min(Number(range[2]),stat.size-1):stat.size-1;
        if(start>end){
          response.writeHead(416,{'Content-Range':'bytes */'+stat.size});response.end();return;
        }
        headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;
        headers['Content-Length']=end-start+1;
        slice={start,end};
      }
    }
    response.writeHead(slice?206:200,headers);
    if(request.method==='HEAD'){response.end();return}
    const stream=fs.createReadStream(location,slice);
    response.on('close',()=>stream.destroy());
    stream.on('error',()=>response.end()).pipe(response);
  });
});
server.listen(port,'127.0.0.1',()=>console.log(`山河志 · 三国  http://127.0.0.1:${port}/`));
