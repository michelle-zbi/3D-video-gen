import {makeClassroom} from '/reelkit/sets/classroom.js';
import {castOption} from '/reelkit/cast.js';
import {makeGround} from '/reelkit/sets/terrain.js';
import {swings} from '/reelkit/props/swings.js';

export function lesson(E, kid, pal) {
  const {THREE: Q, V, cam, put, idle, face, rbox, OV} = E;
  const room = makeClassroom(E, {x:0, wall:0x9adbd4, board:[['MATH ', '#134485'],['101','#e84e48']]});
  // Leave a clear central camera aisle between the outer rows.
  for(const o of room.CLASS.children){
    const {x,y,z}=o.position;
    if(o.isMesh && Math.abs(x)<5 && z>=-6 && y>=1 && y<4)o.visible=false;
  }
  makeGround(E,{style:'day',x:60,size:105,hills:true});
  swings(E).position.set(60,0,-24);
  const teacher = castOption(E,'mom',{glasses:'round',scale:1.09});
  const kids = [pal,...[0xe15794,0xf6b72d,0x366cc7,0x53be85].map(shirt=>castOption(E,'kid',{col:{shirt},scale:.84}))];
  function group(parent=room.CLASS,x=0,y=0,z=0){
    const g=new Q.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  const white=0xfff6da, cocoa=0x542813, gold=0xe38a32, ink=0x201731, red=0xe53844;
  // Waffles: hinged ears, jaw and independent front paws for the reversal.
  const dog=group(),head=group(dog,0,1.54,.29),specs=group(head,0,.08,.68),eyes=group(head), paws=[],ears=[];
  rbox(1.12,1.03,1.53,gold,dog,0,.85,-.21,.29);
  rbox(1.57,1.37,1.25,gold,head,0,0,0,.31);
  rbox(.33,1.18,.1,white,head,0,.04,.59,.05);
  rbox(1,.51,.56,white,head,0,-.26,.63,.21);
  rbox(.35,.23,.23,ink,head,0,-.16,.91,.09);
  const jaw=rbox(.31,.25,.19,0xff637e,head,0,-.53,.81,.08);
  for(const s of [-1,1]){
    ears.push(rbox(.43,1.15,.68,cocoa,head,s*.84,.06,.04,.19));
    rbox(.2,.28,.14,ink,eyes,s*.37,.08,.63,.06);
    rbox(.075,.08,.055,0xffffff,eyes,s*.34,.14,.71,.02);
    const ring=new Q.Mesh(new Q.TorusGeometry(.34,.052,8,32),new Q.MeshStandardMaterial({color:ink}));
    specs.add(ring);ring.position.set(s*.4,0,.09);
    paws.push(rbox(.43,.73,.52,white,dog,s*.39,.38,.36,.16));
    rbox(.43,.73,.52,gold,dog,s*.39,.38,-.68,.16);
  }
  rbox(.22,.085,.1,ink,specs,0,0,.09,.03);
  rbox(1.25,.22,1.12,red,dog,0,1.07,.05,.1);
  const chalk=rbox(1.4,.15,.15,0xffffff,head,0,-.47,1,.05);
  const glasses=E.D.addGlasses(kid,'round');
  const braces=group(kid.headGroup,0,-.21,.67);
  rbox(.58,.12,.04,white,braces,0,0,0,.02);
  for(let j=-2;j<=2;j++)rbox(.06,.08,.04,0x567398,braces,j*.11,0,.03,.01);
  const bag=group();rbox(2.6,2.34,1.25,0xe33c50,bag,0,1.17,0,.29);
  rbox(2.1,1,.48,0x92234a,bag,0,.72,.67,.16);rbox(1.94,.12,.1,0xffcb28,bag,0,1,.92,.04);
  rbox(2.1,.12,.89,ink,bag,0,2.31,0,.06);
  const desk=group();rbox(4.3,.25,2.35,0xe6ac66,desk,0,2.88,0,.1);
  for(const x of [-1.84,1.84])rbox(.2,2.78,.6,0x365c93,desk,x,1.39,0,.06);
  const pile=group();
  for(let j=0;j<40;j++)rbox(.52,.36,.45,0xffa323,pile,(j%5-2)*.54,.2+Math.floor(j/10)*.36,(j%2)*.52,.15).rotation.y=j*2;
  function sheet(label){
    const map=E.cv(512,602,c=>{
      c.fillStyle='#fffefa';c.fillRect(0,0,512,602);c.fillStyle='#add6ec';
      for(let i=0;i<602;i+=32){c.fillRect(0,i,512,2);c.fillRect(i,0,2,602);}
      c.fillStyle='#163785';c.textAlign='center';c.font='bold 65px Arial';c.fillText(label,256,104);
      if(label==='100%'){
        c.fillStyle='#c53040';c.font='bold 117px Arial';c.fillText('A+',256,269);
        c.fillStyle='#663219';for(const [x,y,r] of [[256,475,73],[158,410,27],[221,359,26],[291,359,26],[354,410,27]]){c.beginPath();c.arc(x,y,r,0,7);c.fill();}
      }
    });
    const p=new Q.Mesh(new Q.PlaneGeometry(2.1,2.47),new Q.MeshBasicMaterial({map,color:0xbacde0,side:Q.DoubleSide}));room.CLASS.add(p);return p;
  }
  const pages=['MATH','QUIZ','100%','TUESDAY'].map(sheet);
  const pizza=group(room.CLASS,0,6,-12.95);
  for(let j=0;j<4;j++){
    const slice=new Q.Mesh(new Q.CircleGeometry(1.8,24,j*Math.PI/2+.04,1.49),new Q.MeshBasicMaterial({color:j===3?0x21365b:0xf58a11}));pizza.add(slice);
    if(j!==3)rbox(.62,.62,.06,0xbe183a,pizza,Math.cos(j*1.57+.78),Math.sin(j*1.57+.78),.05,.24);
  }
  const names='hook blank excuse problem zip pup chew name office rule stay panic tutor specs board chalk draw fractions bell line price tray nap test snore save swap student shrink seat score back folder warning next ask look voice reverse end'.split(' ');
  const shots={};
  // [focus x, focus height, distance, elevation]. The front teaching strip stays clear of the student desks.
  const frames=[[0,3.7,9,1],[0,3.6,5,1],[-2,4.2,5,0],[-2,4.8,3.6,0],[0,1.5,5,1],[0,3.1,6,1],[0,3,4,.4],[0,3.8,4.6,0],[2,4,6,0],[2,5,4,0],[-1.4,1.4,5,1],[-2,4.6,4,0],[0,3,8,1],[0,1.5,4,0],[0,2,8,2],[0,1.6,4,0],[0,6,6,0],[-2,4,6,0],[0,3,10,2],[0,3,12,4],[0,4,6,1],[0,3.8,5,3],[-2,3.4,6,1],[1,4,6,.5],[-2,3.2,4,1],[-2,4.4,5,0],[-2,4,6,.5],[0,3,8,1],[-2,4.8,4,0],[0,4,7,2],[0,4.3,5,0],[0,4.3,4,0],[0,3.5,6,1],[2,4.4,5,0],[0,4,9,1],[2,5,4,0],[0,4.2,5,.5],[0,4.6,4,0],[0,4.6,4.5,0],[-2,4.6,3.6,0]];
  names.forEach((id,i)=>shots[id]=(lt,f,t)=>{
    if(id==='end' && f>.76)return shots.hook(0,(1-f)*1.7,t);
    room.day();const sin=Math.sin, bounce=Math.abs(sin(t*7)), rise=Math.min(1,f*2.4), z=-10;
    const sleeping=[22,24].includes(i), packed=[4,5,6,7,32].includes(i), tabletop=[20,21,29,30,31,34,35,36,37,38].includes(i);
    const actor=(c,x,d,yaw,expression)=>{put(c,x,d,yaw);idle(c,t);face(c,expression);};
    if([0,1,2,3,4,5,7,10,11,12,17,22,24,25,26,27,28,34,39].includes(i))actor(kid,-2,z,.16,[12,17,26].includes(i)?'grin':'shock');
    if([0,1,8,9,23,32,33,34,35].includes(i)){
      actor(teacher,2,z,-.22,i===9?'angry':'smile');if(i===8||i===35)E.point(teacher);
    }
    if(i===18||i===19){
      E.mood('day');dog.visible=false;
      kids.forEach((c,j)=>actor(c,60+.4*sin(j),z-j*3,.45,'grin'));
      cam(V(68+f*3,i===18?5:9,-3-f*5),V(60,3,i===18?-12:-16),68);
      return;
    }
    bag.visible=packed;bag.position.set(0,0,z+1);bag.rotation.z=i===4?.15*sin(lt*24):0;
    desk.visible=tabletop;desk.position.set(0,0,z+1);
    pile.visible=i===20||i===21;pile.position.set(0,3.04,z+1.4);
    pile.children.forEach((n,j)=>n.visible=i===20?j===2:j<10+30*rise);
    pizza.visible=i===16||i===17;pizza.scale.setScalar(i===16?.5+.65*f:1);
    pizza.rotation.z=i===16?(f-1)*5:0;
    dog.visible=![1,2,3,4,8,9,11,16,17,23,25,26,28,33,39].includes(i);
    const dx=sleeping?-2:i===10?-1.23:i===14?2-4*f:0;
    const base=packed?2.32*(i===5?rise:1):tabletop?3:sleeping?2.18:0;
    dog.position.set(dx,base+(sleeping?.05*sin(t*5):bounce*(i===14?.35:.08)),z+(sleeping?1.22:packed?1:tabletop?.65:1.1));
    dog.rotation.y=i===14?-1.15:.16*sin(t*3);dog.scale.setScalar(sleeping?.81:i===5?.05+.95*rise:1);
    head.rotation.z=sleeping?.4:.12*sin(t*4);eyes.scale.y=sleeping?.09:1;
    jaw.scale.y=i===38?.9+.7*sin(t*24):.85;chalk.visible=i===15;
    specs.visible=i>=13&&i<28;specs.scale.setScalar(i===13?rise:1);
    glasses.visible=i>=28;glasses.position.x=i===28?1.7*(1-rise):0;braces.visible=i===39;
    ears.forEach((e,j)=>{e.rotation.z=(j?1:-1)*(.18+.18*sin(t*9));});
    paws.forEach((p,j)=>{const up=(i===36&&j===0)||i===10;p.position.y=up?.38+rise*.69:.38;p.rotation.x=up?-1.35*rise:.32*sin(t*9+j*3.14);p.position.z=up?.98:.36;});
    pages.forEach(p=>p.visible=false);
    function show(n,x,y,d,s){const p=pages[n];p.visible=true;p.position.set(x,y,d);p.scale.setScalar(s);p.rotation.z=.08*sin(t*5);}
    if(i===1||i===23)show(i===1?0:1,0,3.55,z+1.5,.83);
    if(i===5||i===6)show(0,0,base+.55,z+2.43,.46*rise);
    if(i===30||i===31)show(2,0,4.2,z+2,.86);
    if(i===32)show(3,0,4.45-2.9*f,z+1.25,.7);
    if(i===39)show(0,-1.78,4.24,z+1.03,.23);
    const [x,y,d,h]=frames[i],angle=(i%2?1:-1)*(.36-.55*f),dist=d*(1.09-.18*f);
    cam(V(x+dist*sin(angle),y+h+.32*sin(f*3),z+1+dist*Math.cos(angle)),V(x,y,z+(i===16?-2:1)),68);
    if(i===16)cam(V(2-4*f,7-f,-4-2.45*f),pizza.position,68);
    const label={0:'TRUE!',4:'WOOF!',7:'WAFFLES',9:'NO PETS',12:'TUTOR?',16:'3 / 4',19:'RECESS',20:'1 NUGGET',21:'× 40',22:'Zzz',24:'Zzz',27:'STUDENT',29:'WAFFLES',34:'TUESDAY',38:'MY KID?!'}[i];
    if(label)OV.sfxWord({text:label,x:540,y:355,lt:lt-.08,color:'#ffd23a',size:112,dur:7});
  });
  return shots;
}
