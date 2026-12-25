import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {PUBLIC_HEAD,pageHtml,robotsTxt,sitemapXml} from './src/public-head.js';

// One HTML file for each public page, with its own title, description and canonical. nginx and the Node server already look for
// <path>/index.html before the app shell, so no server setting changes.
function publicPages(){
  let out;
  return {name:'public-pages',apply:'build',configResolved(c){out=c.build.outDir},closeBundle(){
    const html=readFileSync(join(out,'index.html'),'utf8');
    for(const path of Object.keys(PUBLIC_HEAD)){mkdirSync(join(out,path),{recursive:true});writeFileSync(join(out,path,'index.html'),pageHtml(html,path))}
    writeFileSync(join(out,'robots.txt'),robotsTxt());writeFileSync(join(out,'sitemap.xml'),sitemapXml());
  }};
}
export default defineConfig({
  plugins:[react(),publicPages()],
  server:{allowedHosts:['terminal.local']},
  preview:{allowedHosts:['terminal.local']},
  build:{
    // Never inline fonts as data: URIs; the CSP font-src 'self' blocks them.
    assetsInlineLimit:(file)=>/\.woff2?$/.test(file)?false:undefined,
    rollupOptions:{
      output:{
        // Split long-lived vendor code from app code so browsers keep it cached across releases.
        manualChunks(id){
          if(!id.includes('node_modules')) return undefined;
          if(id.includes('lucide-react')) return 'icons';
          if(/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          return 'vendor';
        }
      }
    }
  }
});
