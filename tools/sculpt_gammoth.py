"""Build the Gammoth character prototype from an independent anatomical sculpt.

Usage: python tools/sculpt_gammoth.py path/to/front-and-back-study.png
The result uses the same bind pose and fighter archive as the shipped roster.
"""

import argparse
import gzip
import importlib
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

bake = importlib.import_module('bake-fighter-detail')
smooth, color = bake.smooth, bake.srgb
ART = Path('art/v14')


def merge(a, b, width):
    return bake.union(a, b, width)


def form(coords, center, radii, tilt=0, lean=0, exponent=2):
    x, y, z = (v-c for v, c in zip(coords, center))
    if tilt:
        c, s = np.cos(tilt), np.sin(tilt)
        x, y = c*x + s*y, c*y - s*x
    x = x - lean*y
    return (np.power(abs(x/radii[0])**exponent + abs(y/radii[1])**exponent
                     + abs(z/radii[2])**exponent, 1/exponent)-1) * min(radii)


class Sculpt:
    def __init__(self, low, high, step):
        self.low = np.array(low)
        self.step = step
        self.coords = np.ogrid[tuple(slice(a,b,step) for a,b in zip(low,high))]

    def shape(self, center, radii, tilt=0, lean=0, exponent=2):
        return form(self.coords,center,radii,tilt,lean,exponent)

    def surface(self, field):
        points, indices = marching_cubes(np.asarray(field,dtype=np.float32), 0,
            spacing=(self.step,)*3, allow_degenerate=False)[:2]
        points += self.low
        # Ensure the closed volume has outward winding.
        tri = points[indices]
        if np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()<0:
            indices = indices[:,[0,2,1]]
        return points, indices.astype(np.int32)


def body_surface(r):
    g = Sculpt((-1.31,-.025,-.51),(1.31,2.422,.57),.025)
    x,y,z = g.coords
    # Pelvis, rib cage and trapezius are deliberately separate anatomical
    # masses. Their overlapping boundaries form the lumbar and axillary folds.
    pelvis = g.shape((0,1.135,-.030),(.465,.262,.34),exponent=2.55)
    belly = g.shape((0,1.398,.018),(.415,.343,.325),exponent=2.2)
    chest = g.shape((0,1.772,.022),(.603,.393,.379),exponent=2.25)
    rib_cage = merge(pelvis, merge(belly,chest,.125),.100)
    neck = g.shape((0,2.194,-.015),(.222,.23,.207),exponent=2.25)
    torso = merge(rib_cage,neck,.096)

    for side in [-1,1]:
        # Medial lat, sweeping trap and the three-part shoulder.
        torso = merge(torso,g.shape((side*.442,1.655,-.124),(.205,.345,.235),tilt=side*-.24),.106)
        torso = merge(torso,g.shape((side*.279,2.066,-.070),(.347,.163,.254),tilt=side*-.38),.136)
        pec = g.shape((side*.268,1.855,.248),(.335,.196,.179),tilt=side*-.095,exponent=2.29)
        torso = merge(torso,pec,.071)
        torso = merge(torso,g.shape((side*.262,1.840,-.261),(.295,.30,.131),tilt=side*.24),.080)
        for i in range(3):
            center=(side*(.118-.013*i),1.673-i*.112,.276-.013*i)
            torso=merge(torso,g.shape(center,(.139,.104,.115-.011*i),tilt=side*.09),.055)
        oblique=g.shape((side*.310,1.466,.141),(.164,.255,.245),tilt=side*-.26)
        torso=merge(torso,oblique,.093)
    sternum = np.exp(-((x/.052)**2+((y-1.827)/.238)**2+((z-.40)/.108)**2))
    navel = np.exp(-((x/.050)**2+((y-1.365)/.033)**2+((z-.331)/.095)**2))
    chest_edge = np.exp(-((y-(1.684+.13*abs(x)))/.049)**2)
    chest_edge = chest_edge * np.exp(-((z-.374)/.15)**2) * smooth(.038,.20,abs(x)) * (1-smooth(.45,.60,abs(x)))
    torso = torso + .013*sternum + .018*navel + .018*chest_edge

    arm_parts, leg_parts = [], []
    for side in [-1,1]:
        shoulder,elbow,wrist=r['shoulder'],r['elbow'],r['wrist']
        splay=r['armSplay']
        ax=r['armX']
        def arm_x(value):
            return side*(ax + (shoulder-value)*np.sin(splay))
        arm = g.shape((arm_x(1.957)-side*.055,1.955,.021),(.225,.237,.286),tilt=-side*.29)
        arm = merge(arm,g.shape((arm_x(1.670)-side*.012,1.688,.068),(.157,.292,.206),tilt=side*.29),.092)
        arm = merge(arm,g.shape((arm_x(1.712),1.700,-.110),(.172,.287,.160),tilt=side*.30),.086)
        arm = merge(arm,g.shape((arm_x(elbow),1.461,-.031),(.147,.213,.170),tilt=side*.31),.077)
        arm = merge(arm,g.shape((arm_x(1.295),1.287,.031),(.173,.263,.188),tilt=side*.42),.071)
        arm = merge(arm,g.shape((arm_x(1.197)+side*.016,1.192,-.073),(.120,.197,.141),tilt=side*.23),.074)
        arm = merge(arm,g.shape((arm_x(wrist)+side*.018,1.020,-.005),(.108,.151,.125),tilt=side*.29),.071)
        arm_parts.append(arm)

        lx=side*r['legX']
        thigh=g.shape((lx,1.004,.005),(.261,.352,.319),tilt=side*.06,exponent=2.29)
        quad=g.shape((lx+side*.059,.817,.085),(.205,.291,.254),tilt=-side*.12)
        ham=g.shape((lx+side*.037,.744,-.108),(.190,.262,.190),tilt=side*.14)
        knee=g.shape((lx+.006*side,.584,.041),(.171,.208,.227),tilt=side*.16)
        shank=g.shape((lx+side*.012,.392,-.058),(.206,.260,.212),tilt=-side*.14)
        calf=g.shape((lx,.426,-.119),(.169,.180,.144),tilt=-side*.10)
        boot=g.shape((lx+side*.025,.128,.091),(.174,.140,.281),lean=side*.08,exponent=2.75)
        cuff=g.shape((lx+side*.022,.235,-.017),(.173,.149,.185),exponent=2.45)
        sole=g.shape((lx+side*.034,.055,.124),(.183,.059,.292),exponent=3.7)
        sole=np.maximum(sole,.009-y)
        thigh=merge(thigh,quad,.073)
        thigh=merge(thigh,ham,.081)
        shank=merge(shank,calf,.071)
        for piece in [knee,shank,cuff,boot,sole]:
            thigh=merge(thigh,piece,.058)
        leg_parts.append(thigh)

    volume=torso
    for part in [*arm_parts,*leg_parts]:
        volume=merge(volume,part,.088)
    volume=np.maximum(volume,.002-y)
    v,f=g.surface(volume)
    indexes=(v-g.low).T/g.step
    d=np.stack([map_coordinates(a,indexes,order=1,mode='nearest') for a in [torso,*arm_parts,*leg_parts]],axis=1)
    weights=np.exp(-(d-d.min(1,keepdims=True))/.047)
    weights/=weights.sum(1,keepdims=True)
    return v,f,weights


def body_weights(position, membership, r):
    x,y,z=position.T
    torso=membership[:,0]
    joints=np.zeros((len(x),45))
    spine=smooth(1.25,1.835,y)
    head=smooth(2.199,2.41,y)*.22
    joints[:,0]=torso*head
    joints[:,1]=torso*(1-spine)
    joints[:,2]=torso*spine*(1-head)

    for i,side in enumerate([-1,1]):
        arm=membership[:,i+1]
        leg=membership[:,i+3]
        upper=smooth(1.27,1.60,y)
        palm=1-smooth(.993,1.095,y)
        shin=1-smooth(.45,.712,y)
        shoe=1-smooth(.126,.238,y)
        j,k=3+3*i,9+3*i
        joints[:,j:j+3]=arm[:,None]*np.column_stack([upper,(1-upper)*(1-palm),(1-upper)*palm])
        joints[:,k:k+3]=leg[:,None]*np.column_stack([1-shin,shin*(1-shoe),shin*shoe])
    return joints


class Reference:
    def __init__(self,path):
        self.study=np.asarray(Image.open(path).convert('RGB'),dtype=np.float32)/255.0
        if self.study.shape[:2]!=(1024,1536):
            raise ValueError('The Gammoth study must use the 1536 × 1024 front-and-back layout')

    def sample(self, x, y, z, rows, widths, centers):
        plane, source=np.array(rows).T
        pixel_y=np.interp(y,plane,source)
        sx=np.interp(y,widths[0],widths[1])
        # Mirror the back-facing study into world space before sampling.
        samples=[]
        for j,center in enumerate(centers):
            pixel_x=center+x*sx*(1 if j==0 else -1)
            uv=[pixel_y,pixel_x]
            samples.append(np.stack([map_coordinates(self.study[:,:,i],uv,order=1,mode='nearest') for i in range(3)],axis=1))
        front=smooth(-.09,.16,z)
        return samples[0]*front[:,None]+samples[1]*(1-front[:,None])

    def diffuse(self, x,y,z, pigment, rows, widths, centers, weight):
        map_rgb=self.sample(x,y,z,rows,widths,centers)
        neutral=map_rgb@np.array([.24,.64,.12])
        # Keep the directional shading in the live renderer. Borrow local
        # variation from the design without baking its studio lights into it.
        relief=(np.clip(neutral,.20,.78)-.46)*.49
        warmth=(map_rgb[:,0]-map_rgb[:,2])*.15
        reference=relief[:,None]+warmth[:,None]*[1,.30,-.21]
        reliable=smooth(.15,.23,neutral)*smooth(.019,.135,abs(z))
        return np.clip(pigment+reference*reliable[:,None]*weight[:,None],0,1)


def body_art(v, d, study):
    x,y,z=v.T
    torso=d[:,0]
    arm=d[:,1]+d[:,2]
    leg=d[:,3]+d[:,4]
    cloth=(1-smooth(1.315,1.361,y))*smooth(.722,.804,y)*smooth(.21,.73,torso+leg)
    waist=smooth(1.231,1.253,y)*(1-smooth(1.310,1.334,y))*torso
    boot=(1-smooth(.230,.268,y))*leg
    shin=smooth(.215,.246,y)*(1-smooth(.390,.422,y))*leg
    wrist=arm*(1-smooth(1.164,1.190,y))*smooth(1.024,1.063,y)*smooth(.60,.85,x)
    uniform=np.maximum.reduce([cloth,boot,shin,wrist])
    skin=1-uniform
    upper=smooth(1.05,2.1,y)
    fiber=np.sin(x*17+y*29+z*12)*.49+np.sin(x*39-y*31+z*32)*.31
    patches=np.sin(x*7-y*11)*np.sin(z*10+x*7)*.39+np.sin(y*18-z*13)*.24
    joint=(np.exp(-((y-.56)/.13)**2)*leg+np.exp(-((y-1.43)/.105)**2)*arm)*.14
    pigment=np.tile(color('72715a'),(len(x),1))
    pigment+=(upper*.048-.018+patches*.060+fiber*.018)[:,None]
    pigment+=joint[:,None]*[.27,.06,-.18]
    ventral=smooth(.04,.29,z)*torso
    clavicle=np.exp(-((y-2.00)/( .066+.05*abs(x)))**2)*ventral
    shade=smooth(.15,.30,abs(x))*np.exp(-((y-(1.675+.17*abs(x)))/.033)**2)*ventral
    pigment+=clavicle[:,None]*[.047,.041,.02]-shade[:,None]*[.091,.087,.053]

    purple=np.tile(color('433141'),(len(x),1))
    folds=np.cos(41*x+17*y+np.sin(z*27)*.61)*np.sin(y*24-z*10)*.024
    weave=np.sin(181*x+198*y)*np.sin(169*y-216*z)*.009
    arch=1-smooth(.007,.026,abs((y-.855)-(.277*abs(x)+.071*np.sin(z*3))))
    purple+=(fiber*.018+folds+weave)[:,None]
    purple-=arch[:,None]*[.051,.044,.048]
    pigment=pigment*(1-cloth[:,None])+purple*cloth[:,None]
    for mask,tint in [(waist,'393337'),(shin,'504b43'),(boot,'343137'),(wrist,'403935')]:
        layer=color(tint)+(fiber*.045+patches*.032)[:,None]
        pigment=pigment*(1-mask[:,None])+layer*mask[:,None]

    rows=[(.015,989),(.15,917),(.32,806),(.55,655),(.75,598),(1.12,500),(1.34,349),
          (1.53,300),(1.73,254),(1.98,175),(2.18,125),(2.39,85)]
    width=[[-.1,.35,.72,1.16,1.40,1.74,1.98,2.25],[386,392,360,260,245,260,275,300]]
    pigment=study.diffuse(x,y,z,pigment,rows,width,[399,1125],.31+skin*.29)
    # Make the scar explicit geometry-color detail at close range while the
    # material sheen and underlying skin tone remain stable at match scale.
    scarline=y-(2.017+(x-.28)*.29+.010*np.sin(x*18))
    scar=np.exp(-(scarline/.011)**2)*smooth(.111,.21,x)*(1-smooth(.46,.56,x))*ventral
    pigment=pigment*(1-scar[:,None]*.7)+color('987368')*scar[:,None]*.7
    rough=.66*skin+.85*cloth+.52*boot+.77*shin+.09*wrist
    material=np.column_stack((np.clip(rough,.4,.94),.062*boot+.14*wrist,.93*skin+.73*cloth+.17*boot))
    finish=np.column_stack((skin,boot*.91+wrist*.74,boot*.07,np.zeros(len(x))))
    return np.column_stack((np.clip(pigment,0,1),material,finish))


def gear(v, faces, attr):
    layers=[]
    visible=faces[(v[faces,2].max(1)>.049)]
    def rail(knots, width, rise, tint, material, back=False):
        xyz=v if not back else v*[1,1,-1]
        surface=visible if not back else faces[xyz[faces,2].max(1)>.045]
        points=[]
        for a,b in zip(knots,knots[1:]):
            points.extend(np.linspace(a,b,max(3,int(np.linalg.norm(np.subtract(a,b))/.013)),endpoint=False))
        points.append(knots[-1])
        points=np.array(points)
        lower,upper=points.min(0)-width*1.3,points.max(0)+width*1.3
        xy=xyz[surface,:2]
        overlap=np.all(xy.max(1)>=lower,axis=1)&np.all(xy.min(1)<=upper,axis=1)
        surface=surface[overlap]
        vertices, indices, values=[],[],[]
        previous=None
        for j,center in enumerate(points):
            tangent=points[min(j+1,len(points)-1)]-points[max(j-1,0)]
            tangent/=np.linalg.norm(tangent)
            normal=np.array([-tangent[1],tangent[0]])
            row=[bake.project_front(center+normal*t*width,xyz,surface,attr) for t in [-1,-.62,0,.62,1]]
            if any(p is None for p in row):
                previous=None
                continue
            cur=len(vertices)
            for k,(p,a) in enumerate(row):
                t=abs(k-2)*.5
                p[2]=(p[2]+rise*(1-.63*t**5))*(-1 if back else 1)
                a[45:48]=color(tint)*(1-.28*t**3)
                a[48:55]=[.42 if material else .75,material,.16,0,.54 if not material else .07,.9 if material else .02,0]
                vertices.append(p)
                values.append(a)
            if previous is not None:
                for k in range(4):
                    indices.extend([(previous+k,previous+k+1,cur+k+1),(previous+k,cur+k+1,cur+k)])
            previous=cur
        if indices:
            vertices,indices=np.asarray(vertices),np.asarray(indices)
            tri=vertices[indices]
            reverse=(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])[:,2]>0)==back
            indices[reverse]=indices[reverse][:,[0,2,1]]
            layers.append((vertices,indices,np.asarray(values)))

    for back in [False,True]:
        rail([(-.43,1.307),(-.29,1.294),(.07,1.253),(.40,1.254)],.044,.023,'4e454a',0,back)
        rail([(-.43,1.331),(-.25,1.315),(.11,1.276),(.385,1.278)],.009,.031,'827268',0,back)
        for side in [-1,1]:
            rail([(side*.19,1.193),(side*.39,1.043),(side*.43,.941)],.048,.021,'655363',0,back)
            rail([(side*.166,.844),(side*.25,.796),(side*.422,.825)],.022,.019,'403747',0,back)
            rail([(side*.165,.365),(side*.317,.338),(side*.469,.372)],.026,.024,'817564',0,back)
            rail([(side*.15,.268),(side*.322,.233),(side*.469,.269)],.017,.027,'53504b',0,back)
    for line in [[(.011,1.294),(.111,1.264),(.174,1.296)],[(.01,1.235),(.099,1.211),(.165,1.246)]]:
        rail(line,.017,.061,'958273',.74)
    rail([(.016,1.296),(.010,1.240)],.012,.059,'918074',.81)
    rail([(.170,1.294),(.163,1.242)],.011,.059,'918074',.81)
    for side in [-1,1]:
        rail([(side*.234,.304),(side*.280,.262),(side*.361,.282),(side*.405,.347)],.040,.047,'746c60',.61)
        for i in range(3):
            h=.113+i*.033
            rail([(side*.242,h+.014),(side*.299,h),(side*.358,h+.014)],.008,.027,'8b8174',0)
    points, triangles, values=[v],[faces],[attr]
    offset=len(v)
    for p,f,a in layers:
        points.append(p)
        triangles.append(f+offset)
        values.append(a)
        offset+=len(p)
    return np.vstack(points),np.vstack(triangles),np.vstack(values)


def head_mesh(study, step):
    g=Sculpt((-.325,-.166,-.31),(.325,.653,.343),step)
    x,y,z=g.coords
    h=g.shape((0,.281,-.014),(.247,.324,.242),exponent=2.34)
    h=merge(h,g.shape((0,.086,.018),(.226,.174,.204),exponent=2.88),.053)
    h=merge(h,g.shape((0,-.004,.096),(.163,.103,.164),exponent=2.70),.040)
    h=merge(h,g.shape((0,.15,.123),(.139,.165,.116),exponent=2.52),.044)
    # The jaw remains one volume with the temples and nose. Subtract the
    # sockets and mouth line before laying the lids and lips over them.
    for side in [-1,1]:
        ear=g.shape((side*.245,.249,-.002),(.049,.085,.058),tilt=side*.18)
        h=merge(h,ear,.026)
        cheek=g.shape((side*.133,.206,.131),(.096,.107,.122),tilt=side*-.17)
        h=merge(h,cheek,.023)
        eye=g.shape((side*.096,.315,.224),(.073,.036,.071),tilt=side*.14)
        h=np.maximum(h,-eye)
        crease=g.shape((side*.112,.359,.195),(.089,.042,.074),tilt=side*.26)
        h=merge(h,crease,.023)
    nose_bridge=g.shape((.0,.259,.220),(.061,.104,.079),tilt=-.036,exponent=2.57)
    tip=g.shape((-.008,.209,.267),(.072,.049,.068),exponent=2.15)
    nose=merge(nose_bridge,tip,.027)
    h=merge(h,nose,.029)
    for side in [-1,1]:
        nostril=g.shape((side*.036,.194,.288),(.018,.017,.030),tilt=side*.1)
        h=np.maximum(h,-nostril)
    lip_coords=(x,y+.028*np.clip((x/.125)**2,0,1),z)
    mouth=form(lip_coords,(0,.110,.234),(.117,.012,.052),exponent=2.5)
    h=np.maximum(h,-mouth)
    top_lip=form(lip_coords,(0,.125,.233),(.110,.017,.039),exponent=2.4)
    lower_lip=form(lip_coords,(0,.093,.235),(.102,.013,.035),exponent=2.2)
    h=merge(merge(h,top_lip,.015),lower_lip,.014)
    # Scalp volume with ridges that converge from the hairline to the nape.
    hairfield=g.shape((0,.422,-.042),(.249,.195,.236),exponent=2.37)
    angle=np.arctan2(x,z+.08)
    strands=np.sin(29*angle+8*y+1.5*np.sin(8*y))*np.sin(42*y-4*z)
    hairfield+=.0063*strands
    hairline=.395+.044*np.exp(-(x/.204)**2)+.09*smooth(.03,.19,z)-.103*smooth(.04,.22,-z)
    hairfield=np.maximum(hairfield,hairline-y)
    h=merge(h,hairfield,.016)
    vertices,triangles=g.surface(h)
    x,y,z=vertices.T
    rows=[(-.11,128),(-.01,112),(.065,101),(.115,91),(.20,77),(.319,61),(.365,53),(.47,34),(.615,7)]
    width=[[-.16,.10,.26,.47,.64],[155,163,161,168,157]]
    sample=study.sample(x,y,z,rows,width,[399,1127])
    luminance=sample@np.array([.25,.63,.12])
    skin=np.tile(color('74705a'),(len(x),1))
    skin+=(luminance-.35)[:,None]*[.48,.43,.34]
    skin+=(sample[:,0]-sample[:,2])[:,None]*[.10,.07,.01]
    skin+=.025*(np.sin(x*64)*np.sin(z*71)*np.cos(y*70))[:,None]
    warm=np.exp(-((abs(x)-.134)/.065)**2-((y-.217)/.063)**2)*smooth(.08,.24,z)
    skin+=warm[:,None]*[.075,.023,-.014]
    facial_planes=smooth(.13,.20,z)*smooth(-.04,.06,y)*(1-smooth(.46,.55,y))
    portrait_sample=np.clip(sample*[1.02,1.20,.97]+[.056,.079,.063],0,1)
    skin=skin*(1-.73*facial_planes[:,None])+portrait_sample*.73*facial_planes[:,None]
    hairline=.395+.044*np.exp(-(x/.204)**2)+.09*smooth(.03,.19,z)-.103*smooth(.04,.22,-z)
    mane=smooth(-.001,.029,y-hairline)
    brow=np.exp(-((y-(.357+.17*(abs(x)-.09)))/.018)**2)*smooth(.026,.074,abs(x))*(1-smooth(.166,.187,abs(x)))*smooth(.185,.246,z)
    mouth=np.exp(-((y+.028*np.clip((x/.125)**2,0,1)-.110)/.0065)**2)*(1-smooth(.094,.121,abs(x)))*smooth(.195,.250,z)
    socket=np.exp(-((y-.318)/.046)**2-((abs(x)-.103)/.082)**2)*smooth(.135,.227,z)
    beard=smooth(.028,.070,y)*smooth(.138,.239,z)*(1-smooth(.114,.177,y))
    skin-=socket[:,None]*[.15,.155,.107]
    skin+=beard[:,None]*[-.025,-.029,-.020]
    pigment=skin*(1-mane[:,None])+color('2d2b2a')*mane[:,None]
    pigment*=1-(.66*brow+.52*mouth)[:,None]
    angle=np.arctan2(x,z+.08)
    fiber= .039 * mane * np.sin(angle*29+y*34) * (.35+.65*np.sin(35*y+cosine_noise(x)))
    pigment+=fiber[:,None]
    scar=np.exp(-((x+.128-(y-.35)*.29)/.008)**2)*smooth(.334,.352,y)*(1-smooth(.399,.429,y))*smooth(.19,.24,z)
    pigment=pigment*(1-.64*scar[:,None])+color('947469')*.64*scar[:,None]
    joints=np.zeros((len(x),45));joints[:,0]=1
    attr=np.column_stack((joints,np.clip(pigment,0,1),.68-.19*mane,np.zeros(len(x)),.98*(1-mane),1-mane,.15*mane,np.zeros((len(x),2))))
    # Geometry-backed eyes and pupils are still stable from an oblique camera.
    pieces=[(vertices,triangles,attr)]
    for side in [-1,1]:
        eye_x=side*.093
        for center,radii,tint,rough in [
            ((eye_x,.314,.239),(.047,.014,.037),'897e63',.41),
            ((eye_x-side*.003,.315,.270),(.018,.012,.010),'9d713c',.32),
            ((eye_x-side*.003,.315,.279),(.009,.010,.004),'242220',.28),
            ((eye_x-.005,.319,.282),(.0020,.0022,.0012),'c0ae8d',.25),
        ]:
            p,f=oval_mesh(center,radii,step)
            a=np.zeros((len(p),55));a[:,0]=1;a[:,45:48]=color(tint);a[:,48]=rough
            pieces.append((p,f,a))
    points, faces, attributes=[],[],[]
    offset=0
    for p,f,a in pieces:
        points.append(p); faces.append(f+offset); attributes.append(a); offset+=len(p)
    return np.vstack(points),np.vstack(faces),np.vstack(attributes)


def cosine_noise(value):
    return np.cos(value*36)*.70


def oval_mesh(center,radii,step):
    columns,rows=(25,15) if step<.01 else (15,9)
    u,v=np.meshgrid(np.linspace(0,2*np.pi,columns),np.linspace(0,np.pi,rows))
    pos=np.stack((np.sin(v)*np.sin(u),np.cos(v),np.sin(v)*np.cos(u)),axis=-1).reshape(-1,3)
    grid=np.arange((rows-1)*columns).reshape(rows-1,columns)[:,:-1].ravel()
    tri=np.column_stack((grid,grid+columns,grid+columns+1,grid,grid+columns+1,grid+1)).reshape(-1,3)
    point=pos*np.asarray(radii)+center
    triangle=point[tri]
    if np.einsum('ij,ij->i',triangle[:,0],np.cross(triangle[:,1],triangle[:,2])).sum()<0:
        tri=tri[:,[0,2,1]]
    return point,tri


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('study',type=Path)
    args=parser.parse_args()
    study=Reference(args.study)
    r=json.loads(subprocess.check_output(['node','tools/fighter-landmarks.mjs']))['gammoth']
    from gammoth_reference import MAQUETTE, body_uv, finish_atlas, head_uv, morph

    position,faces,d=body_surface(MAQUETTE)
    attr=np.column_stack((body_weights(position,d,MAQUETTE),body_art(position,d,study)))
    mesh=morph(gear(position,faces,attr),r)
    fingers=[]
    for side in [-1,1]:
        mesh,landmarks=bake.install_hand('gammoth',r,side,mesh)
        fingers.append(landmarks)
    digits=mesh[2][:,15:45].sum(axis=1)
    mesh[2][:,45:48] *= (1-digits[:,None]*np.array([.07,.11,.065]))
    print(f'Body: {len(mesh[0]):,} vertices before layering',flush=True)
    head,head_uvs=head_uv(head_mesh(study,.0097))
    match_head,match_uvs=head_uv(head_mesh(study,.015))
    print(f'Textured independent body: {len(mesh[0]):,} vertices and {len(mesh[1]):,} triangles',flush=True)
    print(f'Textured independent head: {len(head[0]):,} vertices and {len(head[1]):,} triangles',flush=True)
    model=(b'BBA3\x03'+bake.pack('gammoth',mesh,body_uv(mesh,r))
           +bake.pack('gammoth-head',head,head_uvs)+bake.pack('gammoth-head-match',match_head,match_uvs))
    finish_atlas(args.study)
    (ART/'gammoth-sculpt.bin.gz').write_bytes(gzip.compress(model,compresslevel=9,mtime=0))
    p=Path('js/v14/gammoth-fingers.js')
    p.write_text('// Generated by tools/sculpt_gammoth.py. Coordinates are wrist-local.\n'
                 'export const gammothFingers = '+json.dumps(fingers,separators=(',',':'))+';\n')


if __name__=='__main__':
    main()
