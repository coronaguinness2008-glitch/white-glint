'use strict';
// Western tour controls, in local metres with true north up. There is no
// geolocation permission or external tile dependency.
window.grgtTour=(()=>{
  const query=new URLSearchParams(location.search);
  const version=new URL(document.currentScript.src).search;
  const places=window.grgtJourney, $=id=>document.getElementById(id);
  const station=query.get('stop');
  const selected=places.find(p=>p.id===station)||places[0];
  const enabled=query.get('map')==='motosu'&&!query.has('shot');
  window.westernTour=enabled;
  const crossings=[
    ['motosu','本栖'],['fumoto','麓朝霧'],['inokashira','猪之頭入口'],
    ['chikusan','畜産試験場北'],['shiraito','白糸ノ滝方面分岐']
  ];
  window.initialJunction=crossings.findIndex(p=>p[0]===query.get('junction'))+1;
  window.initialStop=selected.idx;
  window.startVista=query.get('vista')==='1';
  window.autoTour=query.get('auto')==='1';
  window.tourLight=Math.max(0,['day','sunset','rain'].indexOf(query.get('light')));
  window.mapSamples=Math.min(16,Math.max(0,Number(query.get('frames'))|0));
  const tourURL=place=>window.fleet.link('motosu.html'+version+'#'+place.id);
  const gameURL=window.fleet.link('drive.html'+version);
  $('tourLink').href=$('changeWorld').href=tourURL(selected);
  $('leaveTour').href=gameURL;
  if(!enabled)return {enabled:false};
  document.body.classList.add('western');
  document.title=selected.name+' · '+window.fleet.name;
  $('changeWorld').querySelector('b').textContent='富士スピードウェイ';
  $('changeWorld').href=gameURL;
  $('tourLink').firstChild.nodeValue='周遊マップへ';
  $('map').setAttribute('aria-label','現在地と周辺の道路、北が上');
  let run,reset,view=0,nearby=selected.idx,data,resume=false,stationM=selected.station;
  const dialog=$('places');
  const item=id=>places[id-1]||places[0];
  const number=id=>String(id).padStart(2,'0');
  const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  const distance=d=>d<1000?Math.max(0,Math.round(d))+' m':(d/1000).toFixed(1)+' km';
  function request(id,vista){
    if(!enabled||!run)return;
    const place=item(id);
    resume=false;
    reset();
    if(dialog.open)dialog.close();
    run(30,place.idx,Number(vista));
    const url=new URL(location.href);
    url.searchParams.delete('junction');
    url.searchParams.set('stop',place.id);
    if(vista)url.searchParams.set('vista','1');else url.searchParams.delete('vista');
    history.replaceState(null,'',url);
    document.title=place.name+' · '+window.fleet.name;
  }
  function previousNext(step){
    request(1+((view||nearby)-1+step+places.length)%places.length,!!view);
  }
  function toggleView(){
    reset();
    run(31,view?0:nearby);
  }
  function pick(){
    if(dialog.open)return;
    reset();
    resume=!window.lastFrame?.[22]&&!window.lastFrame?.[13];
    if(resume)run(13);
    for(const p of places){
      $('place-'+p.id).classList.toggle('chosen',p.idx===(view||nearby));
    }
    $('fullTour').href=tourURL(item(view||nearby));
    dialog.showModal();
    $('place-'+item(view||nearby).id).scrollIntoView({block:'nearest'});
  }
  function connect(command,resetInput){
    run=command;reset=resetInput;
    $('tourOpen').onclick=$('vistaPlace').onclick=pick;
    $('tourAuto').onclick=()=>command(12);
    $('tourVista').onclick=$('vistaBack').onclick=toggleView;
    $('vistaPrev').onclick=()=>previousNext(-1);
    $('vistaNext').onclick=()=>previousNext(1);
    const choice=$('crossingChoice');
    crossings.forEach(([id,title],idx)=>{
      const option=new Option(title,id);
      choice.add(option);
      if(idx+1===window.initialJunction)choice.selectedIndex=idx;
    });
    $('junctions').onsubmit=e=>{
      e.preventDefault();
      resume=false;reset();dialog.close();
      run(37,choice.selectedIndex+1);
      const url=new URL(location.href);
      url.searchParams.set('junction',choice.value);
      for(const key of ['stop','vista'])url.searchParams.delete(key);
      history.replaceState(null,'',url);
      document.title=crossings[choice.selectedIndex][1]+' · '+window.fleet.name;
    };
    $('placesClose').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{
      if(resume)command(13);
      resume=false;
    });
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    };
    for(const p of places){
      const row=document.createElement('div');
      row.id='place-'+p.id;
      row.innerHTML='<span>'+number(p.idx)+'</span><b>'+p.name+'<small>'+p.road+' ・ '+p.alt+' m</small></b>';
      for(const [vista,title] of [[false,'走る'],[true,'展望']]){
        const b=document.createElement('button');
        b.type='button';b.textContent=title;b.setAttribute('aria-label',p.name+' '+title);
        b.onclick=()=>request(p.idx,vista);row.append(b);
      }
      $('placeList').append(row);
    }
  }
  async function prepare(module,loadStep){
    loadStep('本栖湖と富士山西麓の地形を読み込み中',5);
    const response=await fetch('motosu.data'+version);
    if(!response.ok)throw Error('Tour data '+response.status);
    const raw=await response.arrayBuffer();
    const table=new DataView(raw);
    const signature=table.getUint32(0,false);
    if(signature!==0x57465232)throw Error('Tour format');
    const names=['course.bin','terrain.bin','trees.bin','villages.bin','wayfinding.png','traffic.bin'];
    const sizes=names.map((_,i)=>table.getUint32(4+4*i,true));
    const size=sizes.reduce((a,b)=>a+b,0);
    if(size>64*1024*1024||sizes[0]!==51747*32)throw Error('Tour size');
    loadStep('地形と道路を展開中',17);
    const stream=new Blob([new Uint8Array(raw,4+4*names.length)]).stream().pipeThrough(new DecompressionStream('gzip'));
    let bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    if(bytes.length!==size)throw Error('Incomplete map');
    (module.preRun||=[]).push(()=>{
      module.FS.mkdirTree('/data/motosu');
      let i=0;
      names.forEach((name,n)=>{
        module.FS.writeFile('/data/motosu/'+name,bytes.subarray(i,i+sizes[n]),{canOwn:true});
        i+=sizes[n];
      });
      bytes=null;
    });
    loadStep(window.fleet.name+'と周辺の景色を準備中',22);
  }
  function attach(route){data=route;}
  let prevStation=-1;
  function map(d){
    const n=data.length/8;
    const s=Math.floor(d[8])%n;
    if(s===prevStation&&Math.abs(d[9]-map.lastOffset)<.3)return;
    prevStation=s;map.lastOffset=d[9];
    const dx=data[((s+4)%n)*8]-data[s*8],dz=data[((s+4)%n)*8+1]-data[s*8+1];
    const x=data[s*8]+dz*d[9]/4,z=data[s*8+1]-dx*d[9]/4;
    let ahead='',trail='',line='';
    // One screen spans ~1.1 km. Draw the approach behind in grey.
    for(let j=-840;j<=840;j+=8){
      const i=8*((n+j+s)%n);
      const px=(130+(data[i]-x)*.236).toFixed(1);
      const py=(80-(data[i+1]-z)*.236).toFixed(1);
      const xy=px+' '+py;
      line+=(line?'L':'M')+xy;
      if(j<=0)trail+=(trail?'L':'M')+xy;
      if(j>=0)ahead+=(ahead?'L':'M')+xy;
    }
    $('routeBase').setAttribute('d',line);$('route').setAttribute('d',ahead);$('pitPath').setAttribute('d',trail);
    const angle=Math.atan2(dx,dz)*180/Math.PI;
    $('pin').setAttribute('transform','translate(130 80)rotate('+angle+')');
  }
  const roads=[[8013,'本栖湖畔線'],[12048,'国道300号'],[29034,'国道139号'],[30760,'白糸ノ滝入口'],
               [41190,'県道414号'],[51364,'国道139号'],[51747,'国道300号']];
  function update(d){
    view=d[52]|0;stationM=d[8];nearby=d[54]||selected.idx;
    const studio=!!d[13];
    if(studio)view=0;
    const v=item(view||nearby);
    const body=document.body;
    body.classList.toggle('vista',!!view);
    $('tourBar').hidden=!!view||studio||d[15]===4;
    $('vistaBar').hidden=!view;
    $('tourAuto').setAttribute('aria-pressed',String(!!d[21]));
    const badge=$('limitBadge'),signal=$('signalAdvice');
    badge.hidden=studio||!!view||d[15]===4||!d[67];
    signal.hidden=badge.hidden||d[68]<0||d[70]>156;
    if(!badge.hidden){
      setText(badge,String(d[67]));
      badge.classList.toggle('exceed',d[0]>d[67]+.05);
      badge.setAttribute('aria-label','区間の速度上限 '+d[67]+' km/h');
    }
    if(!signal.hidden){
      const id=d[68]>>1,aspect=d[69]|0;
      const title=crossings[id][1];
      signal.dataset.phase=String(aspect);
      signal.setAttribute('aria-label',title+'　'+['青信号','黄信号','赤信号'][aspect]);
      setText($('signalName'),title);
      setText($('lineDistance'),distance(d[70]));
    }
    if(studio)return;
    const road=roads.find(r=>stationM<r[0])?.[1]||'本栖湖畔線';
    setText($('venue'),'WEST FUJI');
    setText($('place'),view?v.name:road);
    if(view){
      setText($('vistaTitle'),v.name);
      $('vistaPlace').setAttribute('aria-label','行き先を選ぶ　'+v.name);
    }else{
      const n=data?.length/8||51747;
      const next=places.reduce((a,b)=>(b.station+n-stationM)%n<(a.station+n-stationM)%n?b:a,places[0]);
      const near= Math.abs(stationM-v.station)<86;
      setText($('tourLocation'),near?v.name:'次は '+next.name);
      const m=near?road:distance((next.station+n-stationM)%n);
      setText($('tourDistance'),m+'　標高 '+Math.round(d[53])+' m');
      $('tourVista').setAttribute('aria-label',v.name+'の景色を見る');
      if(data)map(d);
    }
  }
  function key(code){
    if(code==='KeyX')toggleView();
    else if(code==='KeyJ'||code==='KeyK')previousNext(code==='KeyJ'?-1:1);
    else if(code==='KeyY')pick();
    else return false;
    return true;
  }
  return {enabled,prepare,attach,connect,update,key,selected,get open(){return dialog.open;},get vista(){return !!view;}};
})();

