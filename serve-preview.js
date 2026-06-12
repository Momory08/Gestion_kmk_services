const http = require('http');
const fs = require('fs');
const path = require('path');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const BASE = path.join(__dirname, 'frontend', 'public');

http.createServer((req, res) => {
  let pathname = req.url.split('?')[0];
  if (pathname === '/' || !path.extname(pathname)) pathname = '/index.html';
  const fp = path.join(BASE, pathname);
  try {
    const ext = path.extname(fp);
    const ct = mime[ext] || 'text/plain';
    const data = fs.readFileSync(fp);
    res.writeHead(200, { 'Content-Type': ct });
    res.end(data);
  } catch (e) {
    const index = fs.readFileSync(path.join(BASE, 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(index);
  }
}).listen(3001, () => console.log('Preview server on port 3001'));
