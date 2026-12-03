// Costume sculptures use the original local bone coordinates. The base model
// builder batches these pieces with the body, including its palette and skin weights.
import * as THREE from '../../lib/three.module.min.js';

import { modelTorso, organicBox, paintedFace } from './hero-sculpt.js';

import { fitHeads, hasHeadArt } from './head-models.js';
import { hasBody, hasFullBody, fitSculptedHead } from './body-models.js';
import { tailor } from './regalia.js';
import { sculptLimbs } from './limb-sculpt.js';

const metal = { kind: 'metal' }, glow = { kind: 'glow', glow: 1.32 }, unchanged = { fixedPigment: true, tile: 0 };
const sides = [-1, 1];
const brass = '#e7b458', bone = '#f0dfbe', ink = '#252339';
const cloth = 1, leather = 2, steel = 3, scales = 4, hair = 5, ivory = 6, stone = 7;
const tech = 8, lava = 10, silk = 11, rubber = 12, gold = 13, shell = 14, enamel = 15;
const surfaces = {
  bristle: leather, voidwalker: silk, gogo: enamel, malgore: leather, bolt: rubber,
  pipper: cloth, webline: tech, fizz: stone, rattle: ivory, ironclad: stone, venomaw: rubber,
  gammoth: 0, 'gwi-ma': lava, cinderback: cloth, skiff: cloth, 'hip-hop': enamel,
  rivet: tech, brimshell: scales, nebulo: shell,
};
function tileFor(c, color, options) {
  if (options.paintTile !== undefined) return options.paintTile;
  if (options.tile !== undefined) return options.tile;
  const look = c.look;
  if (look) {
    if ([look.skin, look.eyes, look.lips, '#fff7e9'].includes(color)) return 0;
    if ([look.hair, look.shade, look.highlight].includes(color)) return hair;
    if (color === look.boots) return leather;
    if (color === look.jacket) return look.hunter ? tech : silk;
  }
  if (options.kind === 'metal') return c.id === 'venomaw' ? rubber : steel;
  if (c.keep?.includes(color)) return 0;
  return surfaces[c.id] ?? cloth;
}

// Each part maps into one padded atlas tile. Box bevels use their dominant face
// projection. Native curved surfaces retain the continuous UVs of the primitive.
function surface(geometry, tile) {
  const { position, normal, uv } = geometry.attributes;
  const column=tile<64 ? tile%8 : 8+(tile-64)%2;
  const row=tile<64 ? Math.floor(tile/8) : Math.floor((tile-64)/2);
  const mapped = new Float32Array(position.count * 2);
  const project = !uv || geometry.type === 'ExtrudeGeometry';
  if (project) geometry.computeBoundingBox();
  for (let i = 0; i < position.count; i++) {
    let u, v;
    if (project) {
      const { min, max } = geometry.boundingBox;
      const x = (position.getX(i) - min.x) / (max.x - min.x || 1);
      const y = (position.getY(i) - min.y) / (max.y - min.y || 1);
      const z = (position.getZ(i) - min.z) / (max.z - min.z || 1);
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      u = nx > ny && nx > nz ? z : x;
      v = ny > nx && ny > nz ? z : y;
    } else { u = uv.getX(i); v = uv.getY(i); }
    mapped[2*i] = (column + 0.04 + THREE.MathUtils.clamp(u, 0, 1) * 0.92) / 10;
    mapped[2*i+1] = (7 - row + 0.04 + THREE.MathUtils.clamp(v, 0, 1) * 0.92) / 8;
  }
  geometry.setAttribute('costumeUV', new THREE.BufferAttribute(mapped, 2));
}

function oval(part, x, y, z, rx, ry, rz, color, options = {}) {
  part.geo(new THREE.SphereGeometry(1, 12, 8).scale(rx, ry, rz), x, y, z, color, options);
}
function ring(part, x, y, z, radius, tube, color, options = {}) {
  part.geo(new THREE.TorusGeometry(radius, tube, 6, 18), x, y, z, color, options);
}
function plate(part, points, z, depth, color, options = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const bevel = Math.min(0.014, depth * 0.25);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:true, bevelThickness:bevel,
    bevelSize:bevel, bevelSegments:1, steps:1, curveSegments:1 });
  if (options.mask) {
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), dy=pos.getY(i)-.25;
      pos.setZ(i,pos.getZ(i)+Math.sqrt(Math.max(.002,.244**2-x*x-dy*dy)));
    }
    geo.computeVertexNormals();
  }
  part.geo(geo, 0, 0, z, color, options);
}

// Control points carry their own radii so horns, locks, vines and stitching
// can sweep away from the silhouette without stacks of intersecting cones.
function sweep(part, points, color, options = {}) {
  const path = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
  const segments = (points.length-1)*3, around = 7;
  const frames = path.computeFrenetFrames(segments, false);
  const pos = [], uv = [], indices = [], center = new THREE.Vector3();
  for (let i=0; i<=segments; i++) {
    const u = i / segments;
    const t = path.getUtoTmapping(u);
    path.getPoint(t, center);
    const k = Math.min(points.length-2, Math.floor(t*(points.length-1)));
    const radius = Math.max(0.001, THREE.MathUtils.lerp(points[k][3], points[k+1][3], t*(points.length-1)-k));
    for (let j=0; j<=around; j++) {
      const angle = j/around * Math.PI*2;
      const p = center.clone().addScaledVector(frames.normals[i], radius*Math.cos(angle))
        .addScaledVector(frames.binormals[i], radius*Math.sin(angle));
      pos.push(p.x,p.y,p.z); uv.push(j/around,u);
      if (i && j) {
        const d = i*(around+1)+j, a = d-around-2;
        indices.push(a,a+1,d,a,d,d-1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); g.computeVertexNormals();
  part.geo(g,0,0,0,color,options);
}
function mirrored(part, side, path, color, options) {
  sweep(part, path.map(([x,y,z,r]) => [x*side,y,z,r]), color, options);
}
function badge(part,x,y,z,size,color,options) {
  plate(part,[[x,y+size],[x+size*.72,y],[x,y-size],[x-size*.72,y]],z,.022,color,options);
}
function shoulder(part, width, height, depth, color, options) {
  oval(part,0,.025,0,width,height,depth,color,options);
}
function flower(part,x,y,z,r,petals,middle) {
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*2/5;
    oval(part,x+Math.sin(a)*r*.6,y+Math.cos(a)*r*.6,z,r*.53,r*.60,r*.33,petals,{rz:-a});
  }
  oval(part,x,y,z+r*.22,r*.41,r*.41,r*.36,middle);
}

function reptileFace(head,scale,baby) {
  for(const side of sides){
    const orb=(x,y,z,w,h,d,tint,opts)=>oval(head,side*x*scale,y*scale,z*scale,w*scale,h*scale,d*scale,tint,opts);
    orb(.193,.417,.346,.084,baby?.053:.043,.035,'#f8d880',{rz:side*(baby?.05:.18)});
    orb(.17,.417,.378,.024,.034,.012,'#302736');
    orb(.176,.432,.391,.009,.008,.004,'#fff5cb');
    orb(.158,.334,.65,.042,.021,.019,'#214e3c',{rz:side*.33});
    orb(.231,.297,.471,.082,.072,.126,'#3a7953');
    for(let i=0;i<3;i++)orb(.235-i*.033,.311+i*.013,.551+i*.023,.012,.008,.009,'#69a268');
    const tooth=new THREE.ConeGeometry(.037*scale,.126*scale,9);
    tooth.rotateZ(Math.PI+side*.13);head.geo(tooth,side*.184*scale,.229*scale,.618*scale,bone);
  }
}
function drape(part,side,top,width,drop,z,color,trim){
  const columns=8,rows=6,xyz=[],uv=[],index=[];
  for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){
    const u=x/columns,v=y/rows;
    const edge=Math.sin(u*Math.PI);
    const px=side*(width*(.06+.91*u)+v*width*(.04+.31*u));
    const py=top-v*(drop*(.65+.35*edge))-.05*u;
    const pz=z*(1-.50*u*u)+v*.043+.039*Math.sin(3*u*Math.PI)*v;
    xyz.push(px,py,pz);uv.push(u,1-v);
    if(x&&y){const d=y*(columns+1)+x,a=d-columns-2;index.push(a,d,a+1,a,d-1,d);}
  }
  if(side<0)index.reverse();
  const surface=new THREE.BufferGeometry();surface.setIndex(index);
  surface.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  surface.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));surface.computeVertexNormals();
  part.geo(surface,0,0,0,color,{tile:cloth});
  const path=[];
  for(let x=0;x<=columns;x+=2){const i=(rows*(columns+1)+x)*3;path.push([xyz[i],xyz[i+1],xyz[i+2],.012]);}
  sweep(part,path,trim);
}
// These designs use physical eye sockets, articulated-looking jaws, layered
// ornament and swept silhouettes. All pieces batch with their head material.
const nativeHeads = {
  malgore(head) {
    oval(head,0,.36,-.01,.46,.42,.38,'#915b58');
    oval(head,0,.22,.26,.33,.20,.25,'#b97b70');
    oval(head,0,.20,.453,.21,.106,.066,'#c0897f');
    for(const s of sides){
      oval(head,s*.098,.216,.509,.056,.035,.019,'#4e3439',{rz:s*.26});
      eye(head,s,.205,.435,.305,.111,.064,'#dd9537',-.42);
      mirrored(head,s,[[.066,.50,.36,.048],[.21,.515,.34,.068],[.34,.59,.22,.032]],'#59383c');
      mirrored(head,s,[[.26,.14,.32,.105],[.35,.16,.44,.085],[.40,.29,.47,.052],[.38,.42,.45,.002]],bone);
      mirrored(head,s,[[.31,.56,-.02,.147],[.49,.60,-.07,.109],[.60,.69,-.16,.008]],'#834944');
    }
    crown(head,.40,.63,.35,.34,'#443043','#dda941');
    badge(head,0,.737,.346,.091,'#ff9740',glow);
  },
  bolt(head) {
    oval(head,0,.32,-.02,.33,.32,.32,'#2d63c0');
    for(const s of sides){
      mirrored(head,s,[[.18,.53,-.03,.105],[.235,.66,-.045,.075],[.274,.741,-.060,0]],'#2e57a7');
      mirrored(head,s,[[.194,.555,.042,.054],[.235,.646,.015,.037],[.254,.684,-.005,0]],'#ddad78');
      for(let i=0;i<3;i++)mirrored(head,s,[[.10,.54-i*.12,-.05,.135],[.23,.55-i*.12,-.20,.138],[.34-i*.02,.50-i*.135,-.39,.090],[.39-i*.045,.35-i*.14,-.62+i*.035,.002]],i%2?'#275ebc':'#376dd0');
      eye(head,s,.102,.361,.272,.125,.124,'#4ba54e',-.18,unchanged);
      mirrored(head,s,[[.008,.422,.31,.035],[.108,.481,.277,.048],[.215,.506,.22,.011]],'#2652a2');
      oval(head,s*.097,.206,.264,.158,.096,.129,'#e2b783',unchanged);
    }
    oval(head,0,.261,.383,.061,.048,.057,'#282637',unchanged);
    sweep(head,[[.015,.164,.381,.007],[.092,.156,.379,.011],[.158,.188,.355,.004]],'#62412e');
  },
  pipper(head){
    oval(head,0,.266,0,.265,.273,.231,'#ecb382',unchanged);
    for(const s of sides){
      oval(head,s*.253,.236,-.006,.066,.084,.056,'#e2a074',unchanged);
      eye(head,s,.089,.321,.19,.070,.087,'#3d81ac',-.09,unchanged);
      mirrored(head,s,[[.026,.404,.201,.018],[.095,.426,.192,.028],[.151,.407,.164,.012]],'#48303a',unchanged);
      oval(head,s*.16,.193,.154,.094,.093,.077,'#ebb083',unchanged);
      for(let i=0;i<3;i++)oval(head,s*(.046+i*.045),.176+i*.014,.248-i*.018,.071-i*.008,.038,.045,'#33232a',{...unchanged,rz:s*(.17+i*.12)});
    }
    oval(head,0,.238,.252,.103,.08,.107,'#f0a477',unchanged);
    oval(head,0,.481,-.029,.314,.209,.266,'#d63439');
    oval(head,0,.416,.174,.263,.039,.204,'#ac2534',{rx:-.13});
    oval(head,0,.523,.226,.067,.071,.016,'#f8e9ce',unchanged);
    plate(head,[[-.036,.52],[-.036,.55],[.018,.55],[.036,.532],[.027,.512],[.003,.506],[.003,.484],[-.023,.484],[-.023,.517]],.244,.011,'#bd3139');
  },
  webline(head){
    oval(head,0,.211,-.012,.234,.283,.219,'#cb3546');
    // All the web filaments lie on the same ellipsoid as the mask.
    const maskZ=(x,y)=>.219*Math.sqrt(Math.max(.006,1-(x/.234)**2-((y-.211)/.283)**2))-.010;
    const thread=(pts,r)=>sweep(head,pts.map(([x,y])=>[x,y,maskZ(x,y),r]),'#522a3a');
    for(const s of sides){
      for(const end of [[.12,.44],[.212,.32],[.224,.18],[.175,.049],[.081,-.018]]){
        const line=[];for(let i=0;i<=6;i++){const t=i/6;line.push([s*(.009+t*(end[0]-.009)),.245+t*(end[1]-.245)]);}thread(line,.0046);
      }
      for(let i=1;i<=3;i++){
        const t=i/4;thread([[s*.12*t,.245+.195*t],[s*.17*t,.245+.097*t],[s*.212*t,.245+.075*t],[s*.210*t,.245-.016*t],[s*.224*t,.245-.065*t],[s*.185*t,.245-.10*t],[s*.175*t,.245-.196*t]],.0044);
      }
      const lens=[[.024,.274],[.091,.306],[.198,.367],[.182,.285],[.133,.215],[.076,.193],[.04,.216]];
      const lensMesh=(shrink,tint,dz)=>{
        const pts=lens.map(([x,y])=>[s*(.104+(x-.104)*shrink),.265+(y-.265)*shrink]);
        const pos=[],ctr=[s*.104,.265],v=([x,y])=>[x,y,maskZ(x,y)+dz];
        for(let i=0;i<pts.length;i++){const tri=[v(ctr),v(pts[i]),v(pts[(i+1)%pts.length])];if(s===1)tri.reverse();pos.push(...tri.flat());}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();head.geo(g,0,0,0,tint);
      };
      lensMesh(1.16,'#192337',.011);lensMesh(.87,'#f4fbfb',.019);
    }
  },
  fizz(head){
    head.box(.55,.50,.50,0,.24,0,'#367a46');
    for(let i=0;i<5;i++){
      const y=.048+i*.099;
      head.box(.54+(i%2)*.021,.103,.496,0,y,0,i%2?'#52854a':'#619d4d');
      for(const s of sides)oval(head,s*.231,y,-.091+(i%2)*.062,.068,.060,.124,i%2?'#5d9855':'#3d754e');
    }
    for(const s of sides){
      head.box(.159,.114,.032,s*.128,.30,.252,'#183331');
      head.box(.058,.057,.025,s*.116,.303,.277,'#b8ed7f',{kind:'glow',glow:1.19});
      mirrored(head,s,[[.09,.41,.234,.037],[.17,.421,.216,.044],[.237,.445,.161,.014]],'#78a352');
      for(let i=0;i<2;i++)mirrored(head,s,[[.084+i*.075,.45,.08-i*.11,.076],[.12+i*.096,.57,-i*.09,.059],[.12+i*.12,.68+i*.069,-.034-i*.11,.002]],i?'#65a366':'#a1c96e');
    }
    plate(head,[[-.067,.220],[.066,.220],[.066,.166],[.119,.151],[.119,.062],[.067,.065],[.040,.112],[-.037,.113],[-.072,.052],[-.122,.055],[-.12,.15],[-.067,.165]],.248,.018,'#19372e');
  },
  rattle(head){
    oval(head,0,.29,-.06,.283,.276,.247,'#334b49');
    oval(head,0,.279,.057,.205,.196,.179,'#e0d5b9');
    oval(head,0,.091,.106,.132,.068,.100,'#ab9a80');
    for(const s of sides){
      oval(head,s*.090,.261,.202,.078,.066,.037,'#403f40',{rz:s*.17});
      oval(head,s*.09,.263,.237,.022,.029,.008,'#83d6ca',glow);
      mirrored(head,s,[[.014,.455,.136,.043],[.154,.456,.13,.066],[.219,.342,.114,.057],[.224,.17,.09,.047],[.194,.032,.080,.012]],'#506f5d');
      for(let i=0;i<3;i++)oval(head,s*(.019+i*.034),.128,.210-i*.003,.018,.034,.021,'#eedec2');
    }
    plate(head,[[-.024,.203],[.024,.203],[.047,.146],[-.046,.146]],.225,.008,'#52493f');
  },
  ironclad(head){
    head.box(.518,.44,.50,0,.285,0,'#a69e86');
    for(const s of sides){
      head.box(.22,.13,.107,s*.137,.296,.224,'#584d42',{rz:s*.074});
      head.box(.124,.046,.043,s*.126,.302,.286,'#f17c48',{kind:'glow',glow:1.35});
      plate(head,[[s*.028,.39],[s*.221,.452],[s*.279,.392],[s*.239,.333],[s*.045,.324]],.254,.054,'#bcb69e',{tile:stone});
      oval(head,s*.189,.184,.192,.091,.089,.090,'#a39c87');
    }
    head.box(.113,.28,.157,0,.199,.262,'#bdae92',{rx:-.085});
    plate(head,[[-.186,.149],[.184,.151],[.171,.044],[.091,.019],[-.12,.023],[-.192,.061]],.178,.05,'#928c76');
    sweep(head,[[-.22,.50,-.05,.015],[-.17,.509,.072,.014],[-.15,.49,.208,.012],[-.12,.44,.268,.009],[-.161,.414,.287,.005]],'#52745b');
  },
  venomaw(head){
    oval(head,0,.308,-.043,.312,.31,.283,'#272337');
    oval(head,0,.147,.169,.249,.128,.183,'#491e36');
    for(const s of sides){
      mirrored(head,s,[[.022,.308,.236,.033],[.111,.373,.225,.076],[.202,.434,.167,.067],[.302,.492,.046,.015],[.316,.53,-.012,0]],'#efebe5');
      mirrored(head,s,[[.021,.23,.312,.033],[.151,.218,.309,.039],[.235,.256,.245,.030],[.277,.326,.175,.009]],'#241d31');
      mirrored(head,s,[[.012,.054,.290,.034],[.121,.070,.298,.041],[.203,.128,.256,.033],[.258,.245,.189,.009]],'#352639');
      for(let i=0;i<7;i++){
        const x=s*(.016+i*.033),edge=i/7,z=.337-.099*edge*edge;
        head.geo(new THREE.ConeGeometry(.016+.009*(i%3===0),.064+.037*(i%3===0),7),x,.212+.049*edge*edge,z,bone,{rx:Math.PI,rz:-s*edge*.25});
        head.geo(new THREE.ConeGeometry(.015,.048+.019*(i%3===0),7),x,.076+.069*edge*edge,z-.018,bone);
      }
    }
  },
  rivet(head){
    oval(head,0,.25,0,.217,.251,.197,'#d6a180');
    oval(head,0,.117,.044,.174,.136,.162,'#c79173');
    for(const s of sides){
      oval(head,s*.210,.245,0,.046,.059,.036,'#ca9275');
      oval(head,s*.096,.295,.175,.087,.045,.027,'#202634',metal);
      sweep(head,[[s*.041,.302,.196,.011],[s*.129,.319,.190,.009],[s*.187,.309,.157,.006]],'#858895',metal);
      mirrored(head,s,[[.011,.161,.213,.025],[.075,.145,.232,.032],[.159,.145,.211,.023],[.204,.185,.192,.016],[.222,.211,.165,0]],'#382832');
      for(let i=0;i<4;i++)mirrored(head,s,[[.021+i*.036,.46,.112,.060],[.048+i*.037,.53,.072,.061],[.096+i*.023,.54-i*.019,-.056,.050],[.122+i*.021,.458,-.174,.019]],i===2?'#50424a':'#302a33');
    }
    oval(head,0,.237,.177,.044,.064,.063,'#d8a180');
    head.box(.068,.012,.018,0,.302,.196,'#6f6974',metal);
  },
  brimshell(head){
    oval(head,0,.318,-.06,.438,.352,.36,'#446775');
    for(const s of sides){
      eye(head,s,.197,.362,.211,.107,.094,'#e7a04b',-.28);
      mirrored(head,s,[[.053,.427,.292,.039],[.209,.464,.245,.061],[.325,.484,.135,.027]],'#334d60');
      oval(head,s*.126,.209,.279,.193,.137,.181,'#d3bd90');
      oval(head,s*.126,.262,.43,.035,.020,.013,'#796756');
      head.geo(new THREE.ConeGeometry(.049,.126,10),s*.167,.104,.38,bone,{rx:Math.PI});
      mirrored(head,s,[[.301,.48,-.046,.121],[.434,.638,-.100,.101],[.558,.839,-.196,.069],[.578,1.021,-.264,.017],[.549,1.103,-.280,0]],bone,{tile:ivory});
    }
    oval(head,0,.085,.186,.238,.090,.17,'#a89176');
    crown(head,.337,.57,.22,.28,'#986735','#e6ae51');
  },
  nebulo(head){
    oval(head,0,.241,0,.258,.241,.222,'#947cca');
    for(const s of sides){
      eye(head,s,.093,.292,.179,.082,.085,'#62c5d5',.06);
      oval(head,s*.073,.172,.216,.101,.068,.102,'#dcceeb');
    }
    oval(head,0,.405,-.035,.303,.043,.263,'#363150');
    sweep(head,[[0,.417,-.021,.224],[-.012,.547,-.023,.183],[.045,.68,-.06,.137],[.112,.789,-.097,.086],[.189,.817,-.14,.040],[.218,.777,-.18,.002]],'#4b426b',{tile:cloth});
    ring(head,0,.476,-.025,.202,.019,brass,{rx:Math.PI/2,...metal});
    for(const [x,y,z,r] of [[-.069,.498,.15,.041],[.051,.584,.14,.036],[.091,.695,.045,.031]])badge(head,x,y,z,r,'#f5d879');
  }
};
function eye(head,s,x,y,z,w,h,iris,tilt,finish){
  oval(head,s*x,y,z,w,h,w*.35,'#f0e7d9',{...finish,rz:s*tilt});
  oval(head,s*x,y,z+w*.31,w*.49,h*.70,w*.13,iris,finish);
  oval(head,s*x,y,z+w*.415,w*.23,h*.47,w*.062,'#242535',finish);
  oval(head,s*x-w*.12,y+h*.25,z+w*.46,w*.115,h*.14,w*.043,'#fff8dd',finish);
}
function crown(head,r,y,height,d,shade,edge){
  const base=new THREE.CylinderGeometry(r,r*.94,height*.38,12);base.scale(1,1,d/r);
  head.geo(base,0,y,0,shade,metal);
  for(let i=0;i<7;i++){
    const a=i/7*Math.PI*2,x=Math.sin(a)*r*.88,z=Math.cos(a)*d*.88;
    head.geo(new THREE.ConeGeometry(r*.25,height*(i%2?.65:1),4),x,y+height*.35,z,edge,{ry:a,...metal});
  }
  ring(head,0,y-height*.12,0,r*.93,.022,edge,{rx:Math.PI/2,...metal});
}
function replaceSignatureHead(head,id){
  const sculpt=nativeHeads[id];if(!sculpt)return;
  for(const batch of [head.m,head.k,head.g]){for(const g of batch)g.dispose();batch.length=0;}
  sculpt(head);
}

const designs = {
  blockjack({head,torso,weapon,armL,armR}, attach) {
    for(const s of sides) {
      oval(head,s*.126,.221,.259,.069,.044,.024,'#ffedcf');
      oval(head,s*.112,.22,.279,.031,.034,.008,'#434276');
      mirrored(head,s,[[.047,.271,.268,.014],[.122,.286,.266,.024],[.208,.283,.253,.009]],'#523323');
      oval(head,s*.16,.121,.255,.082,.043,.016,'#b87951');
    }
    for(const arm of [armL,armR]) oval(arm,-.03,-.56,.115,.075,.069,.074,'#77503b');
    oval(head,0,.50,-.014,.29,.17,.275,'#eeb336',{tile:enamel});
    ring(head,0,.525,.349,.089,.023,'#aa7337',metal);
    oval(head,0,.525,.355,.072,.072,.034,'#fff2b0',glow);
    // Tuck the scarf round the neck and leave the center of the jacket and
    // the working hand visible. The tool head is forged around the handle.
    ring(torso,0,.674,.005,.186,.057,'#bd5239',{rx:Math.PI/2,tile:64});
    sweep(torso,[[-.18,.67,.083,.048],[-.10,.62,.15,.050],[.055,.60,.177,.043],[.17,.65,.095,.040]],'#bc5034',{tile:64});
    sweep(torso,[[-.18,.69,.08,.041],[-.13,.55,.177,.043],[.065,.29,.192,.042],[.19,.079,.143,.041]],'#765135',{tile:66});
    torso.box(.093,.047,.026,.047,.316,.230,'#d8ac59',{rz:.61,...metal});
    oval(torso,0,.37,-.197,.195,.224,.094,'#725039',{tile:66});
    for(const arr of [weapon.m,weapon.k,weapon.g]){
      for(const g of arr)g.dispose();arr.length=0;
    }
    sweep(weapon,[[0,0,-.19,.044],[0,-.004,.03,.057],[0,-.015,.28,.042],[0,.002,.71,.047],[0,0,.81,.048]],'#78513a',{tile:66});
    for(let i=0;i<3;i++)ring(weapon,0,0,-.095+i*.070,.051,.009,'#d2a25d',metal);
    oval(weapon,0,0,.748,.072,.10,.091,'#4b7478',metal);
    for(const side of sides){
      sweep(weapon,[[0,side*.035,.768,.089],[0,side*.19,.796,.076],[0,side*.37,.759,.058],[0,side*.52,.609,.027],[0,side*.57,.51,.002]],'#73d0c5',{...metal,tile:65});
      sweep(weapon,[[.055,side*.045,.801,.014],[.049,side*.21,.817,.013],[.033,side*.36,.766,.008],[.015,side*.51,.615,.003]],'#c8fcdf',metal);
    }
  },
  bristle({head,armL,torso,legL,legR}) {
    oval(head,0,.156,.312,.176,.116,.102,'#edb2a2');
    for(const s of sides) oval(head,s*.068,.168,.405,.033,.039,.015,'#854d4a');
    for(const leg of [legL,legR]) {
      plate(leg,[[-.13,-.50],[.13,-.50],[.117,-.69],[0,-.75],[-.12,-.69]],.146,.04,brass,metal);
      oval(leg,0,-.724,.048,.16,.082,.19,'#745245');
    }
    for(const s of sides) mirrored(head,s,[[.18,.09,.28,.071],[.25,.07,.36,.061],[.29,.16,.40,.037],[.27,.25,.40,0]],bone,{tile:ivory});
    for(let i=0;i<4;i++) sweep(head,[[0,.55,.16-i*.10,.085],[0,.68,.12-i*.10,.073],[0,.78-i*.03,-.03-i*.10,.012]],i%2?'#b54443':'#873042');
    for(const s of sides)drape(torso,s,.14,.30,.36,.20,'#662f37','#d49a53');
    shoulder(armL,.245,.155,.216,'#b48441',metal);
    for(let i=0;i<3;i++) plate(armL,[[-.16,.065-i*.083],[.17,.10-i*.083],[.19,-.015-i*.083],[.03,-.13-i*.083],[-.16,-.08-i*.083]],.146,.054,i%2?'#e6b260':'#76503c');
    sweep(torso,[[-.25,.80,.16,.061],[-.012,.53,.20,.068],[.23,.22,.17,.064]],'#613143',{tile:leather});
  },
  voidwalker({head,torso,weapon}) {
    for(const side of sides){
      oval(torso,side*.207,.736,-.030,.188,.111,.166,'#4a3659',{tile:79,rz:-side*.24});
      for(let i=0;i<2;i++){
        mirrored(torso,side,[[.33,.74-i*.054,-.080,.028],[.245,.77-i*.061,.110,.027],
          [.15,.70-i*.055,.159,.023],[.067,.59-i*.044,.163,.012]],i?'#684e7f':'#b18bc4',{tile:79});
      }
    }
    oval(head,0,.28,-.055,.284,.276,.25,'#332549');
    for(const s of sides) {
      mirrored(head,s,[[.008,.455,.23,.087],[.19,.40,.24,.079],[.253,.22,.22,.055],[.24,-.09,.18,.010]],'#50365f');
      plate(torso,[[s*.28,.83],[s*.38,.67],[s*.26,.18],[s*.32,-.54],[s*.10,-.22],[s*.045,.53]],.064,.078,'#39294e');
      mirrored(torso,s,[[.28,.78,.18,.042],[.16,.57,.18,.031],[.088,.36,.19,.018]],'#a581c3');
    }
    for(const s of sides)drape(torso,s,.40,.37,.95,.134,'#382244','#9b6cb1');
    ring(weapon,0,-.05,.12,.237,.016,'#b98ccc',{ry:.46,...metal});
    badge(torso,0,.52,.169,.091,'#c67aff',glow);
  },
  gogo({head,torso,armL}) {
    for(const s of sides) {
      torso.geo(new THREE.CapsuleGeometry(.109,.38,4,10),s*.27,.58,-.34,'#c98343',{tile:gold});
      ring(torso,s*.27,.79,-.34,.098,.026,'#68584b',{rx:Math.PI/2,...metal});
      mirrored(torso,s,[[.28,.81,-.34,.034],[.43,.90,-.15,.034],[.41,.72,.105,.026]],'#243846');
    }
    for(let i=0;i<8;i++){const a=i*Math.PI/4;head.box(.05,.064,.051,Math.sin(a)*.22,.1+Math.cos(a)*.22,.398,brass,{rz:-a,...metal});}
    shoulder(armL,.145,.107,.14,'#a76231',metal);
    plate(torso,[[-.15,.57],[.15,.57],[.13,.42],[0,.37],[-.13,.42]],.38,.047,'#315681');
    ring(torso,0,.49,.433,.052,.012,'#d8a65f',metal);
  },
  malgore({head,torso,cape}) {
    oval(head,0,.19,.44,.239,.152,.104,'#ac776e');
    for(const side of sides) oval(head,side*.096,.217,.531,.045,.044,.024,'#623f3e');
    for(let i=-1;i<=1;i++) badge(head,i*.25,.865,.372-Math.abs(i)*.046,.125-Math.abs(i)*.025,'#e9be66',metal);
    for(const s of sides) {
      mirrored(head,s,[[.26,.13,.38,.099],[.34,.19,.47,.088],[.38,.34,.49,.044],[.35,.43,.47,0]],bone,{tile:ivory});
      for(let i=0;i<4;i++) mirrored(torso,s,[[.14+i*.13,.99,.22,.12],[.22+i*.14,.86,.35,.11],[.30+i*.16,.65+i*.035,.35,.008]],i%2?'#784637':'#573445');
      plate(cape,[[s*.44,-.18],[s*.50,-1.45],[s*.29,-1.66],[s*.18,-.32]],-.075,.047,'#a43a43',{tile:silk});
    }
    for(const s of sides)drape(torso,s,.20,.49,.52,.32,'#77313c','#d9a755');
    badge(head,0,.81,.411,.15,brass,metal);badge(head,0,.82,.445,.082,'#ff8538',glow);
    plate(torso,[[-.29,.48],[0,.27],[.29,.48],[.27,.32],[0,.14],[-.27,.32]],.318,.04,brass,metal);
  },
  bolt({head,legL,legR,armL,armR}) {
    for(const x of [-.07,.11]) {
      oval(head,x,.359,.401,.026,.043,.010,'#193339');
      oval(head,x-.01,.374,.410,.010,.013,.006,'#ffffff');
    }
    for(const arm of [armL,armR]) oval(arm,-.068,-.399,.058,.059,.066,.059,'#f5f2e7');
    for(const s of sides) {
      for(let i=0;i<2;i++) mirrored(head,s,[[.16,.48-i*.20,-.075,.145],[.30,.46-i*.17,-.31,.125],[.34,.36-i*.18,-.50,.083],[.30,.22-i*.18,-.63+i*.09,0]],i?'#2352b7':'#296ad9');
      mirrored(head,s,[[.032,.41,.33,.035],[.11,.49,.30,.047],[.22,.48,.22,.043]],'#2155b5');
    }
    for(const leg of [legL,legR]){
      oval(leg,0,-.417,.145,.115,.085,.199,'#cf3836');
      leg.box(.235,.075,.14,0,-.371,.12,'#fff3df',{rx:-.1});
      leg.box(.063,.058,.06,.109,-.364,.12,brass,metal);
    }
    for(const arm of [armL,armR]) oval(arm,0,-.325,0,.11,.061,.11,'#d4e0ed');
  },
  pipper({head,torso,legL,legR,armL,armR}) {
    for(const arm of [armL,armR]) {oval(arm,-.062,-.38,.069,.061,.063,.056,'#fff6e5');oval(arm,0,-.305,0,.105,.052,.102,'#e4dccc');}
    for(const s of sides){
      oval(head,s*.086,.364,.285,.048,.067,.018,'#fff7e8');
      oval(head,s*.081,.358,.302,.024,.044,.010,'#3d6494');
      mirrored(head,s,[[.035,.418,.274,.015],[.092,.435,.27,.024],[.143,.43,.246,.007]],'#583c33');
    }
    for(const s of sides){
      mirrored(head,s,[[.013,.162,.32,.037],[.085,.14,.329,.055],[.148,.14,.32,.045],[.213,.192,.27,.010]],'#35212a',{tile:hair});
      oval(head,s*.278,.24,-.006,.063,.092,.072,'#edb183');
    }
    badge(head,0,.620,.274,.059,'#d33232');
    plate(torso,[[-.13,.35],[.13,.35],[.12,.19],[0,.145],[-.12,.19]],.294,.04,'#4766be');
    for(const leg of [legL,legR]) oval(leg,0,-.471,.097,.14,.105,.176,'#774530',{tile:leather});
  },
  webline({head,torso,armL,armR}) {
    for(const s of sides) {
      const lens = [[.012,.31],[.10,.355],[.209,.435],[.20,.32],[.15,.234],[.08,.23],[.045,.252]];
      plate(head,lens.map(([x,y])=>[s*x,y]),.002,.015,'#182138',{mask:true});
      plate(head,lens.map(([x,y])=>[s*(.112+(x-.112)*.74),.319+(y-.319)*.72]),.021,.008,'#f6fcff',{mask:true});
      for(let i=0;i<3;i++) mirrored(torso,s,[[.021,.52-i*.039,.169,.014],[.095,.59-i*.057,.169,.015],[.181,.60-i*.075,.15,.009],[.218,.64-i*.097,.137,.003]],ink);
    }
    oval(torso,0,.495,.163,.036,.073,.026,ink);
    for(const arm of [armL,armR]) {arm.box(.175,.082,.172,0,-.49,0,'#203149');oval(arm,0,-.49,.089,.047,.031,.028,'#a6d7de',metal);}
  },
  fizz({head,torso,legL,legR,rearFeet}) {
    for (const [i, foot] of [legR, legL, ...rearFeet].entries()) {
      for (const batch of [foot.m, foot.k, foot.g]) {
        for (const old of batch) old.dispose();
        batch.length = 0;
      }
      const lean = i % 2 ? .17 : -.17;
      sweep(foot, [[0,-.025,0,.060],[0,-.13,0,.104],[0,-.24,.025,.11],[0,-.315,.058,.088]],
        '#427649',{tile:scales,rz:lean});
      oval(foot,0,-.328,.060,.123,.091,.134,'#547f49',{tile:stone});
      for (const toe of [-1,1]) {
        oval(foot,toe*.064,-.367,.140,.049,.050,.079,'#789749',{rz:toe*.18,tile:stone});
        sweep(foot,[[toe*.077,-.13,-.051,.017],[toe*.09,-.21,.038,.023],[toe*.063,-.26,.14,.004]],
          '#95b454',{tile:scales});
      }
    }
    for(let i=0;i<6;i++) {
      const a=i*2.4,x=Math.cos(a)*.185,z=Math.sin(a)*.17;
      sweep(head,[[x*.65,.51,z*.65,.075],[x,.61,z,.081],[x*1.51,.71+(i%3)*.055,z*1.4,.045],[x*1.8,.70+(i%3)*.09,z*1.7,.001]],['#468d4c','#b8da62','#45957c'][i%3],{tile:scales});
    }
    sweep(torso,[[-.23,.68,.12,.03],[-.14,.55,.18,.031],[.08,.42,.18,.024],[.16,.13,.17,.012]],'#366a4d');
    for(const [x,y] of [[-.19,.57],[-.08,.49],[.09,.39],[.17,.28]]) oval(torso,x,y,.188,.077,.039,.029,'#a1c446',{rz:x>0?.7:-.7});
    ring(head,.20,.47,.29,.032,.01,'#ccdc81');
  },
  rattle({head,torso,armL,weapon}) {
    for(const part of [torso,weapon])for(const batch of [part.m,part.k,part.g]){
      for(const g of batch)g.dispose();batch.length=0;
    }
    const ivory='#dacfb5',shade='#b6a792';
    for(let i=0;i<8;i++)oval(torso,0,.13+i*.084,-.064,.057,.051,.063,i%2?ivory:shade,{tile:69});
    for(const side of sides){
      oval(torso,side*.099,.045,-.014,.120,.104,.086,ivory,{rz:-side*.41,tile:69});
      mirrored(torso,side,[[.025,.70,-.040,.039],[.123,.741,.042,.036],[.251,.716,.022,.047]],ivory,{tile:69});
      for(let i=0;i<5;i++){
        const w=.17+.041*Math.sin((i+1)/6*Math.PI),y=.32+i*.078;
        mirrored(torso,side,[[.015,y+.037,-.095,.027],[w*.71,y+.060,-.110,.032],
          [w,y+.019,-.008,.038],[w*.83,y-.041,.082,.027],[.038,y-.052,.116,.014]],ivory,{tile:69});
      }
      sweep(weapon,[[0,side*.025,.01,.043],[0,side*.23,.113,.037],[0,side*.405,.057,.028],[0,side*.49,-.091,.014],[0,side*.56,-.071,.008]],'#7a5138',{tile:66});
    }
    sweep(weapon,[[0,-.55,-.073,.006],[0,0,-.105,.005],[0,.55,-.073,.006]],'#ded1b6');
    sweep(torso,[[0,.32,.110,.025],[0,.49,.140,.037],[0,.65,.116,.043]],ivory,{tile:69});

    oval(head,0,.437,-.043,.269,.143,.251,'#415e57',{tile:cloth});
    for(const side of sides) {
      oval(head,side*.11,.258,.234,.075,.068,.018,'#494742');
      oval(head,side*.11,.255,.255,.023,.028,.013,'#94d7da',glow);
    }
    oval(head,0,.33,-.075,.268,.225,.24,'#395753');
    for(const s of sides) mirrored(head,s,[[.015,.46,.22,.066],[.19,.43,.236,.067],[.25,.30,.196,.04],[.23,.14,.14,.014]],'#547266');
    sweep(torso,[[-.23,.73,-.028,.044],[-.17,.67,.094,.041],[.011,.49,.155,.040],[.19,.26,.111,.037]],'#527764',{tile:66});
    ring(torso,.015,.486,.176,.042,.012,'#b6aa7b',metal);
    oval(armL,0,-.52,.008,.081,.135,.08,'#80553c',{tile:66});
  },
  ironclad({torso,armL,armR,head}) {
    for(const side of sides) {
      plate(head,[[side*.015,.40],[side*.23,.445],[side*.26,.386],[side*.20,.349],[side*.04,.343]],.303,.038,'#939283',{tile:stone});
      const hand=side<0 ? armR : armL;
      for(let i=0;i<3;i++) oval(hand,(i-1)*.128,-1.42,.155,.074,.113,.074,'#b8b7a8',{tile:stone});
    }
    shoulder(armL,.268,.221,.272,'#918e7c',{tile:stone});
    shoulder(armR,.254,.194,.252,'#bcbba6',{tile:stone});
    sweep(torso,[[-.57,.94,.18,.052],[-.38,.80,.34,.044],[-.39,.60,.34,.04],[-.20,.48,.346,.034],[-.12,.32,.32,.012]],'#39704d');
    for(let i=0;i<5;i++){
      const x=-.50+i*.075,y=.88-i*.107;
      oval(torso,x+(i%2?.072:-.06),y,.35,.111,.046,.034,i%2?'#738f4c':'#47794d',{rz:i%2?.58:-.62});
    }
    flower(torso,-.38,.72,.389,.083,'#d75c4e','#f4d17b');
    for(const a of [armL,armR]) a.box(.435,.196,.43,0,-1.04,0,'#959989',{tile:stone});
  },
  venomaw({torso,head,armL,armR}, attach) {
    for(const s of sides){
      mirrored(torso,s,[[.32,.77,-.15,.096],[.55,.94,-.26,.070],[.71,1.08,-.24,.046],[.77,1.18,-.12,0]],'#37344e',{tile:rubber});
      mirrored(torso,s,[[.30,.74,-.19,.074],[.55,.72,-.36,.058],[.72,.62,-.43,.034],[.82,.70,-.42,0]],'#292940');
      mirrored(head,s,[[.08,.43,.266,.055],[.17,.50,.22,.056],[.24,.57,.15,.029],[.28,.61,.09,0]],'#dedfe7');
    }
    sweep(attach('head',[.01,.118,.31],'tongue'),[[.01,.118,.31,.061],[.09,.065,.44,.054],[.24,.075,.51,.037],[.32,.16,.47,.006]],'#d25072');
    for(const a of [armL,armR]) sweep(a,[[0,-.18,.14,.031],[.12,-.39,.11,.025],[.13,-.56,.06,.015]],'#777394');
  },
  gammoth({torso,armL,armR,head}) {
    for(const s of sides){
      mirrored(head,s,[[.008,.337,.334,.045],[.13,.383,.331,.052],[.268,.422,.266,.013]],'#44763f');
      oval(torso,s*.15,.53,.382,.162,.122,.083,'#72ae52',{rz:s*.31});
      plate(torso,[[s*.02,.17],[s*.49,.21],[s*.46,-.08],[s*.36,-.25],[s*.27,-.12],[s*.16,-.31]],.39,.068,s<0?'#643e70':'#815180');
    }
    for(const arm of [armL,armR]) for(let i=0;i<3;i++) oval(arm,0,-.84-i*.077,.034,.283,.087,.282,i===1?'#a39479':'#d0bea0',{rz:(i-1)*.09});
  },
  'gwi-ma'({head,torso,armL,armR}) {
    for(const s of sides){
      mirrored(head,s,[[.42,.42,-.06,.224],[.66,.68,-.10,.168],[.70,.94,-.16,.117],[.58,1.13,-.18,.055],[.62,1.28,-.15,.003]],'#94284e',{tile:lava});
      mirrored(head,s,[[.54,.44,.12,.106],[.73,.74,.03,.091],[.72,.95,-.03,.046],[.67,1.06,-.10,0]],'#ff725e',glow);
      for(let i=0;i<2;i++) mirrored(torso,s,[[.23+i*.16,.69,.29,.058],[.31+i*.15,.82,.32,.038],[.41+i*.14,.88,.29,.006]],'#e0706b');
    }
    for(const s of sides)drape(torso,s,.38,.58,.78,.29,'#6b2248','#ec7768');
    for(const a of [armL,armR]) shoulder(a,.29,.22,.255,'#632343',{tile:lava});
  },
  cinderback({head,torso,weapon,armL,armR}, attach) {
    reptileFace(head,1,false);
    plate(head,[[-.42,.48],[-.45,.72],[-.22,.64],[0,.86],[.20,.65],[.46,.73],[.42,.48]],.18,.09,'#423f70');
    sweep(head,[[-.41,.71,.27,.024],[-.23,.65,.30,.021],[0,.846,.29,.026],[.22,.65,.30,.022],[.44,.72,.27,.018]],brass,metal);
    sweep(attach('head',[-.30,.64,-.03],'plume'),[[-.30,.64,-.03,.067],[-.44,.80,-.09,.104],[-.56,.91,-.18,.065],[-.64,.94,-.25,0]],'#bc4b53');
    for(let i=0;i<2;i++) sweep(torso,[[.16,.79-i*.07,.357,.017],[.31,.60-i*.06,.39,.022],[.49,.76-i*.04,.30,.021]],brass);
    for(const arm of [armL,armR]) shoulder(arm,.217,.106,.228,'#d4a24f',metal);
    for(const s of sides)drape(torso,s,.23,.45,.42,.29,'#46395f','#caa85f');
    ring(weapon,0,0,.12,.152,.024,brass,{ry:Math.PI/2,...metal});
  },
  skiff({head,torso}) {
    reptileFace(head,.79,true);
    for(const side of sides){
      oval(torso,side*.22,.12,-.19,.18,.095,.30,'#62423b',{tile:leather});
      sweep(torso,[[side*.29,.44,.19,.018],[side*.27,.35,.34,.021],
        [side*.18,.38,.55,.023],[side*.16,.48,.62,.014]],'#613c38',{tile:leather});
    }
    oval(head,0,.474,-.13,.274,.209,.228,'#c6b9d4');
    for(let i=0;i<9;i++){const a=(i-4)*.35;oval(head,Math.sin(a)*.271,.405+Math.cos(a)*.178,.125,.065,.065,.041,i%2?'#f2b4c9':'#ffe2df');}
    for(const s of sides) {
      oval(head,s*.104,.529,.205,.116,.064,.044,'#e289aa',{rz:s*.46});
      mirrored(torso,s,[[.305,-.28,-.62,.054],[.305,-.39,0,.059],[.305,-.29,.60,.057],[.305,-.18,.74,.025]],'#db9a5d');
      mirrored(torso,s,[[.164,.58,.65,.021],[.185,.49,.69,.02],[.18,.421,.57,.017]],'#925455');
    }
    for(let i=0;i<3;i++) sweep(torso,[[0,.61-i*.093,.46-i*.019,.065],[0,.66-i*.10,.34-i*.021,.057],[0,.61-i*.10,.266-i*.03,0]],'#825038');
    for(const s of sides) oval(torso,s*.154,.555,.609,.033,.039,.028,'#372e3a');
  },
  'hip-hop'({torso,head}, attach) {
    for(const side of sides){
      oval(torso,side*.42,.10,.04,.15,.11,.36,'#c33e50',{tile:enamel});
      for(let i=0;i<3;i++)torso.box(.032,.078,.094,side*.546,.13,-.06-i*.10,'#3d394d',{rx:-.34});
      sweep(torso,[[side*.34,-.09,.40,.035],[side*.42,-.13,.43,.039],
        [side*.49,-.17,.46,.024]],'#9da8ad',metal);
    }
    for(const side of sides){
      oval(torso,side*.237,.383+side*.042,-side*.086,.141,.157,.134,side<0?'#a94839':'#3d5292');
      ring(torso,side*.237,.466+side*.042,-side*.086,.108,.017,'#d3a067',{rx:Math.PI/2});
    }
    for(const s of sides) {
      for(const z of [-.468,.458]){
        const x=s*.487;
        const wheel=attach('torso',[x,-.204,z],'wheel');
        wheel.geo(new THREE.CylinderGeometry(.207,.207,.191,16),x,-.204,z,'#333449',{rz:Math.PI/2,tile:rubber});
        ring(wheel,s*.585,-.204,z,.136,.028,'#c3b4a1',{ry:Math.PI/2,...metal});
        wheel.geo(new THREE.CylinderGeometry(.111,.111,.036,12),s*.595,-.204,z,'#b57a46',{rz:Math.PI/2,...metal});
        for(let i=0;i<3;i++) wheel.box(.027,.188,.025,s*.617,-.204,z,brass,{rx:i*Math.PI/3,...metal});
        oval(torso,x,.028,z,.123,.076,.255,'#e76870',{tile:enamel});
      }
      sweep(torso,[[s*.43,.12,-.42,.045],[s*.47,.20,-.62,.049],[s*.47,.33,-.71,.048]],'#a8bec6',metal);
    }
    for(const [x,y,z] of [[-.24,-.068,.073],[.24,.021,-.113]]) {
      for(const s of sides) ring(head,x+s*.075,y+.21,z+.157,.059,.012,'#ab7046',metal);
      oval(head,x,y+.31,z-.035,.17,.083,.14,'#eeaf57',{tile:enamel});
    }
    plate(torso,[[-.13,.09],[0,.15],[.13,.09],[0,.035]],.775,.018,'#fff1af');
  },
  rivet({head,torso,armL,weapon}) {
    for(const s of sides) {
      mirrored(head,s,[[.018,.166,.253,.022],[.099,.158,.255,.031],[.163,.172,.239,.022],[.214,.217,.216,.004]],'#392632',{tile:hair});
      oval(head,s*.112,.304,.248,.089,.047,.019,'#444a5a',metal);
      head.box(.063,.011,.014,s*.117,.319,.269,'#a1c5d1',{rz:s*.18});
      plate(torso,[[s*.26,.80],[s*.30,.67],[s*.18,.45],[s*.05,.31],[s*.11,.59]],.154,.051,'#515062');
      mirrored(torso,s,[[.26,.72,.205,.013],[.19,.55,.22,.014],[.10,.40,.215,.009]],'#d85053');
    }
    armL.box(.212,.15,.23,0,-.427,.01,'#53536a',metal);
    oval(armL,0,-.418,.128,.068,.044,.026,'#ea665f',glow);
    oval(weapon,0,.10,.15,.067,.039,.073,'#9aa8bd',metal);
  },
  brimshell({torso,head,armL,armR}) {
    oval(torso,0,.61,-.66,.762,.66,.358,'#553b42',{tile:shell});
    for(const s of sides) {
      mirrored(head,s,[[.33,.51,-.04,.134],[.49,.66,-.08,.113],[.59,.86,-.16,.076],[.64,1.045,-.27,.031],[.60,1.13,-.35,0]],'#ead5a9',{tile:ivory});
      mirrored(head,s,[[.08,.43,.35,.047],[.22,.50,.36,.066],[.38,.57,.28,.031]],'#476273');
      for(let i=0;i<3;i++) oval(torso,s*.47,.25+i*.345,-.771,.258,.207,.177,'#493c4b',{tile:shell});
    }
    for(const arm of [armL,armR]){shoulder(arm,.30,.172,.304,'#51404a',{tile:shell});ring(arm,0,.06,0,.251,.022,'#b67a58',{rx:Math.PI/2,...metal});}
  },
  nebulo({head,torso,weapon}) {
    for(const s of sides) {
      plate(torso,[[s*.10,.58],[s*.32,.51],[s*.33,.27],[s*.25,.18],[s*.14,.34]],.181,.077,'#8460a2',{tile:silk});
      mirrored(head,s,[[.14,.56,-.05,.061],[.23,.70,-.09,.065],[.30,.82,-.15,.030],[.27,.90,-.21,0]],'#bda3f0');
    }
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;
      sweep(weapon,[[0,0,.72,.048],[Math.sin(a)*.063,Math.cos(a)*.063,.84,.046],[Math.sin(a)*.078,Math.cos(a)*.073,.99,.031],[Math.sin(a)*.04,.046,1.18,0]],['#ac78d9','#76d6dc','#ff91cd','#efbb72','#9482e9'][i]);
    }
    badge(torso,0,.42,.286,.058,'#ffe493',glow);
  },
};

// A curved chin, cheek plane and upper eyelid keep a face readable at roster
// icon scale. The hair part, ear jewelry and costume silhouette are per singer.
function idolFace({head}, c) {
  const l=c.look, h=c.h*.208, w=(l.frame*.72+.1)*.5;
  paintedFace(head,c);
  oval(head,0,h*.79,-.045,w*1.055,h*.35,.205,l.hair,{tile:hair});
  oval(head,0,h*.57,-.105,w*.98,h*.43,.153,l.shade,{tile:hair});
  for(const s of sides) {
    mirrored(head,s,[[w*.58,h*.93,-.05,.082],[w*.87,h*.74,-.064,.067],[w*.94,h*.52,-.068,.047],[w*.89,h*.40,-.045,.008]],l.shade,{tile:hair});
    if(c.id==='rumi'||!l.hunter) {
      mirrored(head,s,[[w*.68,h*.44,.139,.008],[w*.76,h*.39,.136,.007],[w*.73,h*.35,.138,.003]],c.fx[1],glow);
    }
    oval(head,s*w*.966,h*.43,-.007,.046,.061,.037,l.skin);
    ring(head,s*w,h*.308,.012,.033,.010,l.trim,{ry:.23*s,...metal});
  }
}
function fringe(head,c,direction=1,low=.70) {
  const l=c.look,h=c.h*.208;
  for(let i=0;i<4;i++) {
    const offset=i*.053;
    mirrored(head,direction,[[.115-offset*.40,h+.012,-.022,.066],[.12-offset,h*.97,.115,.073],
      [.068-offset,h*.875,.191,.066],[-.045-offset,h*(low+.035*i),.187-i*.011,.022],
      [-.08-offset,h*(low-.055+.043*i),.145-i*.021,.003]],i===2?l.highlight:l.hair,{tile:hair});
  }
}
function lapels(torso,l,top,z,color=l.jacket) {
  for(const s of sides) plate(torso,[[s*.13,top],[s*l.frame*.49,top-.05],[s*.17,top-.19],
    [s*.205,top-.20],[s*.045,top-.38],[s*.087,top-.15]],z,.032,color,{tile:silk});
}
function idolCostume(def,c,attach) {
  const {head,torso,armL,armR,legL,legR}=def, l=c.look;
  const h=c.h*.208, top=def.neckY-def.hipY, z=l.frame*.275+.014;
  if(!hasHeadArt(c.id))idolFace(def,c);
  switch(c.id){
    case 'rumi': {
      const braid=attach('head',[.15,h,-.17],'hair');
      fringe(head,c,1,.74);
      for(let i=0;i<8;i++){
        const x=.155+i*.033,y=h-.008-i*.085,z=-.17+.029*i;
        oval(braid,x,y,z,.093-i*.0055,.096-i*.003,.085-i*.004,i%2?l.hair:l.highlight,{rz:i%2?-.58:.58,tile:hair});
      }
      sweep(braid,[[.38,h-.63,.035,.047],[.41,h-.73,.048,.037],[.45,h-.81,.01,0]],l.hair);
      lapels(torso,l,top,z,'#f4bd52');
      for(const a of [armL,armR]){shoulder(a,.131,.095,.128,'#f3b851');a.box(.207,.044,.192,0,-.12,0,'#fff1c9');}
      plate(torso,[[-.22,.12],[-.05,.16],[.21,.10],[.18,.054],[-.22,.06]],z,.031,ink);
      break;
    }
    case 'mira':
      fringe(head,c,-1,.74);
      for(const s of sides) {
        const tail=attach('head',[s*.14,h-.01,-.06],'hair');
        mirrored(tail,s,[[.14,h-.01,-.06,.099],[.26,h+.05,-.13,.094],[.32,h-.14,-.19,.081],[.31,h-.40,-.24,.058],[.37,h-.65,-.20,.039],[.40,h-.78,-.16,.003]],l.hair,{tile:hair});
        mirrored(tail,s,[[.22,h+.063,-.107,.033],[.28,h-.01,-.108,.042],[.32,h-.20,-.129,.020],[.32,h-.30,-.17,0]],l.highlight);
      }
      for(let i=-2;i<=2;i++){
        const x=i*.09;
        plate(torso,[[x-.047,.15],[x+.047,.15],[x*1.38+.064,-.12-i*.027],[x*1.38-.059,-.16-i*.027]],z-.01,.036,i%2?'#da942c':'#efba50');
      }
      shoulder(armL,.131,.13,.13,l.jacket);badge(torso,-.145,top*.71,z+.04,.065,l.trim);
      break;
    case 'zoey':
      fringe(head,c,1,.72);
      for(const s of sides) {
        oval(head,s*.175,h+.018,-.086,.123,.124,.116,l.hair,{tile:hair});
        ring(head,s*.18,h+.018,-.08,.105,.012,l.trim,{rx:1.21});
        mirrored(head,s,[[.16,h*.79,.104,.045],[.21,h*.62,.117,.032],[.21,h*.46,.093,.008]],l.highlight);
      }
      for(const a of [armL,armR]) shoulder(a,.134,.134,.123,'#208ca1');
      torso.box(l.frame*.93,.068,l.frame*.61,0,top*.39,0,'#125a70');
      for(const leg of [legL,legR]){leg.box(.11,.21,.061,.034,-.25,.113,'#354057',{rz:-.20});badge(leg,.035,-.23,.15,.039,'#f5cc71');}
      break;
    case 'jinu':
      fringe(head,c,-1,.54);
      lapels(torso,l,top,z,'#f5eaed');
      for(const s of sides) plate(attach('torso',[s*.18,.28,.05],'cloth'),[[s*.13,.30],[s*.28,.29],[s*.33,-.32],[s*.21,-.48],[s*.12,-.28]],z-.073,.059,'#dee0ed');
      sweep(torso,[[-.23,.22,z,.024],[.02,.17,z+.031,.035],[.235,.20,z,.028]],'#77749b');
      break;
    case 'abby':
      fringe(head,c,1,.65);
      lapels(torso,l,top,z,'#df8273');
      for(const arm of [armL,armR]) {
        shoulder(arm,.159,.141,.157,l.jacket);
        for(let i=0;i<3;i++) arm.box(.242,.059,.242,0,def.handY+.10+i*.043,0,i%2?'#c78068':'#ffdab0',{rz:(i-1)*.06});
      }
      badge(torso,-.185,top*.69,z+.045,.081,'#ffe1a9');
      break;
    case 'mystery':
      for(let i=-2;i<=2;i++) {
        const x=i*.086;
        sweep(head,[[x*.52,h,-.055,.081],[x*.77+.033,h*.94,.10,.084],[x+.025,h*.76,.198,.071],[x-.005,h*.56,.212,.054],[x-.064,h*(.395+.043*Math.abs(i)),.171,.003]],i%2?l.hair:l.highlight,{tile:hair});
      }
      plate(torso,[[-.30,top-.02],[.25,top-.05],[.23,top-.17],[-.06,top-.28],[-.29,top-.49],[-.33,top-.25]],z,.054,'#a69cbd',{tile:silk});
      sweep(torso,[[.23,top-.14,z+.06,.017],[.09,top-.26,z+.073,.016],[-.12,top-.31,z+.07,.016],[-.26,top-.43,z+.06,.014]],'#e8dafa');
      break;
    case 'romance':
      fringe(head,c,-1,.68);
      for(const s of sides) mirrored(head,s,[[.12,h*.94,-.03,.077],[.19,h*.83,.131,.073],[.233,h*.64,.09,.056],[.194,h*.51,.085,.021]],l.hair);
      lapels(torso,l,top,z,'#f4c8ce');
      flower(torso,-.152,top*.72,z+.067,.079,'#c95077','#ffddb0');
      plate(torso,[[.10,.17],[.25,.16],[.31,-.24],[.24,-.18],[.19,-.39]],z-.027,.048,'#d481a1');
      break;
    case 'baby-saja':
      fringe(head,c,1,.69);
      oval(head,0,h*.96,-.024,.248,.151,.214,'#edb95a',{tile:cloth});
      head.geo(new THREE.CylinderGeometry(.236,.245,.071,16).scale(1,1,.89),0,h*.87,-.023,'#dfa251');
      plate(head,[[-.064,h*.88],[.035,h*.88],[.035,h*1.025],[-.064,h*1.025]],.19,.018,'#fff1b4');
      oval(torso,0,top*.86,-.083,.27,.142,.144,'#6fbcaa');
      plate(torso,[[-.12,.28],[.12,.28],[.18,.18],[.15,.12],[-.15,.12],[-.18,.18]],z,.044,'#82c6ad');
      for(const s of sides) mirrored(torso,s,[[.10,top*.92,z,.016],[.07,top*.73,z+.024,.014],[.09,top*.61,z+.026,.010]],'#ffffd1');
      break;
  }
}

export function wardrobeFor(character, closeup = false) {
  return {
    fitHeads(rig, c, cosmetics) {
      if (!fitSculptedHead(rig, c, cosmetics, closeup)) fitHeads(rig, c, cosmetics);
    },
    independentFeet: character.id === 'fizz',
    shape(w,h,d,color) {
      if (character.look && color===character.look.skin && h>.10 && h<.15 && w>.12) {
        return new THREE.SphereGeometry(1,12,8).scale(w*.56,h*.60,d*.55);
      }
      return organicBox(character.id,w,h,d,color);
    },
    dress(definition,attach) {
      const full = hasFullBody(character.id);
      if (!full) {
        modelTorso(definition,character);
        sculptLimbs(definition,character);
      }
      if(!full && character.id==='gogo' && hasHeadArt(character.id)){
        const p=definition.torso,index=p.m.findIndex(g=>g.type==='CapsuleGeometry');
        if(index>=0)p.m.splice(index,1)[0].dispose();
        oval(p,0,.43,0,.40,.34,.395,'#f5c626');
      }
      if (character.look) idolCostume(definition,character,attach);
      else designs[character.id]?.(definition,attach);
      // A rigid shoe sole and its fittings rotate as one about the ankle.
      // Tag complete pieces before batching so the raised front of a running
      // shoe does not acquire shin weights just because it sits above the heel.
      if(!full && !['fizz','skiff','hip-hop'].includes(character.id)){
        for(const leg of [definition.legL,definition.legR]){
          for(const shape of [...leg.m,...leg.k,...leg.g]){
            shape.computeBoundingBox();
            const {min,max}=shape.boundingBox,h=definition.hipY;
            const midY=(min.y+max.y)*.5,midZ=(min.z+max.z)*.5;
            if((midY < -h*.80 && (max.z>h*.13 || max.y < -h*.83)) || (midY < -h*.64 && midZ>h*.12)){
              const rigid=new Float32Array(shape.attributes.position.count).fill(1);
              shape.setAttribute('rigidFoot',new THREE.BufferAttribute(rigid,1));
            }
          }
        }
      }
      // The sculpt already includes these hems and plates. A second loose
      // panel would intersect the sculpt at the hip and float in profile.
      if (!full || !['gammoth', 'ironclad', 'abby'].includes(character.id)) tailor(definition,character,attach);
      if (hasBody(character.id)) {
        // Head fittings, weapons, garment hinges and vehicle controls are separate.
        const replaced = full ? [definition.torso, definition.armR, definition.armL, definition.legR, definition.legL] : [definition.torso];
        for (const piece of replaced) {
          for (const batch of [piece.m,piece.k,piece.g]) {
            for (const geometry of batch) geometry.dispose();
            batch.length = 0;
          }
        }
      }
      replaceSignatureHead(definition.head,character.id);
    },
    surface(geometry,color,options) { surface(geometry,tileFor(character,color,options)); },
  };
}
