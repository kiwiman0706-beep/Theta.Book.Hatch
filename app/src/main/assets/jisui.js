/* 0.9.7 `.jisui` (jisui-1, docs/JISUI_FORMAT.md): one ZIP holding a FullOCR vault (+ digest, + optional PDF).
   Opening a .jisui puts its Markdown files on the catalog as hidden "members" (localName "<container>\n<entry>")
   that the Markdown reader, page anchors (fullocr-1) and digest (theta-digest-1) use like files of one folder.
   The source PDF is embedded (a member), a sidecar beside the .jisui, or none. The .jisui is never written to.
   Also: Theta.Jisui.Viewer mode (isViewer) hides the NAS parts; files opened with the app ("open with",
   double-click, a second launch) are opened here. */
window.DSJisui=(()=>{
 'use strict';
 const $=id=>document.getElementById(id),A=window.DSMdAnchors,N=()=>window.DSBooksNative||{};
 const viewer=(()=>{try{return !!N().isViewer?.();}catch(e){return false;}})();
 const manifests=new Map();
 const SEP='\n';
 const baseName=s=>String(s||'').split('/').pop();
 const isMember=b=>!!b?.jisuiOf;
 const containerOf=b=>books.find(x=>String(x.id)===String(b.jisuiOf));

 function manifest(c){
  if(manifests.has(c.localName))return manifests.get(c.localName);
  // jisui-1 names the manifest theta-book.json (the first draft called it jisui.json; both are read).
  let m=null;for(const name of ['theta-book.json','jisui.json']){try{m=JSON.parse(N().readText(c.localName+SEP+name)||'null');}catch(e){m=null;}if(m)break;}
  if(!m||!/^jisui-\d+$/.test(String(m.format||'')))m=null;
  manifests.set(c.localName,m);return m;
 }
 const folderKey=c=>A.dir(c)||'jisui:'+c.id;
 function upsert(fields){let b=books.find(x=>String(x.id)===String(fields.id));if(!b){b={progress:0,cover:'c5',author:'',genre:'自炊',label:'',offline:true,...fields};books.push(b);}else Object.assign(b,fields);return b;}
 // Make (or refresh) the hidden member books of a container. Returns the entry member, or null with a message.
 function members(c){
  const m=manifest(c);if(!m)return {error:'.jisui の目録（theta-book.json）を読めません。FullOCR の jisui-1 形式か確認してください'};
  let entries=[];try{entries=JSON.parse(N().jisuiEntries?.(c.localName)||'[]');}catch(e){}
  const key=folderKey(c),common={jisuiOf:c.id,digestDir:key,folder:c.folder,offline:true};let entry=null;
  for(const e of entries){const name=String(e.name||'');if(!/\.md$/i.test(name))continue;
   const mb=upsert({id:c.id+'!'+name,title:baseName(name).replace(/\.md$/i,''),type:'Markdown',fileExt:'MD',localName:c.localName+SEP+name,fileName:baseName(name),zipPath:name,size:e.size,...common});
   if(name===m.entry)entry=mb;}
  const pdf=m.pdf||{};
  if(pdf.mode==='embedded'&&pdf.name&&entries.some(e=>e.name===pdf.name))upsert({id:c.id+'!pdf',title:(m.title||c.title)+'（原文PDF）',type:'PDF',fileExt:'PDF',localName:c.localName+SEP+pdf.name,fileName:baseName(pdf.name),...common});
  if(pdf.mode==='sidecar'&&pdf.sidecar){const local=N().jisuiSidecar?.(c.localName,pdf.sidecar);if(local)upsert({id:c.id+'!sidecar',title:(m.title||c.title)+'（原文PDF）',type:'PDF',fileExt:'PDF',localName:local,fileName:baseName(pdf.name||pdf.sidecar),...common});}
  if(m.title&&c.title!==m.title&&!c.titleEdited){c.title=m.title;if(m.author)c.author=m.author;}
  saveCatalog();
  return {entry:entry||books.find(x=>x.jisuiOf===c.id&&x.type==='Markdown'),manifest:m};
 }
 // The source PDF for a member (or the container): embedded member, sidecar (in place / beside it on the NAS / picked by the user).
 function pdfOf(c){
  const m=manifest(c);if(!m)return undefined;const pdf=m.pdf||{};
  if(pdf.mode==='none')return null;
  if(pdf.mode==='embedded')return books.find(x=>x.id===c.id+'!pdf')||null;
  const side=pdf.sidecar||'';
  return books.find(x=>x.id===c.id+'!sidecar')
   ||(A.dir(c)?books.find(x=>x.type==='PDF'&&A.dir(x)===A.dir(c)&&A.fileOf(x)===side):null)
   ||books.find(x=>x.type==='PDF'&&!x.jisuiOf&&(x.importName===side||A.fileOf(x)===side))||null;
 }
 A.pdfResolvers.push(b=>{const c=isMember(b)?containerOf(b):b.type==='Jisui'?b:null;return c?pdfOf(c):undefined;});
 function pdfMissing(b){const c=isMember(b)?containerOf(b):null,m=c&&manifest(c);if(!m)return '';const pdf=m.pdf||{};
  if(pdf.mode==='none')return 'この .jisui には原文PDFが入っていません（PDFなしで作成）';
  if(pdf.mode==='sidecar')return `原文PDF「${pdf.sidecar}」が .jisui と同じフォルダに見つかりません`+(N().jisuiSidecar?'':'（設定 →「端末の本を追加」でそのPDFを選ぶと使えます）');
  return '原文PDFを .jisui の中に見つけられません';}

 /* ---------- open ---------- */
 function open(c){
  const r=members(c);if(r.error||!r.entry){toast(r.error||'.jisui に Markdown がありません');return;}
  c.lastReadAt=Date.now();c.progress=Math.max(1,Number(c.progress)||0);saveCatalog();
  const last=c.lastMember&&books.find(x=>x.id===c.lastMember);
  openLocalBook(last&&N().hasBook(last.localName)?last:r.entry);
 }
 const openLocal=openLocalBook;
 openLocalBook=function(b,...rest){
  if(b?.type==='Jisui'){if(!N().hasBook?.(b.localName)){return openLocal.call(this,b,...rest);}open(b);return;}
  if(isMember(b)){const c=containerOf(b);if(c){c.lastReadAt=Date.now();if(b.type==='Markdown')c.lastMember=b.id;}}
  return openLocal.call(this,b,...rest);
 };
 // Members are parts of one book: never on the shelf, in "reading", search or counts.
 const inLib=inLibrary;inLibrary=b=>!isMember(b)&&inLib(b);
 const visible=visibleInLibrary;visibleInLibrary=b=>!isMember(b)&&visible(b);

 /* ---------- pictures inside a .jisui ---------- */
 const md=markdownReader;
 markdownReader=function(b){
  md(b);if(!isMember(b))return;const c=containerOf(b);if(!c)return;
  const dir=String(b.zipPath||'').includes('/')?b.zipPath.slice(0,b.zipPath.lastIndexOf('/')+1):'';
  let names=null;const all=()=>names||(names=(()=>{try{return JSON.parse(N().jisuiEntries?.(c.localName)||'[]').map(e=>e.name);}catch(e){return [];}})());
  document.querySelectorAll('#mdPage .md-image[data-src]').forEach(span=>{const src=span.dataset.src;
   // Obsidian resolves a bare name anywhere in the vault; a path is relative to the note.
   const path=src.includes('/')?(dir+src).replace(/(^|\/)\.\//g,'$1'):(all().find(n=>n===src||n.endsWith('/'+src))||src);
   const url=N().jisuiImage?.(c.localName+SEP+path);if(!url)return;
   const im=document.createElement('img');im.className='md-figure';im.alt=span.textContent.replace(/^［画像：|］$/g,'');im.loading='lazy';im.src=url;span.replaceWith(im);});
  figureNav(b,c);
 };

 /* ---------- 1.1.6 挿絵送り: jump picture to picture (and across chapters) to skim a book by its figures ---------- */
 const FIG=/!\[\[[^\]]+\.(?:png|jpe?g|gif|webp|svg|bmp)(?:\|[^\]]*)?\]\]|!\[[^\]]*\]\([^)]+\)/i;
 const figCache=new Map();
 const chapters=c=>books.filter(x=>x.jisuiOf===c.id&&x.type==='Markdown'&&!/(^|\/)_digest\.md$/i.test(x.zipPath||'')).sort((a,b)=>String(a.zipPath).localeCompare(String(b.zipPath),'ja',{numeric:true}));
 const hasFig=m=>{if(!figCache.has(m.localName)){let t='';try{t=N().readText(m.localName)||'';}catch(e){}figCache.set(m.localName,FIG.test(t));}return figCache.get(m.localName);};
 let pendingFig=null;
 function figureNav(b,c){
  const want=pendingFig;pendingFig=null;const page=$('mdPage'),vp=page?.closest('.reader-viewport');if(!vp)return;
  const figs=()=>[...page.querySelectorAll('img.md-figure,.md-image')];
  const list=chapters(c),i=list.findIndex(x=>x.id===b.id);
  const other=dir=>{for(let k=i+dir;k>=0&&k<list.length;k+=dir)if(hasFig(list[k]))return list[k];return null;};
  if(!figs().length&&!other(1)&&!other(-1))return;
  const top=el=>el.getBoundingClientRect().top-vp.getBoundingClientRect().top+vp.scrollTop;
  const mark=()=>vp.scrollTop+vp.clientHeight*.25; // the picture sits a quarter down: the text before it stays in view
  let touched=0,cur=null,curT=-1;for(const ev of ['touchstart','wheel','keydown','mousedown'])vp.addEventListener(ev,()=>{touched++;},{passive:true});
  // The picture last jumped to, while the reader has not scrolled by hand (at the top or end of a chapter it cannot sit a quarter down).
  const held=()=>cur&&cur.isConnected&&curT===touched?cur:null;
  const current=()=>{const h=held(),f=figs();if(h)return f.indexOf(h);const m=mark();let k=-1;f.forEach((x,j)=>{if(top(x)<=m+8)k=j;});return k;};
  const nav=document.createElement('div');nav.className='fig-nav';nav.id='figNav';
  nav.innerHTML='<button id="figPrev" aria-label="前の挿絵">‹</button><span id="figCount" title="挿絵送り：挿絵とその前後だけを拾い読み"></span><button id="figNext" aria-label="次の挿絵">›</button>';
  vp.closest('.reader').appendChild(nav);
  const label=()=>{const n=figs().length,k=current();$('figCount').textContent=n?`挿絵 ${Math.max(k+1,0)}/${n}`:'挿絵 0';};
  const go=el=>{cur=el;curT=touched;figs().forEach(x=>{x.loading='eager';x.classList.toggle('fig-current',x===el);});
   const t0=touched,place=()=>{if(!el.isConnected||touched!==t0)return;vp.scrollTop=Math.max(0,top(el)-vp.clientHeight*.25);label();};place();
   // Pictures above it may still be loading, and the reader font loads late: both move it, so place it again (unless the reader scrolled by hand).
   const waits=figs().filter(x=>x.tagName==='IMG'&&!x.complete).map(x=>new Promise(r=>{x.addEventListener('load',r,{once:true});x.addEventListener('error',r,{once:true});}));
   Promise.race([Promise.all([...waits,document.fonts?.ready]),new Promise(r=>setTimeout(r,1500))]).then(place);setTimeout(place,700);};
  const jump=dir=>{const f=figs(),m=mark(),h=held();
   const next=h?f[f.indexOf(h)+dir]:dir>0?f.find(x=>top(x)>m+8):[...f].reverse().find(x=>top(x)<m-8);
   if(next)return go(next);
   const o=other(dir);if(!o){toast(dir>0?'これが最後の挿絵です':'これが最初の挿絵です');return;}
   pendingFig=dir>0?'first':'last';openLocalBook(o);};
  $('figPrev').onclick=()=>jump(-1);$('figNext').onclick=()=>jump(1);
  vp.addEventListener('scroll',()=>{if(!label.t)label.t=requestAnimationFrame(()=>{label.t=0;label();});},{passive:true});
  if(want){const f=figs(),el=want==='first'?f[0]:f[f.length-1];if(el)setTimeout(()=>go(el),120);}
  label();
 }

 /* ---------- files handed to the app (Android "open with", desktop double-click / second launch) ---------- */
 const ready=fn=>{(function wait(){if(window.DSBoot&&DSBoot.readyMs!==undefined)fn();else setTimeout(wait,60);})();};
 function adopt(list,openFirst){
  if(!list?.length)return;if(!remoteMode){books=books.filter(b=>b.localName&&!b.demo&&typeof b.id!=='number');remoteMode=true;}
  let first=null;for(const nb of list){let b=books.find(x=>x.bookId===nb.bookId);if(b)Object.assign(b,{localName:nb.localName,offline:true,size:nb.size});else{b={...nb,label:formatBytes(nb.size),genre:nb.type==='Jisui'?'自炊':'取り込み'};books.push(b);}manifests.delete(b.localName);first=first||b;}
  saveCatalog();render();if(openFirst&&first){closeModal?.();openLocalBook(first);}
 }
 const prevExchange=window.onDataExchange;
 window.onDataExchange=o=>{if(o&&o.open){ready(()=>{if(o.error||!o.books?.length){toast(o.error||o.errors?.[0]||'ファイルを開けませんでした');return;}adopt(o.books,true);});return;}return prevExchange?.(o);};
 const reader=new URLSearchParams(location.search).get('reader');
 window.dsOpenPending=()=>{if(reader)return;let list=[];try{list=JSON.parse(N().takePendingOpen?.()||'[]');}catch(e){}adopt(list,true);};
 ready(()=>window.dsOpenPending());

 /* ---------- Shuei Times only where it is bundled: never in the viewer (shipped with FullOCR) or public builds ---------- */
 if(viewer||(()=>{try{return N().hasBundledFont?.()===false;}catch(e){return false;}})()){
  const F=DSFeatures,fontOptions=F.fontOptions;F.fontOptions=v=>fontOptions(v==='shuei'?'serif':v).replace(/<option value="shuei"[^>]*>[^<]*<\/option>/,'');
  if(F.prefs().fontFace==='shuei')F.savePrefs({...F.prefs(),fontFace:'serif'});
 }
 /* ---------- Theta.Jisui.Viewer: the viewer without NAS ---------- */
 if(viewer){
  document.documentElement.classList.add('viewer-mode');document.title='Theta.Jisui.Viewer';

  ready(()=>{
   if(!remoteMode){books=books.filter(b=>b.localName&&typeof b.id!=='number');remoteMode=true;saveCatalog();render();}
   const hero=document.querySelector('.hero');if(hero&&!$('openJisui')){hero.querySelector('h1')&&(hero.querySelector('h1').textContent='自炊本');const p=hero.querySelector('p');if(p)p.textContent='FullOCR で作った .jisui を開いて読む・聞く・調べる。';
    const btn=document.createElement('button');btn.className='hero-cta';btn.id='openJisui';btn.textContent='📂 ファイルを開く';btn.onclick=()=>N().chooseBooks?.();hero.appendChild(btn);}
   const brand=document.querySelector('.mobile-brand');if(brand)brand.innerHTML='<span>▤</span> Jisui Viewer';
  });
 }
 // Book settings from the manifest (pdf name, page_offset) fill in what 00_index.md's front matter does not say.
 function settingsFor(b){const c=isMember(b)?containerOf(b):b?.type==='Jisui'?b:null,m=c&&manifest(c);if(!m)return null;const out={page_anchors:m.page_anchors||'',title:m.title||''};if(m.page_offset!==undefined&&m.page_offset!==null)out.page_offset=String(m.page_offset);if(m.pdf?.name)out.pdf_file=m.pdf.name;return out;}
 return {open,manifest,members,pdfOf,pdfMissing,settingsFor,viewer};
})();
