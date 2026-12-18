import * as T from 'three';

const TAU = Math.PI * 2;
const sides = [-1, 1];
const point = p => new T.Vector3(...p);

// Bake rigid parts sharing one material into one indexed mesh. Keep the wheels,
// suspension, driver and thrusters on their own pivots for animation.
function bake(parent, material, parts) {
  const xyz = [], normal = [], indices = [];
  for (const g of parts) {
    const offset = xyz.length / 3;
    const {position, normal: normals} = g.attributes;
    xyz.push(...position.array);
    normal.push(...normals.array);
    const count = g.index?.count ?? position.count;
    for (let i = 0; i < count; i++) indices.push(offset + (g.index ? g.index.getX(i) : i));
    g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geo.setIndex(indices);
  const mesh = new T.Mesh(geo, material);
  mesh.castShadow = !material.isMeshBasicMaterial;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function sheet(rows, closed = false) {
  const geo = new T.BufferGeometry();
  const points = rows.flat();
  const n = rows[0].length;
  const index = [];
  for (let r = 1; r < rows.length; r++) {
    for (let i = 0; i < n - (closed ? 0 : 1); i++) {
      const a = (r - 1) * n + i, b = (r - 1) * n + (i + 1) % n;
      index.push(a, a+n, b, b, a+n, b+n);
    }
  }
  geo.setFromPoints(points.map(point)).setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function plate(parent, z, y, width) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080f1e';
  ctx.fillRect(0, 0, 384, 96);
  ctx.strokeStyle = '#98abc8';
  ctx.lineWidth = 5;
  ctx.strokeRect(4,4,376,88);
  ctx.font = 'italic 900 66px Arial,sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText('APEX RUN',192,72,348);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(width,width/4),new T.MeshBasicMaterial({map}));
  mesh.position.set(0,y,z);
  parent.add(mesh);
}

export function vehicle(kart, color, low = false) {
  const root = new T.Group(), sprung = new T.Group(), driver = new T.Group();
  root.name = kart ? 'COMET 07' : 'VELA 9';
  root.add(sprung);
  sprung.add(driver);
  const batches = new Map();
  let pivot = sprung;
  function add(mat, geometry, pos = [0,0,0]) {
    if (!batches.has(pivot)) batches.set(pivot,new Map());
    const mats = batches.get(pivot);
    if (!mats.has(mat)) mats.set(mat,[]);
    mats.get(mat).push(geometry.translate(...pos));
  }
  const pbr = (color, metalness, roughness) => new T.MeshStandardMaterial({
    color, metalness, roughness, side:T.DoubleSide
  });
  const lamp = color => new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false});
  const paint = pbr(color, kart ? .23 : .56, .24);
  const graphite = pbr(0x161929,.45,.34);
  const tire = low ? graphite : pbr(0x131420,.06,.86);
  const glass = low ? graphite : pbr(0x142039,.64,.12);
  const steel = low ? graphite : pbr(0xaab6cf,.77,.23);
  const ice = lamp(kart ? 0x68ffff : 0xecffff);
  const tail = lamp(0xff1439), brakeLamp = low ? tail : lamp(0xad0032);
  const accent = kart ? pbr(0x6526fc,.25,.25) : graphite;
  const box = (mat,pos,w,h,d,rx=0,ry=0,rz=0) => add(mat,
    new T.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz),pos);
  function strut(mat,a,b,w,h=w) {
    const from = point(a), to = point(b), axis = to.clone().sub(from);
    const geometry = new T.BoxGeometry(w,h,axis.length()+.002);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis.normalize()));
    add(mat,geometry,from.lerp(to,.5).toArray());
  }
  function orb(mat,pos,w,h,d) {
    add(mat,new T.SphereGeometry(1,low?10:24,low?7:16).scale(w,h,d),pos);
  }
  function disc(mat,pos,radius,depth,sideways=false) {
    const g = new T.CylinderGeometry(radius,radius,depth,low?12:32);
    add(mat,sideways ? g.rotateZ(Math.PI/2) : g.rotateX(Math.PI/2),pos);
  }
  function ring(mat,pos,radius,tube,sideways=false) {
    const g = new T.TorusGeometry(radius,tube,low?4:8,low?12:32);
    add(mat,sideways ? g.rotateY(Math.PI/2) : g,pos);
  }
  // Each station controls width, floor, centreline crown and shoulder height.
  // The arches are actual recessed cutouts over the wheels.
  function shell(mat, stations, cabin=false, arches=false) {
    const rows = stations.map(([z,w,y,top,hip=top-.05]) => {
      const gap = Math.min(Math.abs(z+1.39),Math.abs(z-1.39));
      const clearance = arches && gap < .416 ? .36 + Math.sqrt(.416**2-gap**2) : y;
      const edge = Math.max(clearance, y);
      const half = [
        [.58*w,top-.012,z],
        [(cabin?.71:.77)*w,cabin ? top-.036 : (top+hip)/2,z],
        [(cabin?.92:.966)*w,hip,z],
        [w,Math.max(hip-.064,edge+.018),z],
        [w*.994,edge+.012,z],
        [w*.94,edge,z],
        [w*.63,y,z]
      ];
      return [[0,top,z],...half,[0,y,z],...half.reverse().map(([x,h,t])=>[-x,h,t])];
    });
    add(mat,sheet(rows,true));
    for (const row of [rows[0],rows.at(-1)]) {
      const center = [0,(row[0][1]+row[8][1])/2,row[0][2]];
      add(mat,sheet([row,row.map(()=>center)],true));
    }
  }
  const wheels = [], flames = [];
  function wheel(x,z,r,w) {
    const side = Math.sign(x);
    const turn = new T.Group();
    turn.position.set(x,r,z);
    root.add(turn);
    pivot = new T.Group();
    turn.add(pivot);
    wheels.push({turn,spin:pivot,r,front:z<0});
    disc(tire,[0,0,0],r,w*.84,true);
    const outer = side*w*.5;
    if (!low) {
      for (const s of sides) ring(tire,[s*w*.39,0,0],r-w*.11,w*.11,true);
      const spokeCount = kart ? 5 : 10;
      disc(steel,[outer*.86,0,0],r*.56,.014,true);
      disc(graphite,[outer*.92,0,0],r*.49,.01,true);
      ring(steel,[outer,0,0],r*.72,.015,true);
      for (let i=0;i<spokeCount;i++) {
        const a = i*TAU/spokeCount;
        const rim = t=>[outer*1.025,Math.cos(a+t)*r*.69,Math.sin(a+t)*r*.69];
        const hub = [outer*1.07,Math.cos(a)*r*.2,Math.sin(a)*r*.2];
        strut(steel,hub,rim(.18),.026,kart?.062:.024);
        if (!kart) strut(graphite,hub,rim(-.07),.028,.038);
      }
      for (let i=0;i<32;i++) {
        const a = i*TAU/32;
        box(graphite,[0,(r-.003)*Math.cos(a),(r-.003)*Math.sin(a)],w*.75,.009,.012,a);
      }
      ring(kart ? ice : paint,[outer,0,0],r*.675,.008,true);
    }
    disc(kart ? ice : paint,[outer*1.08,0,0],r*.165,.04,true);
    pivot = sprung;
  }

  function thruster(x,y,z,r) {
    disc(graphite,[x,y,z-.1],r*1.32,.19);
    ring(steel,[x,y,z],r,.018);
    if (!low) ring(kart?ice:graphite,[x,y,z+.002],r*.73,.015);
    const plume = new T.Group();
    plume.position.set(x,y,z);
    plume.visible = false;
    sprung.add(plume);
    for (const [scale,len,col,alpha] of [[.99,1,0x178bff,.74],[.66,.73,0x60ffff,.95],[.36,.52,0xffffff,1]]) {
      const geo = new T.ConeGeometry(r*scale,len,10).rotateX(Math.PI/2).translate(0,0,len/2);
      plume.add(new T.Mesh(geo,new T.MeshBasicMaterial({
        color:col,transparent:true,opacity:alpha,blending:T.AdditiveBlending,depthWrite:false
      })));
      if (low) break;
    }
    flames.push(plume);
  }
  function vela() {
    shell(paint,[
      [-2.28,.79,.16,.44,.44],[-2.19,.92,.14,.48,.51],[-1.91,1,.16,.57,.68],
      [-1.81,1.01,.16,.61,.72],[-1.8,1.012,.16,.62,.73],[-1.69,1.02,.16,.65,.79],
      [-1.55,1.024,.16,.68,.84],[-1.39,1.025,.16,.69,.856],[-1.23,1.02,.16,.71,.84],
      [-1.09,1.012,.16,.72,.81],[-.98,1,.16,.73,.79],[-.97,.999,.16,.73,.79],
      [-.62,.966,.16,.75,.75],[.03,.936,.16,.77,.727],[.64,.974,.16,.79,.8],
      [.97,1.036,.16,.8,.878],[.98,1.037,.16,.8,.879],[1.09,1.046,.16,.81,.89],
      [1.23,1.05,.16,.82,.91],[1.39,1.05,.16,.83,.917],[1.55,1.05,.16,.84,.917],
      [1.69,1.044,.16,.84,.9],[1.8,1.038,.16,.84,.875],[1.81,1.037,.16,.84,.874],
      [2.06,1.003,.21,.83,.85],[2.23,.928,.265,.82,.819]
    ],false,true);
    shell(glass,[
      [-1.02,.71,.677,.741,.724],[-.79,.797,.68,.869,.782],
      [-.16,.792,.69,1.191,.881],[.06,.779,.694,1.223,.91],
      [.53,.776,.7,1.212,.924],[.85,.742,.735,1.13,.918],
      [1.51,.645,.78,.859,.84]
    ],true);
    shell(paint,[[-.17,.57,1.146,1.2,1.168],[.04,.596,1.165,1.238,1.202],
      [.52,.6,1.16,1.228,1.195],[.67,.602,1.116,1.193,1.16]],true);
    // Recessed rear fascia with a floating full-width light blade.
    box(graphite,[0,.599,2.24],1.836,.29,.04);
    box(graphite,[0,.291,2.208],1.58,.253,.128);
    box(tail,[0,.698,2.272],1.794,.034,.025);
    box(graphite,[0,.13,-2.252],1.85,.062,.208);
    box(graphite,[0,.298,-2.272],.979,.20,.034);
    box(graphite,[0,.133,2.138],1.809,.061,.362);
    box(graphite,[0,1.133,1.974],2.09,.048,.266,-.095);
    box(paint,[0,1.148,2.099],2.096,.026,.05);
    if (!low) {
      plate(sprung,2.277,.544,.468);
      for(let i=-3;i<=3;i++) box(graphite,[i*.233,.206,2.201],.031,.19,.272,-.12);
      for(let i=0;i<5;i++) box(graphite,[0,1.052-i*.044,1.078+i*.114],1.132,.034,.102,.29);
      for(let i=-6;i<=6;i++) box(steel,[i*.067,.286,-2.293],.009,.146,.01);
    }
    for (const s of sides) {
      wheel(s*.868,-1.39,.369,.33);
      wheel(s*.868,1.39,.379,.363);
      box(graphite,[s*.979,.145,.007],.13,.094,1.93);
      box(paint,[s*1.036,.175,.016],.031,.026,1.892);
      strut(paint,[s*.74,.748,-.856],[s*.545,1.172,-.127],.055,.045);
      strut(paint,[s*.565,1.161,.546],[s*.789,.833,1.386],.165,.093);
      strut(graphite,[s*.458,.816,1.7],[s*.525,1.114,1.969],.056,.095);
      box(paint,[s*1.034,1.118,1.974],.047,.191,.347,-.177);
      box(graphite,[s*.689,.307,-2.237],.322,.21,.097,0,-s*.126);
      strut(graphite,[s*.467,.448,-2.28],[s*.897,.534,-2.165],.051,.082);
      strut(ice,[s*.474,.466,-2.305],[s*.878,.547,-2.196],.032,.031);
      strut(ice,[s*.878,.547,-2.196],[s*.942,.661,-1.948],.03,.028);
      strut(tail,[s*.879,.698,2.273],[s*.994,.741,2.055],.044,.037);
      thruster(s*.14,.311,2.319,.088);
      if (low) continue;
      // Arrow-shaped brake segments and three blades in the side intake.
      for (let i=0;i<5;i++) {
        const x=.466+i*.083;
        strut(brakeLamp,[s*x,.572,2.27],[s*(x+.05),.65,2.27],.035,.025);
      }
      for (let i=0;i<3;i++) {
        box(steel,[s*.691,.245+i*.051,-2.289],.238,.012,.013,0,-s*.129);
        box(graphite,[s*.737,.704+i*.015,-1.73+i*.072],.226,.024,.035,.18);
      }
      strut(graphite,[s*.771,.766,-.559],[s*1.006,.878,-.498],.044);
      orb(paint,[s*1.035,.89,-.523],.136,.055,.092);
      orb(glass,[s*1.043,.89,-.477],.117,.043,.056);
      const vent = [[s*.949,.232,-.091],[s*1.044,.315,.888],
        [s*1.043,.745,.898],[s*.976,.633,.271]];
      add(graphite,sheet([[vent[0],vent[1]],[vent[3],vent[2]]]));
      strut(paint,vent[0],vent[2],.078,.058);
      strut(graphite,[s*.97,.229,-.819],[s*.943,.704,-.514],.012);
      strut(steel,[s*.776,.763,-.823],[s*.756,.792,.635],.018);
      for (const z of [-1.39,1.39]) {
        const x=s*(z<0?1.018:1.052);
        const p=a=>[x,.361+.416*Math.sin(a),z+.416*Math.cos(a)];
        for(let i=0;i<18;i++) strut(graphite,p(i*Math.PI/18),p((i+1)*Math.PI/18),.023,.024);
      }
    }
  }

  function comet() {
    shell(paint,[[-1.398,.535,.164,.327],[-1.267,.662,.132,.412],[-.957,.595,.132,.58],
      [-.524,.538,.12,.647],[-.193,.604,.12,.452],[.631,.59,.12,.425],[1.182,.552,.17,.614]]);
    box(graphite,[0,.157,0],1.191,.109,2.492);
    box(accent,[0,.171,-1.34],1.596,.146,.202);
    box(ice,[0,.204,-1.443],1.5,.032,.025);
    box(accent,[0,.496,1.176],1.18,.471,.269);
    box(tail,[0,.696,1.317],1.116,.049,.021);
    box(brakeLamp,[0,.617,1.318],1.1,.058,.016);
    box(graphite,[0,1.014,1.078],1.798,.078,.244,-.19);
    box(paint,[0,1.057,1.184],1.817,.057,.044);
    if (!low) plate(sprung,1.325,.449,.362);
    for (const s of sides) {
      wheel(s*.796,-.842,.319,.378);
      wheel(s*.795,.876,.388,.456);
      box(paint,[s*.753,.306,.018],.378,.29,.883,0,0,s*.16);
      box(ice,[s*.922,.31,.007],.089,.042,.809);
      strut(graphite,[s*.132,.458,-1.207],[s*.528,.554,-.992],.108,.102);
      strut(ice,[s*.132,.503,-1.25],[s*.528,.599,-1.035],.059,.055);
      strut(accent,[s*.385,.557,.852],[s*.653,.996,1.067],.108);
      strut(paint,[s*.753,1.036,1.089],[s*1.005,1.211,1.112],.089,.244);
      thruster(s*.393,.413,1.382,.159);
    }
    driver.position.set(0,.397,.043);
    pivot = driver;
    orb(graphite,[0,.131,.031],.423,.447,.386);
    orb(accent,[0,.261,.032],.362,.461,.335);
    orb(paint,[0,.816,.007],.546,.474,.503);
    orb(glass,[0,.79,-.138],.553,.321,.472);
    orb(accent,[0,.778,.403],.376,.303,.142);
    for (const s of sides) {
      strut(ice,[s*.063,.75,.554],[s*.276,.846,.507],.043);
      strut(ice,[s*.103,.776,-.608],[s*.328,.884,-.523],.051,.078);
      orb(graphite,[s*.527,.812,.022],.096,.211,.218);
      disc(accent,[s*.609,.812,.022],.173,.056,true);
      ring(ice,[s*.644,.812,.022],.128,.021,true);
      // Sloped, hollow-looking ear panels stay visible from either chase angle.
      for(const [mat,scale,offset] of [[accent,1,0],[ice,.59,.018]]) {
        const base = 1.083 + (1-scale)*.131;
        const a = [s*(.347-scale*.195),base,.032];
        const b = [s*(.347+scale*.136),base,.032];
        const c = [s*(.347+scale*.102),base+scale*.415,.073];
        for (const z of sides) {
          const face = [a,b,c].map(([x,y,t])=>[x,y,t+z*(.112+offset)]);
          add(mat,sheet([[face[0],face[1]],[face[2],face[2]]]));
        }
        if (scale===1) add(mat,sheet(sides.map(z=>[a,b,c].map(([x,y,t])=>[x,y,t+z*.112])),true));
      }
      orb(paint,[s*.372,.305,-.036],.166,.153,.16);
      strut(accent,[s*.39,.267,-.036],[s*.288,.328,-.537],.154);
      orb(graphite,[s*.286,.347,-.502],.126,.132,.121);
    }
    ring(graphite,[0,.327,-.566],.279,.039);
    pivot = sprung;
  }

  if (kart) comet();
  else vela();
  for (const [parent,mats] of batches) {
    for (const [material,parts] of mats) bake(parent,material,parts);
  }
  let previousTime = 0;
  root.userData.animate = ({speed=0,steer=0,brake=false,nitro=false,drift=false,time=0}) => {
    const dt = T.MathUtils.clamp(time-previousTime,0,.1);
    previousTime = time;
    for (const {turn,spin,r,front} of wheels) {
      spin.rotation.x -= dt*speed/r;
      if (front) turn.rotation.y = -.37*steer;
    }
    const gain = 1-Math.exp(-dt*11);
    const force = Math.min(speed/12,1);
    sprung.rotation.x += ((brake?-.024:nitro?.021:.005)*force-sprung.rotation.x)*gain;
    sprung.rotation.z += (steer*force*(drift?.061:.029)-sprung.rotation.z)*gain;
    driver.rotation.z += (-steer*.24-driver.rotation.z)*gain;
    driver.rotation.y += (-steer*.22-driver.rotation.y)*gain;
    brakeLamp.color.setHex(brake ? 0xff5747 : low ? 0xff173e : 0x9e0024);
    tail.color.setHex(brake ? 0xff9286 : 0xff1439);
    for(const plume of flames) {
      plume.visible = !!nitro;
      plume.scale.z = .854+.16*Math.sin(53*time)+.071*Math.sin(21*time);
    }
  };
  return root;
}
