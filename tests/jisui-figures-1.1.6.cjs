const {chromium}=require('playwright'),assert=require('node:assert/strict');
// 1.1.6: 挿絵送り in a .jisui (fixture from jisui-0.9.7). 0.9.7: jisui-1 (.jisui = ZIP of a FullOCR vault). Members hidden from the shelf, entry opens, chapter links,
// 原文 for embedded / sidecar / none, pictures inside the ZIP, digest member, "open with", viewer mode. Mocked bridge.
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM,args:['--no-sandbox']});
 const run=async(viewer)=>{
  const page=await browser.newPage({viewport:{width:390,height:760}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(viewer=>{
   localStorage.clear();window.calls=[];
   const filler=n=>Array.from({length:n},(_,i)=>'段落'+i+'。発作の分類と診断。').join('\n\n');
   const vault=(pdf)=>({
    mimetype:'application/x-jisui','theta-book.json':JSON.stringify({format:'jisui-1',title:'ねころんで読めるてんかん診療',author:'中里 信和',entry:'00_index.md',pdf,page_anchors:'fullocr-1',page_offset:8,digest:'theta-digest-1'}),
    '00_index.md':'---\ntitle: ねころんで読めるてんかん診療\npage_anchors: fullocr-1\n---\n# ねころんで読めるてんかん診療\n\n- [[01_第1章#第1章 発作|第1章]]\n',
    '01_第1章.md':'<!-- fullocr:page pdf=9 print="1" -->\n\n# 第1章 発作\n\n![[p0009_fig1.png]]\n\n'+filler(20)+'\n\n<!-- fullocr:page pdf=10 print="2" -->\n\n![図2](attachments/p0010_fig2.png)\n\n'+filler(20)+'\n',
    '_digest.md':'<!-- theta:digest scheme="theta-digest-1" generator="fullocr" pdf="ねころん_text.pdf" -->\n# ねころんで読めるてんかん診療 — ダイジェスト\n\n## 📖 構造化要約\n### 第1章 発作  [[ねころん_text.pdf#page=9|📄p.1]]\n- 発作は焦点性と全般性に分ける\n',
    'attachments/p0009_fig1.png':'PNG1','attachments/p0010_fig2.png':'PNG2'});
   window.zips={'emb.jisui':{...vault({mode:'embedded',name:'ねころん_text.pdf'}),'ねころん_text.pdf':'%PDF'},
    'side.jisui':vault({mode:'sidecar',name:'ねころん_text.pdf',sidecar:'ねころん.pdf'}),'old.jisui':(()=>{const v=vault({mode:'none'});v['jisui.json']=v['theta-book.json'];delete v['theta-book.json'];delete v.mimetype;return v;})(),'none.jisui':vault({mode:'none'}),'bad.jisui':{'readme.txt':'x'}};
   const member=n=>{const i=n.indexOf('\n');return i<0?null:[n.slice(0,i),n.slice(i+1)];};
   const mk=(id,file,localName,extra)=>({id,title:file.replace(/\.[^.]+$/,''),type:'Jisui',fileExt:'JISUI',localName,offline:true,cover:'c1',size:1,folder:'自炊',...extra});
   localStorage.setItem('dsbooks.catalog',JSON.stringify([mk('E','ねころん.jisui','emb.jisui'),mk('S','ねころん.jisui','side.jisui',{path:'/N/自炊/ねころん.jisui',remote:true}),
    {id:'SP',title:'ねころん',type:'PDF',fileExt:'PDF',path:'/N/自炊/ねころん.pdf',remote:true,localName:'side.pdf',offline:true,cover:'c1',size:1,folder:'自炊'},
    mk('Z','none.jisui','none.jisui'),mk('O','old.jisui','old.jisui'),mk('B','bad.jisui','bad.jisui')]));
   window.DSBooksNative=new Proxy({getAppVersion:()=> '0.9.7-claude',isViewer:()=>viewer,loadCredentials:()=> 'null',getPlaybackState:()=>'{"active":false}',getDownloadState:()=> '{}',
    hasBook:n=>{const m=member(n);return m?!!zips[m[0]]?.[m[1]]:!!n;},
    readText:n=>{const m=member(n);calls.push(['read',n]);return m?(zips[m[0]]?.[m[1]]??null):null;},
    jisuiEntries:n=>zips[n]?JSON.stringify(Object.keys(zips[n]).map(k=>({name:k,size:zips[n][k].length}))):null,
    jisuiImage:n=>{const m=member(n);return m&&zips[m[0]]?.[m[1]]?'data:image/png;base64,'+btoa(zips[m[0]][m[1]]):null;},
    chooseBooks:()=>calls.push(['choose']),
    renderPdfPage:(n,p,t)=>{calls.push(['pdf',n,p]);setTimeout(()=>window.onPdfPage(t,{ok:true,count:200,page:p,image:'data:image/gif;base64,R0lGODlhAQABAAAAACw='}),5);}},{get:(o,k)=>o[k]||(()=> '')});
  },viewer);
  await page.goto('file://'+process.cwd()+'/app/src/main/assets/dsbooks-prototype.html');await page.waitForFunction(()=>DSBoot.readyMs!==undefined);
  return {page,errors};
 };
 const open=(page,id)=>page.evaluate(id=>openLocalBook(books.find(b=>b.id===id)),id);
 const {page,errors}=await run(false);
 // Add a chapter without pictures and a third chapter with one, to cross chapters.
 await page.evaluate(()=>{const f=n=>Array.from({length:n},(_,i)=>'本文'+i+'。').join('\n\n');
  zips['emb.jisui']['02_第2章.md']='# 第2章\n\n'+f(30);zips['emb.jisui']['03_第3章.md']='# 第3章\n\n'+f(30)+'\n\n![[p0030_fig3.png]]\n\n'+f(30);zips['emb.jisui']['attachments/p0030_fig3.png']='PNG3';});
 const strong=()=>page.locator('.reader-top strong').textContent();
 const shown=()=>page.evaluate(()=>{const vp=document.querySelector('.reader-viewport'),r=vp.getBoundingClientRect(),c=document.querySelector('.md-figure.fig-current');if(!c)return null;const t=c.getBoundingClientRect().top-r.top;return {src:atob(c.src.split(',')[1]),inView:t>=0&&t<r.height,textBefore:t>40};});
 await open(page,'E');await page.waitForSelector('#mdPage');assert.match(await strong(),/00_index/);
 // The index has no pictures, but the book does: the bar is there and the first press goes to chapter 1's first picture.
 await page.waitForSelector('#figNav');assert.equal(await page.locator('#figCount').textContent(),'挿絵 0');
 await page.locator('#figNext').click();await page.waitForFunction(()=>/01_第1章/.test(document.querySelector('.reader-top strong')?.textContent)&&document.querySelector('.fig-current'));await page.waitForTimeout(800);
 assert.deepEqual(await shown(),{src:'PNG1',inView:true,textBefore:true});assert.equal(await page.locator('#figCount').textContent(),'挿絵 1/2');
 await page.locator('#figNext').click();await page.waitForTimeout(100);assert.equal((await shown()).src,'PNG2');assert.equal(await page.locator('#figCount').textContent(),'挿絵 2/2');
 assert.equal((await shown()).inView,true);
 // Past the last one: chapter 2 has none, so chapter 3.
 await page.locator('#figNext').click();await page.waitForFunction(()=>/03_第3章/.test(document.querySelector('.reader-top strong')?.textContent)&&document.querySelector('.fig-current'));await page.waitForTimeout(800);
 assert.deepEqual(await shown(),{src:'PNG3',inView:true,textBefore:true});
 await page.locator('#figNext').click();assert.match(await page.locator('#toast').textContent(),/最後の挿絵/);
 // Back: to chapter 1's last picture.
 await page.locator('#figPrev').click();await page.waitForFunction(()=>/01_第1章/.test(document.querySelector('.reader-top strong')?.textContent)&&document.querySelector('.fig-current'));await page.waitForTimeout(800);
 assert.equal((await shown()).src,'PNG2');
 await page.locator('#figPrev').click();await page.waitForTimeout(100);assert.equal((await shown()).src,'PNG1');
 await page.locator('#figPrev').click();assert.match(await page.locator('#toast').textContent(),/最初の挿絵/);
 // Scrolling by hand updates the count.
 await page.evaluate(()=>{const vp=document.querySelector('.reader-viewport');vp.dispatchEvent(new WheelEvent('wheel'));vp.scrollTop=vp.scrollHeight;});await page.waitForTimeout(100);assert.equal(await page.locator('#figCount').textContent(),'挿絵 2/2');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 // A plain Markdown book (not in a .jisui) gets no bar; nor a .jisui without pictures.
 await page.evaluate(()=>{closeModal();zips['plain.jisui']={'theta-book.json':JSON.stringify({format:'jisui-1',title:'絵なし',entry:'00_index.md',pdf:{mode:'none'}}),'00_index.md':'# 絵なし\n\n本文','01.md':'# 1\n\n本文'};books.push({id:'P',title:'絵なし',type:'Jisui',fileExt:'JISUI',localName:'plain.jisui',offline:true,cover:'c1',size:1,folder:'自炊'});});
 await open(page,'P');await page.waitForSelector('#mdPage');await page.waitForTimeout(100);assert.equal(await page.locator('#figNav').count(),0);
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS jisui figures 1.1.6: 挿絵送り next/prev, picture placed with text before it, count, across chapters (skipping a chapter without pictures), ends, no bar without pictures');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
