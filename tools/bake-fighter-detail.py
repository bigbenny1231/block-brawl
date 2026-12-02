"""Bake fitted, articulated hands and surface masks onto the fighter sculpts.

Run from the repository root with NumPy, SciPy, scikit-image and Pillow installed.
The source sculptures are the neutral A-pose meshes. Their loaded joint positions
come from the same JavaScript rig that runs in the game.
"""
import gzip
import json
import math
import struct
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

ART = Path('art/v14')


def smooth(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def srgb(hex_value):
    return np.array([int(hex_value[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def read_models(path):
    raw = gzip.decompress(path.read_bytes())
    if raw[:4] != b'BBA1':
        raise ValueError('Expected the neutral BBA1 sculpts')
    offset = 5

    def take(kind, count, width):
        nonlocal offset
        result = np.frombuffer(raw, kind, count * width, offset).reshape(count, width)
        offset += result.nbytes
        return result

    for _ in range(raw[4]):
        length = raw[offset]
        offset += 1
        name = raw[offset:offset + length].decode()
        offset += length
        vertices, triangles, *box = struct.unpack_from('<HHffffff', raw, offset)
        offset += 28
        point = take('<u2', vertices, 3) * np.array(box[3:]) / 65535 + box[:3]
        index = take('u1', vertices, 4)
        weight = take('u1', vertices, 4)
        pigment = take('u1', vertices, 3) / 255
        surface = take('u1', vertices, 3) / 255
        faces = take('<u2', triangles, 3).astype(np.int32)
        joints = np.zeros((vertices, 45), dtype=np.float32)
        np.add.at(joints, (np.arange(vertices)[:, None], index), weight / 255)
        yield name, point, faces, joints, pigment, surface
    if offset != len(raw):
        raise ValueError('Truncated sculpture data')


def components(faces, vertices):
    starts = faces.ravel()
    ends = faces[:, [1, 2, 0]].ravel()
    graph = coo_matrix((np.ones(len(starts)), (starts, ends)), shape=(vertices, vertices)).tocsr()
    return connected_components(graph, directed=False)[1]


def surface_mask(name, r, xyz, faces, joints, paint, surface):
    # Keep original color and dye maps. This mask adds material identity and
    # the loose fraction of the separate coat panels.
    x, y, z = xyz.T
    cloth = surface[:, 0]
    skin = np.zeros(len(x))
    if name == 'gammoth':
        skin = smooth(.035, .13, paint[:, 1] - paint[:, 0])
    elif name == 'rivet-head':
        skin = smooth(.07, .22, paint[:, 0] - paint[:, 2])
    elif r.get('skin') or name in {'blockjack','bristle','malgore','pipper','bolt','rattle','gogo','rivet'}:
        skin = smooth(.12, .30, paint[:, 0] - paint[:, 2]) * smooth(.20,.43,paint[:, 1])
        skin *= smooth(.69, .57, cloth) if name == 'rivet' else 1
    metal = smooth(.16, .42, surface[:, 1])
    if name in {'ironclad','rattle','fizz'}:
        metal = np.maximum(metal, .45)
    rubber = smooth(.12, .26, cloth) * (1 - smooth(.59, .77, cloth)) * (1 - skin)
    freedom = np.zeros(len(x))
    if name in {'rivet','mira','voidwalker','mystery','jinu','romance'}:
        label = components(faces, len(x))
        for group in np.flatnonzero(np.bincount(label) == 425):
            part = label == group
            top, hem = y[part].max(), y[part].min()
            if top - hem > .1:
                freedom[part] = smooth(0, .91, (top - y[part]) / (top - hem))
    return np.column_stack((skin, rubber, metal, freedom))


def clip_surface(point, faces, attributes, signed):
    """Remove the distal shell section and preserve an interpolated wrist border."""
    keep = signed >= 0
    enabled = keep[faces]
    complete = faces[np.all(enabled, axis=1)].tolist()
    seam, fresh, attr = {}, [], []
    for face in faces[np.any(enabled, axis=1) & ~np.all(enabled, axis=1)]:
        polygon = []
        for a, b in zip(face, np.roll(face, -1)):
            if keep[a]:
                polygon.append(a)
            if keep[a] == keep[b]:
                continue
            key = (min(a,b), max(a,b))
            if key not in seam:
                factor = signed[a] / (signed[a] - signed[b])
                seam[key] = len(point) + len(fresh)
                fresh.append(point[a] + factor * (point[b] - point[a]))
                attr.append(attributes[a] + factor * (attributes[b] - attributes[a]))
            polygon.append(seam[key])
        for i in range(1, len(polygon)-1):
            complete.append((polygon[0], polygon[i], polygon[i+1]))
    if not fresh:
        raise ValueError('Wrist section failed to intersect the body shell')
    full_points = np.vstack((point, fresh))
    full_data = np.vstack((attributes, attr))
    remap, flat = np.unique(np.array(complete), return_inverse=True)
    ring = np.searchsorted(remap, np.arange(len(point), len(full_points)))
    return full_points[remap], flat.reshape(-1, 3), full_data[remap], np.array(fresh), np.array(attr), ring


def taper(position, start, end, r0, r1):
    direction = end - start
    relative = [position[axis] - start[axis] for axis in range(3)]
    along = np.clip(sum(relative[i] * direction[i] for i in range(3)) / np.dot(direction, direction), 0, 1)
    distance = np.sqrt(sum((relative[i] - along * direction[i]) ** 2 for i in range(3)))
    return distance - (r0 + (r1 - r0) * along)


def ellipsoid(position, center, radii, power=2.0):
    return ((sum(np.abs((position[i] - center[i]) / radii[i]) ** power for i in range(3))) ** (1 / power) - 1) * min(radii)


def union(first, second, radius):
    overlap = np.maximum(radius - np.abs(first - second), 0) / radius
    return np.minimum(first, second) - overlap ** 2 * radius * .25


def bind_transform(r, side):
    angle = r['armSplay'] * side
    cosine, sine = math.cos(angle), math.sin(angle)
    rotation = np.array([[cosine,-sine,0],[sine,cosine,0],[0,0,1]])
    pivot = np.array((side * r['armX'], r['shoulder'], 0.0))
    pivot += rotation @ np.array((0.0, r['wrist'] - r['shoulder'], 0.0))
    return pivot, rotation

def build_hand(name, r, side, border, color):
    """Resolve fingers, palm, wrist and opposable thumb on a smooth surface."""
    height = r['height']
    bare = name in {'gammoth','abby','mira','rumi','zoey','mystery','romance','baby-saja'}
    armoured = name in {'ironclad','bristle','malgore','gwi-ma','brimshell','rattle'}
    palm_color = color.copy()
    if name == 'gammoth':
        palm_color = srgb('659642')
    elif bare and r['skin']:
        palm_color = srgb(r['skin'].lstrip('#')) * .93 + color * .07
    elif name in {'bolt','pipper'}:
        palm_color = srgb('eae7dd')
    elif name == 'rivet':
        palm_color = srgb('31323b')

    center = np.median(border[:, [0, 2]], axis=0)
    center *= .45
    rim = np.quantile(np.abs(border[:, [0, 2]] - center), .91, axis=0)
    rim = np.clip(rim, height * .014, height * .063)
    wrist, wrist_depth = rim
    broad = 1.18 if name in {'gammoth','ironclad','brimshell','bristle'} else 1.08
    width = min(height * .066, max(wrist * broad, height * .026))
    length = min(height * .065, max(abs(r['grip'][1]) * .96, width * 1.25))
    depth = max(width * .48, wrist_depth * .85)
    cut = border[:, 1].mean()
    shift = np.array([center[0], cut, center[1]])
    hand = []
    for i, (x, y_offset, extension, size) in enumerate(zip(
            [-.61,-.18,.25,.64], [.01,-.05,-.00,.09], [.92,1.0,.89,.72], [1.0,1.06,.97,.81])):
        y = -length * (.87 - y_offset)
        base = np.array([x*width, y, depth*.09])
        end = base + np.array([width*(i-1.3)*.093, -length * extension * .89, depth*.21])
        control = np.stack((base, base + .42 * (end-base), base + .72 * (end-base), end))
        hand.append((control, width * .211 * size))
    thumb = np.array([[-.64*width,-.27*length,depth*.09],[-1.10*width,-.52*length,depth*.37],
                      [-1.24*width,-.77*length,depth*.51],[-1.23*width,-1.01*length,depth*.59]])
    hand.append((thumb, width*.252))

    # The upper cuff continues inside the retained forearm. The lengthwise
    # contours follow the measured wrist when the character uses a thin sleeve.
    step = width * .068
    low = np.array([-1.62*width,-length*2.16,-depth*1.79])
    high = np.array([1.34*width, length*.28,depth*1.86])
    shape = np.ceil((high-low) / step).astype(int) + 1
    corner = np.indices(shape,dtype=np.float32)
    axes = low[:,None,None,None] + corner*step
    palm = ellipsoid(axes, np.array([0,-length*.47,0]), np.array([width,length*.62,depth]),2.32)
    cuff = ellipsoid(axes, np.array([0,length*.052,0]), np.array([wrist*1.018,length*.167,wrist_depth*1.005]),2.14)
    palm = union(palm,cuff,width*.29)
    for control,radius in hand:
        for i, (scale_a,scale_b) in enumerate(zip([1.,.90,.76],[.90,.76,.64])):
            part = taper(axes,control[i],control[i+1],radius*scale_a,radius*scale_b)
            palm = union(palm,part,width*(.13 if i==0 else .070))
    vertices,faces = marching_cubes(palm.astype(np.float32),0,spacing=(step,)*3,allow_degenerate=False)[:2]
    vertices += low
    faces = faces[:,[0,2,1]].astype(np.int32)
    if side < 0:
        faces = faces[:,[0,2,1]]
    joints = np.zeros((len(vertices),45))
    wrist_index = 5 if side < 0 else 8
    joints[:,wrist_index] = 1
    start_index = 15 if side < 0 else 30
    attrs = []
    for digit,(control,radius) in enumerate(hand):
        distance,along = [],[]
        for i in range(3):
            a,b=control[i:i+2]
            diff=b-a
            fraction=np.clip(((vertices-a) @ diff)/np.dot(diff,diff),0,1)
            distance.append(np.linalg.norm(vertices-a-fraction[:,None]*diff,axis=1)/radius)
            along.append(i+fraction)
        attrs.append((np.array(distance).T,np.array(along).T))
    distance = np.column_stack([a[0].min(axis=1) for a in attrs])
    nearest = np.argmin(distance,axis=1)
    paint = np.repeat(palm_color[None,:],len(vertices),axis=0)
    settings = np.repeat(np.array([[.53 if bare else .62,.0 if bare else .075,.04 if bare else .48]]),len(vertices),axis=0)
    surface = np.repeat(np.array([[float(bare),float(not bare),.78 if armoured else .02,0.0]]),len(vertices),axis=0)
    top = smooth(-length*.18,length*.059,vertices[:,1])
    paint = paint * (1-top[:,None]) + color*top[:,None]
    if not bare:
        fold = np.exp(-((vertices[:,1]+length*.205)/(length*.035))**2)
        paint *= 1.0 - fold[:,None]*.16
        settings[:,0] *= 1.0 - fold*.12
    for digit,(control,radius) in enumerate(hand):
        enabled = nearest == digit
        distances,progress=attrs[digit]
        t = progress[np.arange(len(vertices)),np.argmin(distances,axis=1)]
        base = control[0]
        direction = control[1] - base
        travel = (vertices-base) @ (direction/np.linalg.norm(direction))
        attach = enabled * smooth(-radius*.37,radius*.88,travel)
        second = smooth(.81,1.23,t)
        third = smooth(1.81,2.23,t)
        for i, amount in enumerate([attach*(1-second),attach*second*(1-third),attach*third]):
            joints[:,start_index+digit*3+i] = amount
            joints[:,wrist_index] -= amount
        ridge = np.exp(-((t-1.06)/.10)**2)+np.exp(-((t-2.11)/.105)**2)
        ridge *= attach*smooth(.10,.72,(vertices[:,2]-base[2])/radius)
        paint -= paint * (.075+(.027 if bare else 0)) * ridge[:,None]
        rear = (control[-1,2]-vertices[:,2])/radius
        nail = enabled * smooth(2.27,2.52,t) * smooth(.40,.73,rear)
        if bare:
            pale = palm_color*.62+srgb('e2ceb4')*.39
            paint = paint*(1-nail[:,None]*.72)+pale*nail[:,None]*.72
            settings[:,0] -= .21*nail
        elif armoured:
            plate = enabled * (1-smooth(.37,1.03,abs(t-.62))) * smooth(.34,.71,(vertices[:,2]-base[2])/radius)
            paint += (srgb('a4896c')-palm_color)*plate[:,None]*.38
            settings[:,1] += .22*plate

    # Inspect the emitted orientation against the closed volume sign.
    tri = vertices[faces]
    sign = np.einsum('ij,ij->i',tri[:,0],np.cross(tri[:,1],tri[:,2])).sum()
    desired = 1 if side > 0 else -1
    if sign * desired < 0:
        faces = faces[:,[0,2,1]]
    pivot,rotation = bind_transform(r,side)
    local = vertices + shift
    local[:,0] *= side
    mesh = local @ rotation.T + pivot
    rig_points = np.array([control[:3]+shift for control,_ in hand])
    rig_points[:,:,0] *= side
    return mesh,faces,np.column_stack((joints,paint,settings,surface)),np.round(rig_points,6).tolist()


def stitch_wrist(positions, upper, lower, pivot, rotation):
    # Traverse both loops in the same angular order. Each edge from either
    # ring is used once, so the cuff remains smooth across the weld.
    def outline(indices):
        local = (positions[indices]-pivot) @ rotation
        coordinates = local[:, [0,2]] - local[:,[0,2]].mean(0)
        angle = (np.arctan2(coordinates[:,1],coordinates[:,0])+math.pi) % math.tau
        order = np.argsort(angle)
        return indices[order],angle[order]
    a, aa = outline(upper)
    b, ba = outline(lower)
    i,j = 0,0
    triangles=[]
    while i < len(a) or j < len(b):
        next_a = aa[i+1] if i+1 < len(a) else aa[0]+math.tau if i < len(a) else math.inf
        next_b = ba[j+1] if j+1 < len(b) else ba[0]+math.tau if j < len(b) else math.inf
        if next_a <= next_b:
            triangles.append((a[i%len(a)],b[j%len(b)],a[(i+1)%len(a)]))
            i+=1
        else:
            triangles.append((a[i%len(a)],b[j%len(b)],b[(j+1)%len(b)]))
            j+=1
    indices=np.array(triangles)
    face=positions[indices]
    normals=np.cross(face[:,1]-face[:,0],face[:,2]-face[:,0])
    radial=(face.mean(1)-pivot) @ rotation
    radial[:,1]=0
    outward=np.einsum('ij,ij->i',normals,radial @ rotation.T)
    inward=outward<0
    indices[inward]=indices[inward][:,[0,2,1]]
    return indices


def install_hand(name, r, side, mesh):
    point,faces,attributes = mesh
    pivot,rotation = bind_transform(r,side)
    region = (point-pivot) @ rotation
    region[:,0] *= side
    own = attributes[:,3:6].sum(1) if side < 0 else attributes[:,6:9].sum(1)
    cut = r['height']*.008
    signed = np.maximum.reduce([region[:,1]-cut,(.56-own)*r['height']*.28,
                               np.abs(region[:,0])-r['height']*.163])
    point,faces,attributes,border,seam,upper = clip_surface(point,faces,attributes,signed)
    local = (border-pivot) @ rotation
    local[:,0] *= side
    seam_locations = np.abs(local[:,1]-cut) < .005
    if np.count_nonzero(seam_locations) < 10:
        raise ValueError(f'Cannot fit wrist of {name} at side {side}')
    color=np.median(seam[seam_locations,45:48],axis=0)
    hand_point,hand_face,hand_attr,landmarks = build_hand(name,r,side,local[seam_locations],color)
    if not np.all(seam_locations):
        return (np.vstack((point,hand_point)),np.vstack((faces,hand_face+len(point))),np.vstack((attributes,hand_attr))),landmarks

    step_down=r['height']*.016
    hand_plane=cut-step_down-((hand_point-pivot) @ rotation)[:,1]
    hand_point,hand_face,hand_attr,_,_,lower=clip_surface(hand_point,hand_face,hand_attr,hand_plane)
    combined=np.vstack((point,hand_point))
    cuff=stitch_wrist(combined,upper,lower+len(point),pivot,rotation)
    return (combined,np.vstack((faces,hand_face+len(point),cuff)),np.vstack((attributes,hand_attr))),landmarks


def refine_silhouette(name, r, point, weights, pigment):
    x,y,z=point.T
    h, shoulder, span = r.get('height',1),r.get('shoulder',0),r.get('armX',1)
    artwork=point.copy()
    paint=pigment.copy()
    if name=='gammoth':
        arm=(weights[:,3]+weights[:,6])
        crest=smooth(shoulder-.157*h,shoulder+.039*h,y)
        outside=smooth(span*.46,span*1.18,abs(x))
        artwork[:,1]-=arm*outside*crest*h*.052
        artwork[:,0]-=np.sign(x)*arm*crest*h*.022
        torso=smooth(.37,.74,weights[:,1]+weights[:,2])
        chest=smooth(.065*h,.170*h,z)*torso
        line=(y-shoulder+.106*h)/(.015*h) - abs(x)/span*.74
        crease=np.exp(-line**2)*smooth(span*.11,span*.29,abs(x))*(1-smooth(span*.70,span*1.04,abs(x)))
        center=np.exp(-(x/(span*.14))**2-((y-shoulder+ .082*h)/(.105*h))**2)
        serration=(.5+.5*np.sin(32*(y-.085*abs(x))/h))**3
        lower=smooth(shoulder-.40*h,shoulder-.21*h,y)*(1-smooth(shoulder-.195*h,shoulder-.115*h,y))
        sculpt=(crease*.011+center*.008+serration*lower*.0045)*chest
        artwork[:,2] -= h*sculpt
        shorts = smooth(r['hips']-.16*h,r['hips']-.025*h,y) * (1-smooth(r['hips']+.034*h,r['hips']+.071*h,y))
        violet = smooth(.045,.105,paint[:,2]-paint[:,1])
        artwork[:,0] -= np.sign(x)*h*.015*outside*shorts*violet
        paint *= (1-sculpt[:,None]*6.3)
    if name in {'rivet','rumi','mira','zoey','jinu','abby','mystery','romance','baby-saja'}:
        arm=(weights[:,3]+weights[:,6])
        cap=arm*smooth(shoulder-h*.105,shoulder+.042*h,y)*smooth(span*.70,span*1.29,abs(x))
        artwork[:,0] -= np.sign(x)*h*.012*cap
        artwork[:,1] -= h*.018*cap
    return artwork,paint


def project_front(xy, vertices, triangles, data):
    p=vertices[triangles]
    x,y=xy
    valid=(p[:,:,0].min(1)<=x)&(p[:,:,0].max(1)>=x)&(p[:,:,1].min(1)<=y)&(p[:,:,1].max(1)>=y)
    face=triangles[valid]
    p=p[valid]
    if not len(p): return None
    v0,v1=(p[:,1,:2]-p[:,0,:2]),(p[:,2,:2]-p[:,0,:2])
    target=xy-p[:,0,:2]
    det=v0[:,0]*v1[:,1]-v0[:,1]*v1[:,0]
    usable=abs(det)>1e-8
    det=np.where(usable,det,1.0)
    u=(target[:,0]*v1[:,1]-target[:,1]*v1[:,0])/det
    v=(v0[:,0]*target[:,1]-v0[:,1]*target[:,0])/det
    inside=usable&(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001)
    if not np.any(inside):return None
    bary=np.column_stack((1-u-v,u,v))
    depth=np.where(inside,(p[:,:,2]*bary).sum(1),-np.inf)
    i=np.argmax(depth)
    return np.array([x,y,depth[i]]),(data[face[i]]*bary[i,:,None]).sum(0)


def tailor(name,r,mesh):
    if not r.get('full'): return mesh
    vertices, triangles, data = mesh
    if name in {'gammoth','rattle','webline','venomaw','pipper','bolt','gogo'}: return mesh
    shoulder,hips,span,h=(r[k] for k in ('shoulder','hips','armX','height'))
    gap=shoulder-hips
    clothes=name in {'rivet','rumi','mira','zoey','jinu','abby','mystery','romance','baby-saja','blockjack','voidwalker'}
    hue = {'rivet':'b7bec6','rumi':'eab448','mira':'dabee9','zoey':'f4cd81','jinu':'c3cddd','abby':'afc4cd',
           'mystery':'c6a8eb','romance':'e4a2ab','baby-saja':'b3ada0','bristle':'d8a07a','blockjack':'b5c6d1',
           'voidwalker':'8f8a9e','gwi-ma':'ef997c','malgore':'cd9671'}.get(name,'b0a5a0')
    trim=srgb(hue)
    ridge = [(.39,.79),(.30,.69),(.28,.55),(.11,.36)] if clothes else [(.68,.64),(.54,.53),(.31,.45),(.09,.43)]
    hardware=[]
    for side in [-1,1]:
        hardware.append(([(side*x,y) for x,y in ridge],h*(.0028 if clothes else .0045),trim,.29 if clothes else .62))
        if name=='rivet':
            hardware.append(([(side*.495,.63),(side*.518,.57),(side*.536,.44)],h*.0022,trim*.59,.44))
    if name=='rivet':
        for y in [.23,.32,.41,.50,.59,.68,.77]:
            hardware.append(([(.034,y),(.084,y+.024)],h*.0032,trim*.86,.60))
    if not clothes:
        hardware.append(([(-.35,.24),(-.14,.22),(0,.21),(.14,.22),(.35,.24)],h*.0048,trim*.69,.53))
    fitted_vertices,fitted_faces,fitted_data=[],[],[]
    visible=triangles[(vertices[triangles,2].max(axis=1)>.05*h)&(vertices[triangles,1].max(axis=1)>hips)]
    for path,width,color,metal in hardware:
        line=np.array(path)*[span,gap]+[0,hips]
        samples=[]
        for a,b in zip(line,line[1:]):
            samples.extend(np.linspace(a,b,1+max(2,int(np.linalg.norm(b-a)/(h*.013))))[:-1])
        samples.append(line[-1])
        previous = None
        for i,position in enumerate(samples):
            direction=samples[min(i+1,len(samples)-1)]-samples[max(0,i-1)]
            cross=np.array((-direction[1],direction[0]))/np.linalg.norm(direction)
            section=[project_front(position+cross*width*side,vertices,visible,data) for side in [-1,0,1]]
            if any(hit is None for hit in section):
                previous=None
                continue
            ring=len(fitted_vertices)
            for j,(point,attr) in enumerate(section):
                point[2]+=h*(.0032 if j==1 else .0014)
                attr[45:48]=color*(1 if j==1 else .73)
                attr[48:51]=[.45,metal,.45]
                attr[51:55]=[0,0,.6,0]
                fitted_vertices.append(point)
                fitted_data.append(attr)
            if previous is not None:
                for j in range(2):
                    fitted_faces.extend(((previous+j,ring+j,ring+j+1),(previous+j,ring+j+1,previous+j+1)))
            previous=ring
    if not fitted_faces:return mesh
    return np.vstack((vertices,fitted_vertices)),np.vstack((triangles,np.array(fitted_faces)+len(vertices))),np.vstack((data,fitted_data))

def pack(name, mesh):
    point, faces, a = mesh
    joints, pigment, settings, surface = a[:,:45],a[:,45:48],a[:,48:51],a[:,51:55]
    lo = point.min(axis=0)
    span = np.maximum(point.max(axis=0)-lo,.001)
    position = np.round((point-lo)*65535/span).astype('<u2')
    top = np.argsort(-joints,axis=1)[:,:4]
    weight = np.take_along_axis(joints,top,axis=1)
    if np.any(weight.sum(1) < .01):
        raise ValueError(f'Unweighted vertex in {name}')
    blend = np.round(weight*255/weight.sum(axis=1,keepdims=True)).astype(np.int16)
    blend[:,0] += 255-blend.sum(axis=1)
    encoded = name.encode()
    if len(point) > 65535:
        raise ValueError(f'{name} has more than 65,535 vertices')
    out = bytearray(struct.pack('<B',len(encoded)) + encoded)
    out += struct.pack('<HIffffff',len(point),len(faces),*lo,*span)
    out += position.tobytes() + top.astype('u1').tobytes() + blend.astype('u1').tobytes()
    for feature in [pigment,settings,surface]:
        out += np.round(np.clip(feature,0,1)*255).astype('u1').tobytes()
    out += faces.astype('<u2').tobytes()
    return bytes(out)


def bake_materials():
    # The four channels contain seamless height fields. Lighting and color are
    # evaluated in the engine, preserving highlights as the fighter moves.
    rng = np.random.default_rng(512)
    size = 256
    y,x = np.indices((size,size))/size
    tau = math.tau
    white = rng.random((size,size))
    fine = (white-gaussian_filter(white,1.35,mode='wrap'))
    blend = gaussian_filter(white,2.7,mode='wrap')-.5
    pores = np.zeros((size,size))
    count = 1200
    for cx,cy in rng.uniform(0,1,(count,2)):
        dx = np.minimum(abs(x-cx),1-abs(x-cx))
        dy = np.minimum(abs(y-cy),1-abs(y-cy))
        patch = np.exp(-(dx**2+dy**2)*8192)
        pores = np.maximum(pores, patch)
    skin = .54 + fine*.23 - pores*.26 + blend*.67
    warp = np.sin(tau*(x*18+y*18)) * .18
    weft = np.sin(tau*y*36)*np.cos(tau*x*36)*.065
    thread = .53 + warp + weft + fine*.22 + blend*.42
    cells = np.cos(tau*(x*21 + .19*np.sin(y*tau*11))) * np.sin(tau*(y*17+.26*np.sin(x*tau*4)))
    leather = .58 + cells*.14 + fine*.16 + blend*.76
    marks = np.sin(tau*(y*28 + x*5))*.057 + np.sin(tau*(y*64+x*8))*.048
    paint = .53 + marks + fine*.17 + blend*.90
    values=np.stack((skin,thread,leather,paint),axis=-1)
    Image.fromarray(np.round(np.clip(values,0,1)*255).astype('u1'),'RGBA').save(ART/'fighter-microfinish.webp',lossless=True,method=6)


def main():
    landmarks=json.loads(subprocess.check_output(['node','tools/fighter-landmarks.mjs']))
    hands={}
    output=[]
    for model in read_models(ART/'fighter-sculpts.bin.gz'):
        name, point, faces, joints, pigment, settings = model
        r=landmarks.get(name,{})
        point,pigment=refine_silhouette(name,r,point,joints,pigment)
        surface=surface_mask(name,r,point,faces,joints,pigment,settings)
        mesh = point, faces, np.column_stack((joints,pigment,settings,surface))
        if r.get('full'):
            hands[name]=[]
            for side in [-1,1]:
                mesh,digits=install_hand(name,r,side,mesh)
                hands[name].append(digits)
            mesh=tailor(name,r,mesh)
        output.append(pack(name,mesh))
        print(f'{name:12} {len(mesh[0]):6d} vertices {len(mesh[1]):7d} triangles',flush=True)
    payload=b'BBA2'+bytes([len(output)])+b''.join(output)
    (ART/'fighter-detail.bin.gz').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
    text='// Generated by tools/bake-fighter-detail.py. Coordinates are wrist-local.\n'
    rows=',\n'.join('  '+json.dumps(key)+': '+json.dumps(value,separators=(',',':')) for key,value in hands.items())
    Path('js/v14/fighter-digits.js').write_text(text+'export const fingerLandmarks = {\n'+rows+'\n};\n')
    bake_materials()


if __name__=='__main__':
    main()
