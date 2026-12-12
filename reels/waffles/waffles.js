// Shared likeness from the first film; independent animation controls.
export function waffles(E,root){
  const {THREE:Q,rbox}=E;
  function group(parent=root,x=0,y=0,z=0){
    const g=new Q.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  const white=0xfff6da, cocoa=0x542813, gold=0xe59650, ink=0x201731, red=0xe53844;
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
  return {dog,head,eyes,specs,jaw,ears,paws,chalk};
}
