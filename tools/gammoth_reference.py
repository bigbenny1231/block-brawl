"""Fit Gammoth's anatomy and UVs to the turnaround used for his current design."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_fill_holes, distance_transform_edt, label

ART = Path('art/v14')

# Neutral joints used to sculpt the unposed anatomy. The second pass maps
# each body region to the retargeted skeleton before building new palms.
MAQUETTE = {
    'hips': 1.197, 'spine': 1.66026, 'neck': 2.300, 'full': True, 'skin': None,
    'height': 2.9, 'shoulder': 1.959, 'elbow': 1.43484, 'wrist': 1.00428,
    'knee': .5815, 'ankle': .16296, 'armX': .7654, 'legX': .3051,
    'grip': [0, -.13104, 0], 'armSplay': .31,
}


def groups(a):
    return np.column_stack((a[:,:3].sum(1),a[:,3:6].sum(1),a[:,6:9].sum(1),
        a[:,9:12].sum(1),a[:,12:15].sum(1)))


def morph(mesh, r):
    p,f,a=mesh
    px,py,pz=p.T
    d=groups(a)
    old=MAQUETTE
    axis=np.sign(px)
    y=np.interp(py,[0,.65,.92,1.197,1.329,1.62,1.86,2.06,2.20,2.37,2.44],
        [0,.92,1.27,r['hips']+.02,1.734,1.910,2.105,2.238,2.355,r['neck']+.041,r['neck']+.064])
    x=px*np.interp(py,[0,1.09,1.28,1.64,2.02,2.23,2.43],[.79,.77,.78,.79,.76,.83,.87])
    z=pz*np.interp(py,[0,1.10,1.46,1.8,2.18,2.41],[.79,.76,.79,.77,.75,.86])
    xyz=np.column_stack((x,y,z))*d[:,0,None]

    arm_baseline=old['armX']+(old['shoulder']-py)*np.sin(old['armSplay'])
    arm_y=np.interp(py,[.70,old['wrist'],old['elbow'],old['shoulder'],2.181],
        [r['wrist']-.25,r['wrist'],r['elbow'],r['shoulder'],r['shoulder']+.16])
    arm_center=r['armX']+(r['shoulder']-arm_y)*np.sin(r['armSplay'])
    arm_x=axis*arm_center+(px-axis*arm_baseline)*np.interp(py,[.83,1.05,1.46,1.85,2.19],[.79,.78,.78,.74,.72])
    arm_z=pz*np.interp(py,[.83,1.25,1.48,1.91,2.20],[.80,.80,.74,.73,.77])
    xyz+=np.column_stack((arm_x,arm_y,arm_z))*(d[:,1]+d[:,2])[:,None]

    leg_y=np.interp(py,[0,old['ankle'],.39,old['knee'],.805,1.05,old['hips'],1.36],
        [0,r['ankle'],.520,r['knee'],1.101,1.310,r['hips']+.02,1.68])
    leg_x=axis*r['legX']+(px-axis*old['legX'])*np.interp(py,[0,.16,.48,.70,1.09,1.37],[.76,.77,.73,.71,.73,.81])
    leg_z=pz*np.interp(py,[0,.16,.48,.70,1.08,1.37],[.83,.81,.82,.79,.77,.80])
    xyz+=np.column_stack((leg_x,leg_y,leg_z))*(d[:,3]+d[:,4])[:,None]
    # Move the outer deltoid crest below the trapezius while preserving the
    # shoulder pivot and giving the upper arm a gentler transition into the neck.
    outer=np.clip((abs(px)-.43)/.46,0,1)
    crest=np.exp(-((py-1.990)/.235)**2)
    xyz[:,1]-=.079*outer*crest
    return xyz,f,a


def uv(x, py, strength):
    return np.column_stack(((399+x)/1536,(1126-x)/1536,1-py/1024,strength))


def body_uv(mesh,r):
    v,_,a=mesh
    x,y,_=v.T
    region=groups(a)
    arm=region[:,1]+region[:,2]+a[:,15:45].sum(1)
    leg=region[:,3]+region[:,4]
    core=region[:,0]
    py0=np.interp(y,[0,.38,.82,1.10,1.47,1.74,1.89,2.06,2.24,2.42,2.50],
        [987,830,655,600,490,347,297,244,179,119,102])
    px0=x*np.interp(y,[0,.43,.88,1.31,1.62,1.84,2.24,2.48],[318,319,317,296,289,266,276,260])
    py1=np.interp(y,[.90,1.11,r['wrist'],r['elbow'],r['shoulder'],r['shoulder']+.17],
        [611,562,448,335,192,155])
    arm_axis=r['armX']+(r['shoulder']-y)*np.sin(r['armSplay'])
    arm_px=np.sign(x)*np.interp(py1,[140,191,270,338,445,555,611],[144,155,176,197,238,251,250])
    arm_px+=(x-np.sign(x)*arm_axis)*np.interp(y,[.92,1.35,1.76,2.18],[336,324,311,300])
    py2=np.interp(y,[0,.163,.52,r['knee'],1.10,1.31,1.474,1.69],
        [987,906,750,654,603,535,470,370])
    leg_center=np.interp(y,[0,.16,.42,.68,.88,1.11,1.34,1.65],[118,109,96,82,79,75,68,59])
    leg_px=np.sign(x)*leg_center+(x-np.sign(x)*r['legX'])*np.interp(y,[0,.4,.9,1.3],[307,317,324,285])
    px=core*px0+arm*arm_px+leg*leg_px
    py=core*py0+arm*py1+leg*py2
    sewn=a[:,50]<.19
    strength=np.where(sewn,0,.40+.31*a[:,51])
    return uv(px,py,strength)


def head_uv(mesh):
    p,f,a=mesh
    x,y,_=p.T
    pixels=np.interp(y,[-.11,-.01,.065,.115,.20,.319,.365,.47,.615],
        [128,112,101,91,77,61,53,34,7])
    width=np.interp(y,[-.16,.10,.26,.47,.64],[155,163,161,168,157])
    # The sculpt owns eye, lip and hair detail. Project a less dominant layer
    # onto the complexion, avoiding a second set of eyes and mouth contours.
    strength=.33*a[:,51]*np.clip((abs(x)-.10)/.13,0,1)
    return (p*[.91,.91,.92],f,a),uv(x*width,pixels,strength)


def finish_atlas(input_path):
    pixels=np.asarray(Image.open(input_path).convert('RGB'))
    rgb=pixels.astype(np.float32)/255
    # Neutral background is below the character's chroma throughout the
    # turnaround. Retain only the main contiguous silhouette in each view.
    chroma=np.ptp(rgb,axis=2)
    exposed=np.max(rgb,axis=2)
    alpha=np.zeros(pixels.shape[:2])
    for lower,upper in [(0,768),(768,1536)]:
        visible=(chroma[:,lower:upper]>.042)|(exposed[:,lower:upper]>.247)
        blobs,n=label(binary_closing(visible,iterations=3))
        if n==0:
            raise ValueError('Could not isolate the study silhouette')
        freq=np.bincount(blobs.ravel())
        freq[0]=0
        solid=binary_fill_holes(blobs==np.argmax(freq))
        alpha[:,lower:upper]=np.clip((distance_transform_edt(solid)-1)/5,0,1)
    atlas=np.dstack((pixels,np.round(alpha*255).astype('u1')))
    Image.fromarray(atlas,'RGBA').save(ART/'gammoth-finish.webp',quality=94,method=6)
