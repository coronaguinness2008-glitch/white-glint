'use strict';
window.fleetUI=(()=>{
  const {name,car,van,paints,link,release,finishAt}=window.fleet;
  const $=id=>document.getElementById(id);
  const q=s=>document.querySelector(s);
  const opts=new URLSearchParams(location.search);
  const studio=opts.get('mode')==='studio';
  const toTour=opts.get('map')==='motosu';
  const loadLinks=()=>{
    $('myCar').href=$('changeCar').href=$('loadFleet').href=garageLink();
  };
  function garageLink(){
    const d=window.lastFrame;
    const url=new URL('garage.html'+release,location.href);
    const put=(key,value)=>url.searchParams.set(key,value);
    if(d?d[13]:studio)put('mode','studio');
    if(toTour){
      put('map','motosu');
      put('stop',d?window.grgtJourney[(d[52]||d[54])-1]?.id||'motosu':opts.get('stop')||'motosu');
      if(d?d[52]:opts.get('vista')==='1')put('vista','1');
    }else put('map','fuji');
    if(d?d[21]:opts.get('auto')==='1')put('auto','1');
    if(d){
      put('camera',['chase','hood','bumper','tv','orbit','cockpit'][d[15]]);
      put('light',['day','sunset','rain'][d[16]]);
    }else{
      for(const key of ['camera','light'])if(opts.get(key))put(key,opts.get(key));
    }
    return link(url);
  }
  loadLinks();
  for(const a of [$('changeCar'),$('myCar'),$('loadFleet')])a.addEventListener('click',loadLinks);
  $('changeCar').querySelector('b').textContent=van?'NOAH S-Z':'GR GT';
  for(const a of document.querySelectorAll('.playLinks a,.soundNav a,#installSample,#previewControls a[href^="drive.html"]')){
    const u=new URL(a.href);
    if(toTour){
      u.searchParams.set('map','motosu');
      if(opts.get('stop'))u.searchParams.set('stop',opts.get('stop'));
    }
    a.href=link(u);
  }
  const views=['正面','斜め前','後ろ','斜め後ろ','自由視点','側面','上面',
               '運転席ドア','ホイール','ヘッドライト','セカンドシート','荷室','運転席','後席'];
  const stations=['front','front34','rear','rear34','orbit','profile','top',
                  'cockpit','wheel','light','second','cargo','driver','seats'];
  if(van)configureNoah();
  function configureNoah(){
    // The van has its own cabin and body controls.
    $('scene').setAttribute('aria-label','トヨタ ノア S-Z の3D走行画面');
    $('driveHelp').textContent=$('driveHelp').textContent.replace('Q / E で変速','Q で減速の強い B、E で通常走行の D');
    q('#settingsPanel p.gallery').textContent='ドラッグで回転、ピンチで拡大。C で視点、L で照明、O と I で前席ドア、[ と ] で左右スライドドア、\\ でバックドア。U で自動回転、H で表示を切り替えます。';
    q('#settingsPanel .sources a').href=link('garage.html'+release);
    q('#settingsPanel .sources a').textContent='ノアの車両ギャラリー';
    q('.sampleTiming strong').textContent='HEV';
    $('installSample').lastChild.nodeValue='ハイブリッドサウンドを聴く';
    q('.installIdentity h1').textContent='NOAH';
    q('#soundLanding h1').innerHTML='1.8L <span>HYBRID</span>';
    q('#soundLanding .soundContent p').textContent='静かなモーター発進から直列4気筒の始動、加速、回生ブレーキまで。走行データから合成した音です。';
    $('watchRun').hidden=true;
    $('sampleRev').textContent='0';$('sampleGear').textContent='D';
    q('#previewControls a[href*="sound="]').textContent='サウンド試聴';
    $('showSpin').textContent='ノアの写真を見る';
    $('quickView').lastChild.nodeValue='車両ギャラリー';
    $('showSpin').href=link('garage.html'+release);
    $('showModel').textContent='車内を見る';
    $('showModel').href=link('garage.html'+release+'&view=driver');
    for(const [k,v] of Object.entries({circuit:'走行',studio:'スタジオ',skyline:'本栖湖',wet:'室内'}))
      q('[data-view="'+k+'"]').textContent=v;
    for(const [k,v] of Object.entries({7:'前席',12:'運転席',8:'ホイール',13:'後席',9:'ライト',10:'2列目',11:'荷室'}))
      q('[data-cam="'+k+'"]').textContent=v;
    $('details').replaceChildren(...[7,12,10,13,11,8,9].map(n=>q('[data-cam="'+n+'"]')));
    // The S-Z is RHD. The driver command still targets the driver door.
    for(const [act,v] of [[25,'左前席'],[24,'右前席']]){
      const b=q('[data-act="'+act+'"]');
      b.lastElementChild.textContent=v;
      b.setAttribute('aria-label',v+'ドアの開閉');
      $('frontDoors').appendChild(b);
    }
    for(const [act,v,text] of [[6,'B','Bレンジで減速を強める'],[7,'D','Dレンジで通常走行']]){
      const b=q('[data-act="'+act+'"]');b.textContent=v;b.title=text;b.setAttribute('aria-label',text);
    }
    q('[data-act="10"]').firstChild.nodeValue='走行レンジ ';
    const ring=$('wheelRing');
    ring.removeChild(ring.lastElementChild);
    ring.removeChild(ring.lastElementChild);
    ring.insertAdjacentHTML('beforeend','<g stroke="#fff" stroke-width="2.25" fill="none"><ellipse cx="100" cy="100" rx="19" ry="13"/><ellipse cx="100" cy="100" rx="5" ry="12"/><ellipse cx="100" cy="94" rx="14" ry="5"/></g>');
  }
  $('doors').hidden=true;
  $('vanRail').hidden=false;
  if(!van){
    $('vanDoorSwitch').hidden=true;
    $('vanRail').prepend(...$('doors').children);
  }
  const switches=[['doorSheet','vanDoorSwitch'],['paintSheet','vanPaintSwitch']];
  function sheet(which){
    for(const [panel,toggle] of switches){
      const visible=panel===which&&$(panel).hidden;
      $(panel).hidden=!visible;
      $(toggle).setAttribute('aria-expanded',String(visible));
    }
  }
  for(const [panel,toggle] of switches)$(toggle).onclick=()=>sheet(panel);
  for(const b of document.querySelectorAll('[data-fold]'))b.onclick=()=>sheet();
  document.addEventListener('pointerdown',e=>{
    if(!$('vanRail').contains(e.target))sheet();
  },{passive:true});
  const chip=q('#vanPaintSwitch i');
  const choices=paints.map(([code,title,color],i)=>{
    const b=document.createElement('button');
    b.innerHTML='<i class="paintSample"></i><span>'+title+'</span><small>'+code+'</small>';
    b.firstChild.style.setProperty('--color',color);
    const t=document.createElement('button');
    t.innerHTML='<i class="paintSample"></i>';
    t.firstChild.style.setProperty('--color',color);
    t.title=title;t.setAttribute('aria-label',title);
    $('finishChoices').appendChild(t);
    b.onclick=t.onclick=()=>{
      if(!window.running)return;
      window.Module._command(35,i,0);finishAt(i);paint(i);loadLinks();
      for(const key of ['changeWorld','tourLink','leaveTour','fullTour']){
        const dest=$(key);
        if(dest?.href)dest.href=link(dest.href);
      }
    };
    $('paintSheet').appendChild(b);
    return [b,t];
  });
  function paint(index){
    chip.style.setProperty('--color',paints[index][2]);
    $('vanPaintSwitch').title=paints[index][1];
    $('finishName').textContent=paints[index][1];
    choices.forEach((nodes,i)=>nodes.forEach(b=>b.setAttribute('aria-pressed',String(i===index))));
  }
  paint(window.vehiclePaint);
  let showing=false;
  const slides=[32,33,34].map(k=>q('[data-act="'+k+'"]'));
  function reflect(d){
    if(van&&d[13]){
      for(let i=0;i<3;i++)slides[i].setAttribute('aria-pressed',String(!!d[57+i]));
      const open=d[42]+d[43]+d[57]+d[58]+d[59];
      const count=q('#vanDoorSwitch small');
      if(count.textContent!==open+'/5')count.textContent=open+'/5';
    }
    if(showing&&!d[13])sheet();
    if(d[56]!==window.vehiclePaint){finishAt(d[56]);paint(d[56]);loadLinks();}
    showing=!!d[13];
  }
  const masks={left:2,right:1,driver:1,passenger:2,both:3,closed:0,sliders:12,gate:16,all:31,
              'slide-left':4,'slide-right':8};
  const mask=opts.get('doors')||'';
  const doors=Object.hasOwn(masks,mask)?masks[mask]:-1;
  return {views,stations,doors,reflect};
})();
