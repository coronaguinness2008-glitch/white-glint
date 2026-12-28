'use strict';
(()=>{
  const $=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
  document.querySelector('.brand').id='garageLink';
  document.querySelector('.brand').setAttribute('aria-label','車種を選ぶ');
  document.querySelector('.brand').title='車種を選ぶ';
  document.querySelectorAll('a[href^="drive.html"]').forEach(el=>{
    if(window.noahSelected&&el.textContent.includes('V8サウンド'))el.textContent=el.textContent.replace('V8サウンド','ハイブリッド試聴');
    el.href=window.fleet.link(el.href);
  });
  const stops=window.grgtJourney,chart=window.grgtChart,version=new URL(document.currentScript.src).search;
  const rail=$('previews'),geo=$('geo'),atlas=$('atlas'),box=$('lightbox');
  const narrow=matchMedia('(max-width:1010px), (max-height:629px)');
  let selected=0;
  const byHash=()=>Math.max(0,stops.findIndex(p=>'#'+p.id===location.hash));
  const poster=place=>(place.id==='motosu'?'motosu':'spot-'+place.id)+'.webp'+version;
  const cards=stops.map((p,i)=>{
    const card=document.createElement('button');
    const img=new Image();img.alt='';img.src=poster(p);
    if(i>4)img.loading='lazy';
    img.onerror=()=>{img.hidden=true;};
    const text=document.createElement('span');text.textContent=p.name;
    card.append(img,text);
    card.onclick=()=>select(i);
    rail.append(card);return card;
  });
  function usePhoto(target,place){
    target.onerror=()=>{
      target.onerror=null;target.src='motosu.webp'+version;target.alt='本栖湖';
    };
    let route=poster(place);
    if(place.id==='motosu'&&target.id==='photo'){
      if(matchMedia('(orientation:portrait) and (max-width:690px)').matches)route='tall-motosu.webp'+version;
      if(matchMedia('(orientation:landscape) and (max-height:629px), (min-aspect-ratio:2/1)').matches)route='wide-motosu.webp'+version;
    }
    if(target.getAttribute('src')!==route)target.src=route;
    target.alt=place.subtitle+'　'+place.name;
  }
  function select(index,init=false){
    selected=(index+stops.length)%stops.length;
    const place=stops[selected],url=window.fleet.link('drive.html'+version+'&map=motosu&stop='+place.id);
    $('garageLink').href=window.fleet.link('garage.html'+version+'&map=motosu&stop='+place.id);
    $('name').textContent=place.name;
    $('english').textContent=place.en;
    $('altitude').textContent=place.alt;
    $('road').textContent=place.road;
    $('intro').textContent=place.description;
    $('index').textContent=String(place.idx).padStart(2,'0');
    $('go').href=url;
    $('auto').href=url+'&auto=1';
    $('view').href=url+'&vista=1';
    $('show').dataset.place=place.id;
    usePhoto($('photo'),place);
    if(box.open)usePhoto($('big'),place);
    $('bigName').textContent=place.name;
    for(let i=0;i<cards.length;i++)cards[i].setAttribute('aria-pressed',String(i===selected));
    const card=cards[selected];
    const left=card.offsetLeft-rail.offsetLeft;
    if(left<rail.scrollLeft+4||left+card.offsetWidth+3>rail.scrollLeft+rail.clientWidth){
      rail.scrollTo({left:left-(rail.clientWidth-card.offsetWidth)*.49,
        behavior:init||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    if(!init&&location.hash!=='#'+place.id)history.replaceState(null,'','#'+place.id);
    const n=chart.sections.findIndex((s,j)=>s<=place.station&&place.station<chart.sections[j+1]);
    $('segment').setAttribute('d',chart.paths[n]);
    drawMap(true);
  }
  for(const b of all('.prev,.next'))b.onclick=()=>select(selected+(b.matches('.prev')?-1:1));
  $('enlarge').onclick=()=>{usePhoto($('big'),stops[selected]);box.showModal();};
  $('about').onclick=()=>$('info').showModal();
  for(const d of all('dialog')){
    d.querySelector('.close').onclick=()=>d.close();
    d.onclick=e=>{if(e.target===d)d.close();};
  }
  function swipe(el){
    let initial=null;
    el.addEventListener('touchstart',e=>{
      initial=e.touches.length===1?e.touches[0]:null;
    },{passive:true});
    el.addEventListener('touchend',e=>{
      if(!initial)return;
      const end=e.changedTouches[0],x=end.clientX-initial.clientX,y=end.clientY-initial.clientY;
      if(Math.abs(x)>52&&Math.abs(x)>Math.abs(y)*1.55)select(selected+(x<0?1:-1));
      initial=null;
    });
  }
  swipe($('photo').parentElement);swipe(box);
  rail.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&rail.scrollWidth>rail.clientWidth&&!e.ctrlKey){
      rail.scrollLeft+=e.deltaY;e.preventDefault();
    }
  },{passive:false});
  const routes=chart.paths.join('');
  $('lines').innerHTML='<path class="outline" d="'+routes+'"/><path class="route" d="'+routes+'"/><path class="section" id="segment"/><path class="trip" id="walk"/>';
  const px=(x,z)=>[(x-chart.x)/chart.scale,(chart.z-z)/chart.scale];
  const anchors=[
    [1,-1],[10,1,-575,6284],[3,1],[4,1],[5,1],[6,-1,-220,-8573],
    [8,-1,-2858,-5006],[9,-1,-2626,-2669]
  ];
  const groups={2:1,7:6,11:1,12:6};
  const pins=anchors.map(([idx,side,a,b])=>{
    const place=stops[idx-1];
    const el=document.createElement('button');
    el.innerHTML='<i></i><b>'+place.name+'</b>';
    if(side<0)el.classList.add('left');
    el.onclick=()=>{select(idx-1);toggle(false);};
    $('pins').append(el);
    return {el,idx,side,pt:px(a??place.x,b??place.z)};
  });
  for(const [name,x,z,side] of [['毛無山',-4170,2715,-1],['雨ヶ岳',-2834,4876,-1],['富士山',12477.551,-3237.74,1]]){
    const el=document.createElement('span');el.className='poi'+(side<0?' left':'');
    el.innerHTML='<i></i><b>'+name+'</b>';$('pins').append(el);
    pins.push({el,idx:0,peak:name==='富士山',side,pt:px(x,z)});
  }
  let zoom=1,dx=0,dy=0,scale=0,left=0,top=0;
  const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
  function drawMap(follow=false){
    const w=geo.clientWidth,h=geo.clientHeight;
    if(!w||!h)return;
    const room=(w<550&&h<830?Math.max(0,91-h*.085):0);
    const base=Math.min(((h-room)*.927)/chart.h,w/883),unit=zoom*base;
    const place=stops[selected],id=groups[place.idx]||place.idx;
    const target=pins.find(p=>p.idx===id);
    if(zoom>1&&follow&&target){
      dx=unit*(chart.w*.5-target.pt[0]);dy=unit*(chart.h*.5-target.pt[1]);
    }
    const ax=(zoom-1)*chart.w*base*.67,ay=(zoom-1)*chart.h*base*.54;
    dx=limit(dx,-ax,ax);dy=limit(dy,-ay,ay);
    const l=(w-chart.w*unit)*.5+dx,t=(h+room-chart.h*unit)*.5+dy+h*.026;
    scale=unit;left=l;top=t;
    Object.assign($('terrain').style,{width:chart.w*unit+'px',height:chart.h*unit+'px',transform:'translate('+l+'px,'+t+'px)'});
    const tiny=h<560;
    for(const {el,pt,idx,peak} of pins){
      const x=l+pt[0]*unit,y=t+pt[1]*unit;
      el.hidden=(idx===0&&(peak?(x>w-108||x<8):(tiny||w<420)));
      if(idx===3)el.classList.toggle('left',tiny&&zoom<1.42);
      el.style.left=x+'px';el.style.top=y+'px';
      if(!idx)continue;
      el.classList.toggle('active',idx===id);
      el.setAttribute('aria-pressed',String(id===idx));
      el.lastElementChild.textContent=idx===id?place.name:stops[idx-1].name;
      el.setAttribute('aria-label',el.lastElementChild.textContent+'を選択');
      if(id===idx&&el.textContent!==stops[idx-1].name)el.onclick=()=>toggle(false);
      else el.onclick=()=>{select(idx-1);toggle(false);};
    }
    const point=px(place.x,place.z);
    $('walk').setAttribute('d',target?'M'+point.join(' ')+'L'+target.pt.join(' '):'');
    const metres=unit<.27?2000:unit>.98?500:1000;
    $('scale').textContent=metres<1000?metres+' m':metres/1000+' km';
    $('scale').style.width=metres/10*unit+'px';
    $('zoomOut').disabled=zoom<=1;
    $('zoomIn').disabled=zoom>=4;
  }
  function changeZoom(to,origin){
    const old=zoom;
    zoom=limit(to,1,4);
    if(origin){
      const r=geo.getBoundingClientRect();
      const a=origin[0]-r.left-geo.clientWidth/2,b=origin[1]-r.top-(top+chart.h*.5*scale-dy);
      dx=a-(a-dx)*zoom/old;dy=b-(b-dy)*zoom/old;
    }
    drawMap(!origin);
  }
  $('zoomIn').onclick=()=>changeZoom(zoom*1.57);
  $('zoomOut').onclick=()=>changeZoom(zoom/1.57);
  $('fit').onclick=()=>changeZoom(1);
  geo.onwheel=e=>{e.preventDefault();changeZoom(zoom*Math.exp(-.0017*e.deltaY),[e.clientX,e.clientY]);};
  const hands=new Map();
  const span=()=>{const [a,b]=hands.values();return Math.max(5,Math.hypot(a.x-b.x,a.y-b.y));};
  geo.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    geo.setPointerCapture(e.pointerId);hands.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  geo.onpointermove=e=>{
    const prev=hands.get(e.pointerId);if(!prev)return;
    const two=hands.size===2,old=two?span():1;
    hands.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(two){
      const [a,b]=hands.values();
      changeZoom(zoom*span()/old,[(a.x+b.x)/2,(a.y+b.y)/2]);
    }else{
      dx+=e.clientX-prev.x;dy+=e.clientY-prev.y;drawMap();
    }
  };
  geo.onlostpointercapture=e=>hands.delete(e.pointerId);
  function toggle(open){
    open=!!open&&narrow.matches;
    $('show').inert=open;
    document.body.classList.toggle('mapping',open);
    if(open){drawMap(true);$('closeMap').focus({preventScroll:true});}
  }
  document.querySelector('.mapSwitch').onclick=()=>toggle(true);
  $('closeMap').onclick=()=>toggle(false);
  window.onresize=()=>{usePhoto($('photo'),stops[selected]);if(!narrow.matches)toggle(false);drawMap();};
  window.onhashchange=()=>select(byHash(),true);
  window.onkeydown=e=>{
    if(e.key==='Escape'){toggle(false);return;}
    if($('info').open)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')select(selected+(e.key==='ArrowLeft'?-1:1));
  };
  select(byHash(),true);
  if('serviceWorker' in navigator&&isSecureContext){
    navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
  }
})();

