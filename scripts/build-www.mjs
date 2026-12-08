// Web dosyalarını Android paketine girecek www/ klasörüne kopyalar.
import {mkdirSync,copyFileSync,rmSync,cpSync} from 'node:fs';
const files=['index.html','kutuphane.js','kvkk.html','privacy.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
rmSync('www',{recursive:true,force:true});mkdirSync('www');
for(const f of files)copyFileSync(f,'www/'+f);
cpSync('hareket','www/hareket',{recursive:true});
console.log('www hazır:',files.length,'dosya');
