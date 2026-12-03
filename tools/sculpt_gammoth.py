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
        torso = merge(torso,g.shape((side*.280,2.092,-.061),(.363,.171,.244),tilt=side*-.39),.142)
        pec = g.shape((side*.277,1.844,.239),(.347,.191,.178),tilt=side*-.102,exponent=2.17)
        torso = merge(torso,pec,.086)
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
    torso = torso + .010*sternum + .017*navel + .012*chest_edge

    arm_parts, leg_parts = [], []
    for side in [-1,1]:
        shoulder,elbow,wrist=r['shoulder'],r['elbow'],r['wrist']
        splay=r['armSplay']
        ax=r['armX']
        def arm_x(value):
            return side*(ax + (shoulder-value)*np.sin(splay))
        arm = g.shape((arm_x(1.957)-side*.097,1.941,.008),(.228,.256,.260),tilt=side*.31,exponent=1.92)
        arm = merge(arm,g.shape((arm_x(1.670)-side*.033,1.688,.059),(.166,.294,.194),tilt=side*.29),.102)
        arm = merge(arm,g.shape((arm_x(1.712),1.700,-.110),(.172,.287,.160),tilt=side*.30),.086)
        arm = merge(arm,g.shape((arm_x(elbow),1.461,-.031),(.147,.213,.170),tilt=side*.31),.077)
        arm = merge(arm,g.shape((arm_x(1.295),1.287,.031),(.173,.263,.188),tilt=side*.42),.071)
        arm = merge(arm,g.shape((arm_x(1.197)+side*.016,1.192,-.073),(.120,.197,.141),tilt=side*.23),.074)
        arm = merge(arm,g.shape((arm_x(wrist)+side*.018,1.020,-.005),(.108,.151,.125),tilt=side*.29),.071)
        ramp=np.exp(-((y-1.645)/.192)**2)*smooth(.038,.18,z)*smooth(.70,.88,abs(x))
        channel=np.exp(-((abs(x)-(.92-.34*(y-1.52)))/.038)**2)*ramp
        arm+=.024*channel
        arm_parts.append(arm)

        lx=side*r['legX']
        thigh=g.shape((lx,1.004,.005),(.261,.352,.319),tilt=side*.06,exponent=2.29)
        quad=g.shape((lx+side*.059,.817,.085),(.205,.291,.254),tilt=-side*.12)
        ham=g.shape((lx+side*.037,.744,-.108),(.190,.262,.190),tilt=side*.14)
        knee=g.shape((lx+.006*side,.584,.041),(.171,.208,.227),tilt=side*.16)
        shank=g.shape((lx+side*.012,.393,-.040),(.183,.256,.184),tilt=-side*.14)
        calf=g.shape((lx,.431,-.113),(.161,.174,.148),tilt=-side*.10)
        boot=g.shape((lx+side*.025,.113,.110),(.175,.132,.296),lean=side*.08,exponent=2.95)
        cuff=g.shape((lx+side*.022,.235,-.017),(.173,.149,.185),exponent=2.45)
        sole=g.shape((lx+side*.034,.046,.130),(.185,.053,.294),exponent=4.2)
        sole=np.maximum(sole,.009-y)
        thigh=merge(thigh,quad,.073)
        thigh=merge(thigh,ham,.081)
        shank=merge(shank,calf,.071)
        for piece in [knee,shank,cuff,boot,sole]:
            thigh=merge(thigh,piece,.058)
        leg_parts.append(thigh)

    volume=torso
    for part in [*arm_parts,*leg_parts]:
        volume=merge(volume,part,.113)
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
    cut=.743+.049*smooth(.10,.43,abs(x))+.012*np.sin(z*11+x*8)
    cloth=(1-smooth(1.309,1.347,y))*smooth(cut-.011,cut+.013,y)*smooth(.29,.76,torso+leg)
    waist=smooth(1.231,1.253,y)*(1-smooth(1.310,1.334,y))*torso
    boot=(1-smooth(.292,.314,y))*leg
    shin=smooth(.271,.309,y)*(1-smooth(.394,.420,y))*leg
    sole=(1-smooth(.050,.066,y))*leg
    wrist=arm*(1-smooth(1.164,1.190,y))*smooth(1.024,1.063,y)*smooth(.60,.85,x)
    uniform=np.maximum.reduce([cloth,boot,shin,wrist])
    skin=1-uniform
    upper=smooth(1.05,2.1,y)
    fiber=np.sin(x*17+y*29+z*12)*.49+np.sin(x*39-y*31+z*32)*.31
    patches=np.sin(x*7-y*11)*np.sin(z*10+x*7)*.39+np.sin(y*18-z*13)*.24
    grains=np.sin(x*87+y*58+z*136)*np.sin(x*44-y*93+z*67)*np.sin(x*111+y*97-z*55)
    joint=(np.exp(-((y-.56)/.13)**2)*leg+np.exp(-((y-1.43)/.105)**2)*arm)*.14
    pigment=np.tile(color('6e6652'),(len(x),1))
    pigment+=(upper*.044-.017+patches*.076+fiber*.023+grains*.024)[:,None]
    pigment+=joint[:,None]*[.27,.06,-.18]
    ventral=smooth(.04,.29,z)*torso
    clavicle=np.exp(-((y-2.00)/( .066+.05*abs(x)))**2)*ventral
    shade=smooth(.15,.30,abs(x))*np.exp(-((y-(1.675+.17*abs(x)))/.033)**2)*ventral
    pigment+=clavicle[:,None]*[.047,.041,.02]-shade[:,None]*[.091,.087,.053]
    tendon=np.exp(-((abs(x)-(.997-.302*(y-1.04)+.012*np.sin(y*24)))/.020)**2)
    tendon*=arm*smooth(1.085,1.145,y)*(1-smooth(1.315,1.420,y))*smooth(.025,.157,z)
    pigment+=tendon[:,None]*[-.008,.018,.015]

    purple=np.tile(color('433141'),(len(x),1))
    folds=np.cos(41*x+17*y+np.sin(z*27)*.61)*np.sin(y*24-z*10)*.024
    weave=np.sin(181*x+198*y)*np.sin(169*y-216*z)*.009
    arch=1-smooth(.007,.026,abs((y-.855)-(.277*abs(x)+.071*np.sin(z*3))))
    purple+=(fiber*.018+folds+weave)[:,None]
    purple-=arch[:,None]*[.051,.044,.048]
    pigment=pigment*(1-cloth[:,None])+purple*cloth[:,None]
    for mask,tint in [(waist,'393235'),(shin,'6a6154'),(boot,'393332'),(sole,'242125'),(wrist,'403935')]:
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
    rough=.75*skin+.86*cloth+.67*boot+.81*shin+.64*wrist
    material=np.column_stack((np.clip(rough,.5,.96),.048*boot+.11*wrist,.93*skin+.73*cloth+.17*boot))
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

    def wrap(center, height, width, rise, tint, finish, membership, slope=0, tread=False):
        nearby=(abs(v[:,1]-height)<width+abs(slope)+.047)&membership
        section=faces[nearby[faces].all(1)]
        section_ids, section_faces=np.unique(section,return_inverse=True)
        surface=v[section_ids]-[center[0],0,center[1]]
        vertices,values=[],[]
        angles=np.linspace(0,2*np.pi,81)[:-1]
        for turn,angle in enumerate(angles):
            c,s=np.cos(angle),np.sin(angle)
            rotation=np.array([[c,0,-s],[0,1,0],[s,0,c]])
            ray_surface=surface@rotation.T
            for row in [-1,-.76,.76,1]:
                y=height+row*width+slope*np.sin(angle)
                hit=bake.project_front([0,y],ray_surface,section_faces.reshape(-1,3),attr[section_ids])
                if hit is None:
                    raise ValueError(f'No garment surface at height {height}, angle {angle}')
                p,a=hit
                edge=abs(row)>.95
                lug=.010*np.sin(turn*2*np.pi/5)**4 if tread else 0
                p[2]+=rise*(.26 if edge else 1)+lug
                p=p@rotation+[center[0],0,center[1]]
                wear=(.81 if edge else 1)+.06*np.cos(angle*13+y*83)
                a[45:48]=color(tint)*wear
                a[48:55]=[.85,0,.13,0,*finish,0]
                vertices.append(p)
                values.append(a)
        indices=[]
        for turn in range(len(angles)):
            j,k=4*turn,4*((turn+1)%len(angles))
            for row in range(3):
                indices.extend([(j+row,j+row+1,k+row+1),(j+row,k+row+1,k+row)])
        layers.append((np.asarray(vertices),np.asarray(indices)[:,[0,2,1]],np.asarray(values)))

    wrap((0,-.02),1.292,.046,.019,'413935',(.95,0),abs(v[:,0])<.62,.027)
    for left,right,y in [(-.37,-.31,1.323),(-.18,-.145,1.312),(.277,.318,1.282)]:
        rail([(left,y-.048),(right,y-.049),(right,y+.031)],.013,.036,'615348',0)
    rail([(.022,1.329),(.142,1.316),(.18,1.288),(.145,1.259),(.021,1.267),(-.007,1.296),(.022,1.329)],.013,.045,'897765',.56)
    rail([(.013,1.3),(.081,1.287),(.153,1.292)],.012,.048,'766457',.52)

    for side in [-1,1]:
        leg=attr[:,9+(side>0)*3:12+(side>0)*3].sum(1)>.66
        wrap((side*.305,.008),.782,.016,.017,'504052',(0,0),leg,side*.022)
        wrap((side*.312,-.016),.384,.017,.015,'786a56',(0,0),leg,side*.023)
        wrap((side*.318,-.017),.327,.021,.020,'433a35',(.86,0),leg,-side*.023)
        wrap((side*.335,.125),.047,.023,.012,'33302e',(.95,0),leg,tread=True)

        for back in [False,True]:
            rail([(side*.198,1.146),(side*.336,1.104),(side*.429,1.062)],.017,.021,'64505b',0,back)
            rail([(side*.205,1.044),(side*.244,.913),(side*.386,.897),(side*.429,1.053)],.009,.016,'564455',0,back)
            rail([(side*.185,.754),(side*.293,.753),(side*.417,.784)],.005,.026,'76636c',0,back)

        # Independently shaded greave, strap hardware and crossed laces.
        rail([(side*.247,.375),(side*.277,.331),(side*.309,.248),(side*.332,.228)],.038,.027,'655b51',.26)
        rail([(side*.215,.366),(side*.252,.327),(side*.283,.287)],.009,.037,'8a7b68',.20)
        rail([(side*.347,.313),(side*.411,.329),(side*.422,.291),(side*.359,.276),(side*.347,.313)],.009,.040,'857464',.35)
        for i in range(4):
            h=.123+i*.028
            for left in [-1,1]:
                rail([(side*(.305-left*.065),h),(side*(.305+left*.059),h+.027)],.0048,.026,'807063',0)
    points, triangles, values=[v],[faces],[attr]
    offset=len(v)
    for p,f,a in layers:
        points.append(p)
        triangles.append(f+offset)
        values.append(a)
        offset+=len(p)
    return np.vstack(points),np.vstack(triangles),np.vstack(values)


def head_mesh(study, step):
    g=Sculpt((-.325,-.166,-.31),(.325,.681,.343),step)
    x,y,z=g.coords
    h=g.shape((0,.279,-.007),(.240,.314,.241),exponent=2.22)
    h=merge(h,g.shape((0,.094,.031),(.222,.167,.200),exponent=2.73),.061)
    h=merge(h,g.shape((0,.004,.102),(.163,.093,.141),exponent=2.75),.049)
    h=merge(h,g.shape((0,.158,.131),(.155,.143,.108),exponent=2.38),.049)
    # The jaw remains one volume with the temples and nose. Subtract the
    # sockets and mouth line before laying the lids and lips over them.
    for side in [-1,1]:
        ear=g.shape((side*.241,.235,-.017),(.046,.077,.058),tilt=side*.22)
        h=merge(h,ear,.025)
        concha=g.shape((side*.262,.239,.029),(.020,.039,.019),tilt=side*.21)
        h=np.maximum(h,-concha)
        cheek=g.shape((side*.139,.208,.127),(.092,.096,.113),tilt=side*-.17)
        h=merge(h,cheek,.041)
        eye=g.shape((side*.096,.315,.235),(.061,.026,.045),tilt=side*.12)
        h=np.maximum(h,-eye)
        brow_ridge=g.shape((side*.093,.350,.189),(.112,.043,.068),tilt=side*.20)
        h=merge(h,brow_ridge,.032)
        lower_lid=g.shape((side*.099,.294,.212),(.062,.015,.031),tilt=side*.13)
        h=merge(h,lower_lid,.013)
    nose_bridge=g.shape((.0,.255,.218),(.060,.101,.067),tilt=-.048,exponent=2.23)
    tip=g.shape((-.006,.213,.254),(.067,.049,.067),exponent=2.15)
    nose=merge(nose_bridge,tip,.027)
    h=merge(h,nose,.029)
    for side in [-1,1]:
        nostril=g.shape((side*.032,.193,.279),(.017,.013,.025),tilt=side*.1)
        h=np.maximum(h,-nostril)
    lip_coords=(x,y+.019*np.clip((x/.125)**2,0,1),z)
    mouth=form(lip_coords,(0,.111,.244),(.109,.008,.030),exponent=2.5)
    h=np.maximum(h,-mouth)
    top_lip=form(lip_coords,(0,.122,.223),(.103,.014,.030),exponent=2.4)
    lower_lip=form(lip_coords,(0,.100,.224),(.096,.014,.031),exponent=2.2)
    h=merge(merge(h,top_lip,.014),lower_lip,.016)
    # Scalp volume with ridges that converge from the hairline to the nape.
    hairfield=g.shape((0,.426,-.039),(.247,.192,.235),exponent=2.22)
    angle=np.arctan2(x,z+.08)
    strand_wave=13*angle+17*y+5*z+1.3*np.sin(8*y-9*z)
    locks=np.sin(strand_wave)+.24*np.sin(strand_wave*2.5)
    hairfield+=.011*locks*smooth(.131,.220,np.sqrt(x*x+(z+.039)**2))
    hairline=.381+.045*np.exp(-(x/.216)**2)+.08*smooth(.03,.19,z)-.068*smooth(.04,.22,-z)
    hairline+=.009*np.sin(9*angle)+.005*np.sin(21*angle)
    hairfield=np.maximum(hairfield,hairline-y)
    for cx,cy,cz,sweep in [(-.16,.507,.014,.13),(-.08,.553,.011,-.25),(.021,.566,-.016,-.32),
                           (.115,.519,-.025,-.39),(.163,.481,-.085,-.51)]:
        swept=(x-sweep*(z-cz),y+.24*(z+.048)**2,z)
        lock=form(swept,(cx,cy,cz),(.067,.074,.196),tilt=-.22,exponent=2.16)
        lock=np.maximum(lock,hairline-y-.009)
        hairfield=merge(hairfield,lock,.020)
    h=merge(h,hairfield,.016)
    vertices,triangles=g.surface(h)
    x,y,z=vertices.T
    rows=[(-.11,128),(-.01,112),(.065,101),(.115,91),(.20,77),(.319,61),(.365,53),(.47,34),(.615,7)]
    width=[[-.16,.10,.26,.47,.64],[155,163,161,168,157]]
    sample=study.sample(x,y,z,rows,width,[399,1127])
    luminance=sample@np.array([.25,.63,.12])
    skin=np.tile(color('756650'),(len(x),1))
    skin+=(luminance-.35)[:,None]*[.48,.43,.34]
    skin+=(sample[:,0]-sample[:,2])[:,None]*[.10,.07,.01]
    skin+=.025*(np.sin(x*64)*np.sin(z*71)*np.cos(y*70))[:,None]
    warm=np.exp(-((abs(x)-.134)/.065)**2-((y-.217)/.063)**2)*smooth(.08,.24,z)
    skin+=warm[:,None]*[.075,.023,-.014]
    facial_planes=smooth(.13,.20,z)*smooth(-.04,.06,y)*(1-smooth(.46,.55,y))
    portrait_sample=np.clip(sample*[1.12,1.14,1.04]+[.027,.032,.028],0,1)
    skin=skin*(1-.46*facial_planes[:,None])+portrait_sample*.46*facial_planes[:,None]
    angle=np.arctan2(x,z+.08)
    hairline=.381+.045*np.exp(-(x/.216)**2)+.08*smooth(.03,.19,z)-.068*smooth(.04,.22,-z)
    hairline+=.009*np.sin(9*angle)+.005*np.sin(21*angle)
    mane=smooth(-.001,.029,y-hairline)
    brow=np.exp(-((y-(.357+.17*(abs(x)-.09)))/.018)**2)*smooth(.026,.074,abs(x))*(1-smooth(.166,.187,abs(x)))*smooth(.185,.246,z)
    mouth=np.exp(-((y+.019*np.clip((x/.125)**2,0,1)-.111)/.006)**2)*(1-smooth(.094,.11,abs(x)))*smooth(.195,.250,z)
    socket=np.exp(-((y-.317)/.029)**2-((abs(x)-.101)/.075)**2)*smooth(.135,.230,z)
    beard=smooth(.028,.070,y)*smooth(.138,.239,z)*(1-smooth(.114,.177,y))
    skin-=socket[:,None]*[.091,.084,.067]
    skin+=beard[:,None]*[-.025,-.029,-.020]
    pigment=skin*(1-mane[:,None])+color('2d2b2a')*mane[:,None]
    pigment*=1-(.67*brow+.37*mouth)[:,None]
    fiber=.027*mane*np.sin(13*angle+17*y+5*z+1.3*np.sin(8*y-9*z))
    pigment+=fiber[:,None]
    scar=np.exp(-((x+.128-(y-.35)*.29)/.008)**2)*smooth(.334,.352,y)*(1-smooth(.399,.429,y))*smooth(.19,.24,z)
    pigment=pigment*(1-.64*scar[:,None])+color('947469')*.64*scar[:,None]
    joints=np.zeros((len(x),45));joints[:,0]=1
    attr=np.column_stack((joints,np.clip(pigment,0,1),.77-.20*mane,np.zeros(len(x)),.98*(1-mane),1-mane,.15*mane,np.zeros((len(x),2))))
    # Geometry-backed eyes and pupils are still stable from an oblique camera.
    pieces=[(vertices,triangles,attr)]
    for side in [-1,1]:
        eye_x=side*.094
        # The iris and pupil share one curved surface. Recessing it behind the
        # upper lid keeps the eye readable without a floating white edge.
        p,f=oval_mesh((eye_x,.314,.218),(.046,.013,.034),step)
        iris_radius=np.hypot(p[:,0]-eye_x+side*.003,(p[:,1]-.314)*.91)
        iris=(1-smooth(.011,.017,iris_radius))*smooth(.235,.248,p[:,2])
        pupil=(1-smooth(.0045,.008,iris_radius))*iris
        a=np.zeros((len(p),55))
        a[:,0]=1
        a[:,45:48]=color('6e604e')*(1-iris[:,None])+color('987647')*iris[:,None]
        a[:,45:48]=a[:,45:48]*(1-pupil[:,None])+color('1a1715')*pupil[:,None]
        a[:,48]=.39+.09*(1-iris)
        pieces.append((p,f,a))
    points, faces, attributes=[],[],[]
    offset=0
    for p,f,a in pieces:
        points.append(p); faces.append(f+offset); attributes.append(a); offset+=len(p)
    return np.vstack(points),np.vstack(faces),np.vstack(attributes)


def oval_mesh(center,radii,step):
    columns,rows=(41,23) if step<.01 else (27,17)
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
