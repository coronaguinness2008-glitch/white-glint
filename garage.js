'use strict';
(()=>{
  const {van,car,name,paints,release,link,finishAt}=window.fleet;
  const $=id=>document.getElementById(id),q=new URLSearchParams(location.search);
  const pick=(v,choices,fallback)=>choices.includes(v)?v:fallback;
  const imagePath=name=>name+'.webp'+release;
  const on=(b,v)=>b.setAttribute('aria-pressed',String(!!v));
  const plate=$('hero'),strip=$('strip'),dialog=$('routes'),paint=$('swatches');
  // Some cabin views only show the trim. Reuse those exact frames across
  // finishes, while every exterior uses a render of the selected paint.
  function fileAt(key){
    const i=window.vehiclePaint;
    if(van){
      if(key==='cover')return 'noah-color-'+i;
      const cabin=['noah-driver','noah-cabin','noah-seats'].includes(key);
      return i&&!cabin?key+'-'+i:key;
    }
    const stock={cover:'premiere',shop:'studio',race:'circuit',lake:'motosu'};
    if(key==='driver')return 'grgt-driver';
    if(!i&&stock[key])return stock[key];
    return 'grgt-'+(key==='cover'?'color':key)+'-'+i;
  }
  // First frame and colour swatches use full-resolution WebGPU captures.
  // Studio links open the exact lens used here, with the selected finish.
  const catalog=van?[
    ['front34','斜め前','cover'],
    ['driver','運転席','noah-driver'],['second','2列目シート','noah-second'],
    ['rear34','斜め後ろ','noah-rear'],['open','ドア全開','noah-open'],
    ['seats','後席','noah-seats'],['cargo','荷室','noah-cargo'],
    ['light','3灯式LED','noah-lamp'],['wheel','17インチホイール','noah-wheel'],
    ['profile','側面','noah-side'],['cockpit','フロントシート','noah-cabin'],
    ['front','正面','noah-front'],['rear','後ろ','noah-back']
  ]:[
    ['front34','斜め前','cover'],['driver','運転席','driver'],
    ['rear34','斜め後ろ','rear'],['garage','ガレージ','shop'],
    ['race','ホームストレート','race'],['lake','本栖湖','lake'],
    ['light','ヘッドライト','light'],['wheel','ホイール','wheel'],
    ['profile','側面','side'],['front','正面','front'],['rear','後ろ','back']
  ];
  let cur=Math.max(0,catalog.findIndex(([v])=>v===q.get('view')));
  let map=pick(q.get('map'),['motosu','fuji'],van?'motosu':'fuji');
  let camera=pick(q.get('camera'),['chase','cockpit','hood','bumper','tv'],'chase');
  let automatic=q.get('auto')==='1';
  const stop=(q.get('stop')||'').match(/^[a-z]{2,20}$/)?.[0]||'motosu';
  const weather=pick(q.get('light'),['day','sunset','rain'],'day');
  const preview=q.get('preview')==='1';
  let expanded=false;
  let tipId;
  function tip(msg){
    clearTimeout(tipId);
    $('notice').hidden=false;$('notice').textContent=msg;
    tipId=setTimeout(()=>$('notice').hidden=true,5000);
  }
  $(car).setAttribute('aria-current','page');
  $('title').textContent=name;
  $('spec').textContent=van?'S-Z   ·   HYBRID   /   7人乗り':'4.0L V8   /   TWIN TURBO';
  document.title=name+' · FUJI DRIVE';
  function route(){
    const west=map==='motosu';
    return (west?'&map=motosu&stop='+stop:'')+'&camera='+camera+'&light='+weather+(automatic?'&auto=1':'');
  }
  function links(){
    const west=map==='motosu';
    const active=catalog[cur][0];
    const live=link('drive.html'+release+route());
    $('launch').href=$('begin').href=live;
    $('launch').firstChild.nodeValue=$('begin').firstChild.nodeValue=automatic?'自動走行':'走行開始';
    $('routeName').textContent=west?'本栖湖・白糸ノ滝':'富士スピードウェイ';
    $('location').setAttribute('aria-label','走行設定　'+$('routeName').textContent);
    const pose=['open','garage','race','lake'].includes(active)?'front34':active;
    let full=live+'&mode=studio&view='+pose;
    if(active==='open')full=full.replace('&view=front34','&view=rear34&doors=all');
    if(!van&&active==='front34')full+='&stage=premiere';
    if(!van&&['rear34','light','wheel','profile','front','rear'].includes(active))full+='&stage=graphite';
    if(van&&['driver','second'].includes(pose))full+='&stage='+(pose==='driver'?'garage':'white');
    $('studio').href=full+(preview?'&gpu=1':'');
    $('audioLink').href=link('drive.html'+release+route()+'&sound=1');
    $('installLink').href=link('drive.html'+release+route()+'&install=1');
    $('depart').href=link('motosu.html'+release+'#'+stop);
    $('depart').hidden=!west;
    for(const id of ['noah','grgt'])$(id).href=link('garage.html'+release+route()+(west?'':'&map=fuji'),id);
    on($('west'),west);on($('track'),!west);on($('seat'),camera==='cockpit');on($('pilot'),automatic);
  }
  function select(idx,scroll=true){
    cur=(idx+catalog.length)%catalog.length;
    const [pose,title,file]=catalog[cur];
    const detail=cur!==0;
    document.body.classList.toggle('detail',detail);
    $('angle').textContent=title;
    $('number').textContent=String(cur+1).padStart(2,'0')+' / '+String(catalog.length).padStart(2,'0');
    plate.alt=name+'　'+title;
    plate.src=imagePath(fileAt(file));
    for(let i=0;i<strip.childElementCount;i++)on(strip.children[i],i===cur);
    if(scroll){
      strip.children[cur].scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      const u=new URL(location.href);
      if(detail)u.searchParams.set('view',pose);else u.searchParams.delete('view');
      history.replaceState(null,'',u);
    }
    links();
  }
  function zoom(v){
    expanded=v;
    document.body.classList.toggle('expanded',v);
    $('close').hidden=!v;
    if(v)$('close').focus({preventScroll:true});
    else $('focus').focus({preventScroll:true});
  }
  function paintChange(i){
    finishAt(i);
    $('paintName').textContent=paints[i][1];
    for(const [idx,[,,key]] of catalog.entries()){
      const image=strip.children[idx].firstElementChild;
      const path=imagePath(fileAt(key));
      if(image.getAttribute('src')!==path)image.src=path;
    }
    [...$('colors').children].forEach((b,k)=>on(b,k===i));
    select(0);
  }
  plate.onload=()=>plate.style.setProperty('--aspect',plate.naturalWidth/plate.naturalHeight);
  plate.onerror=()=>tip('この写真を読み込めませんでした。通信状態をご確認ください。');
  plate.src=imagePath(fileAt(catalog[cur][2]));
  for(const [i,[pose,title,file]] of catalog.entries()){
    const b=document.createElement('button'),img=new Image();
    img.alt='';img.draggable=false;img.decoding='async';
    b.setAttribute('aria-label',title);b.title=title;b.dataset.view=pose;
    img.src=imagePath(fileAt(file));b.append(img);strip.append(b);
    b.onclick=()=>select(i);
  }
  {
    paint.hidden=false;
    paints.forEach(([code,title,color],i)=>{
      const b=document.createElement('button');
      const swatch=document.createElement('i');swatch.style.setProperty('--color',color);
      b.setAttribute('aria-label',title);b.title=title+'　'+code;
      b.append(swatch);$('colors').append(b);
      on(b,i===window.vehiclePaint);
      b.onclick=()=>paintChange(i);
    });
    $('paintName').textContent=paints[window.vehiclePaint][1];
  }
  $('prev').onclick=()=>select(cur-1);
  $('nextPhoto').onclick=()=>select(cur+1);
  $('focus').onclick=()=>zoom(true);
  $('close').onclick=()=>zoom(false);
  let start;
  plate.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0){start=null;return;}
    start={x:e.clientX,y:e.clientY,id:e.pointerId};
    plate.setPointerCapture(e.pointerId);
  });
  plate.addEventListener('pointercancel',()=>{start=null;});
  plate.addEventListener('pointerup',e=>{
    if(start?.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    start=null;
    if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy))select(cur-Math.sign(dx));
    else if(Math.hypot(dx,dy)<10)zoom(!expanded);
  });
  $('location').onclick=()=>dialog.showModal();
  $('back').onclick=()=>dialog.close();
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  $('west').onclick=()=>{map='motosu';links();};
  $('track').onclick=()=>{map='fuji';links();};
  $('seat').onclick=()=>{camera=camera==='cockpit'?'chase':'cockpit';links();};
  $('pilot').onclick=()=>{automatic=!automatic;links();};
  document.addEventListener('keydown',e=>{
    if(dialog.open||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Escape'&&expanded)zoom(false);
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();select(cur+(e.key==='ArrowRight'?1:-1));
    }
  });
  select(cur,false);
  if(cur)strip.children[cur].scrollIntoView({block:'nearest',inline:'nearest'});
  if(preview){
    tip('軽量ギャラリーを表示しています。3D表示と走行にはWebGPU対応のChromeが必要です。');
    $('studio').querySelector('span').textContent='3Dで再試行';
  }
  if(window.isSecureContext&&navigator.serviceWorker)
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
})();
