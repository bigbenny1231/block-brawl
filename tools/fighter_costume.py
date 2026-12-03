"""Fit costume construction and surface treatments in the neutral rig pose."""

import numpy as np


# Each outfit has its own cut and materials, in coordinates measured from the
# pelvis to the neck and from the center to the shoulder joint.
# A cut consists of fitted outlines, seam width, trim pigment and finish.
COSTUMES = {
    'blockjack': ('b59663', .12, [[(-.61,.68),(.13,.41),(.56,.23)], [(-.45,.35),(-.38,.23),(-.18,.25)]]),
    'bristle': ('d49a50', .61, [[(-.77,.71),(-.51,.66),(0,.38),(.51,.66),(.77,.71)], [(-.64,.28),(0,.20),(.64,.28)]]),
    'voidwalker': ('8b65ae', .09, [[(-.51,.81),(-.36,.63),(0,.46),(.36,.63),(.51,.81)], [(-.39,.46),(0,.29),(.35,.45)]]),
    'gogo': ('c79d56', .43, [[(-.55,.76),(-.47,.45),(-.23,.29),(.23,.29),(.47,.45),(.55,.76)], [(-.59,.24),(.58,.24)]]),
    'malgore': ('ce995d', .59, [[(-.81,.64),(-.54,.67),(0,.49),(.54,.67),(.81,.64)], [(-.44,.46),(0,.34),(.44,.46)]]),
    'webline': ('c7445b', .15, [[(-.64,.71),(-.39,.67),(-.25,.56),(0,.47),(.25,.56),(.39,.67),(.64,.71)], [(-.18,.74),(0,.64),(.18,.74)], [(-.17,.43),(0,.35),(.17,.43)]]),
    'rattle': ('a1a487', .21, [[(-.48,.74),(-.33,.51),(0,.33),(.33,.51),(.48,.74)], [(-.42,.24),(0,.19),(.42,.24)]]),
    'ironclad': ('7a776c', .46, [[(-.83,.65),(-.56,.70),(-.18,.67),(0,.58),(.18,.67),(.56,.70),(.83,.65)], [(-.62,.44),(-.12,.43),(0,.36),(.12,.43),(.62,.44)], [(-.52,.25),(.52,.25)]]),
    'venomaw': ('b1a1b6', .02, [[(-.61,.67),(-.33,.62),(0,.47),(.33,.62),(.61,.67)], [(-.47,.45),(-.24,.40),(0,.27),(.24,.40),(.47,.45)]]),
    'rumi': ('e1b661', .47, [[(-.59,.83),(-.41,.63),(-.21,.55),(.32,.42),(.52,.36)], [(-.40,.29),(0,.22),(.42,.27)]]),
    'mira': ('b08ca8', .31, [[(-.59,.75),(-.40,.68),(0,.39),(.44,.63),(.62,.75)], [(-.44,.34),(-.27,.24),(.40,.25)]]),
    'zoey': ('c29963', .32, [[(-.52,.78),(-.35,.51),(0,.42),(.35,.51),(.52,.78)], [(-.45,.34),(0,.30),(.45,.34)]]),
    'jinu': ('8facc4', .39, [[(-.64,.80),(-.41,.56),(-.43,.39),(-.22,.24)], [(.57,.77),(.30,.58),(-.16,.29)]]),
    'abby': ('8ea2ae', .49, [[(-.59,.74),(-.36,.72),(-.14,.52),(.37,.35),(.62,.35)], [(-.41,.29),(0,.21),(.28,.25)]]),
    'mystery': ('b6a7cc', .26, [[(-.52,.77),(-.41,.62),(0,.52),(.41,.62),(.52,.77)], [(-.46,.46),(-.22,.40),(-.16,.27)], [(.46,.46),(.22,.40),(.16,.27)]]),
    'romance': ('c993a4', .44, [[(-.53,.77),(-.34,.59),(0,.42),(.34,.59),(.53,.77)], [(-.27,.30),(0,.22),(.27,.30)]]),
    'baby-saja': ('c3b57f', .16, [[(-.58,.68),(-.39,.52),(.26,.53),(.55,.44)], [(-.33,.46),(-.28,.34),(.25,.32),(.31,.43)]]),
    'gwi-ma': ('912e31', .36, [[(-.69,.70),(-.48,.55),(-.22,.53),(0,.32),(.22,.53),(.48,.55),(.69,.70)], [(-.63,.35),(-.46,.26),(-.34,.29)], [(.63,.35),(.46,.26),(.34,.29)]]),
    'cinderback': ('ba915f', .54, [[(-.72,.65),(-.42,.60),(0,.40),(.42,.60),(.72,.65)], [(-.56,.33),(-.27,.23),(.26,.23),(.56,.33)]]),
    'rivet': ('8fbdc3', .54, [[(-.61,.69),(-.46,.56),(-.42,.41),(-.24,.33)], [(.65,.65),(.52,.58),(.28,.55)], [(-.28,.24),(.32,.23)]]),
    'brimshell': ('9ab1ae', .43, [[(-.59,.68),(-.44,.47),(-.24,.39),(0,.37),(.24,.39),(.44,.47),(.59,.68)], [(-.48,.30),(0,.24),(.48,.30)]]),
    'nebulo': ('d1ad6c', .54, [[(-.66,.71),(-.40,.62),(0,.42),(.40,.62),(.66,.71)], [(-.42,.34),(-.22,.25),(0,.29),(.22,.25),(.42,.34)]]),
}

# Nominal material colors are sRGB. Existing mesh shading is retained as
# modest color variation while the lighting is derived from the normals.
def color(value):
    return np.array([int(value[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def remap(mask, pigment, target, lightness, contrast=.36):
    weight = mask[:, None]
    tint = color(target) + (lightness[:, None] - .48) * contrast
    pigment[:] = pigment * (1 - weight) + np.clip(tint, 0, 1) * weight


def finish(mask, data, roughness, metal=0, skin=0, leather=0, hard=0, dye=1):
    weight = mask[:, None]
    values = np.column_stack([np.broadcast_to(channel, mask.shape)
                              for channel in (roughness, metal, dye, skin, leather, hard)])
    data[:, 48:54] = data[:, 48:54] * (1 - weight) + values * weight


def soften(lo, hi, value):
    t = np.clip((value - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def oval(x, y, cx, cy, sx, sy):
    return np.exp(-((x - cx) / sx)**2 - ((y - cy) / sy)**2)


def rework_surfaces(name, rig, mesh):
    point, triangles, data = mesh
    x, y, z = point.T.copy()
    joints, pigment = data[:, :45], data[:, 45:48]
    light = pigment @ [.25, .60, .15]
    if name == 'rivet-head':
        return mesh
    if not rig.get('full'):
        if name == 'fizz':
            # Dark fissures separating broad moss-covered stone segments.
            angle = np.arctan2(z,x)
            strata = np.abs(np.sin(26*y + .67*np.sin(angle*5) + np.sin(angle*3)))
            fissure = 1 - soften(.06,.31,strata)
            edge = soften(.19,.26,np.maximum(abs(x),abs(z)))
            tint = color('42624a') + (light[:,None]-.39)*.48
            pigment[:] = tint * (1 - fissure[:,None]*.34) + edge[:,None]*[.026,.037,.026]
            data[:,48] = .74 + fissure*.18
            data[:,53] = .67
            point[:,[0,2]] *= (1-.025*fissure)[:,None]
        elif name == 'skiff':
            # A varnished hull over a dark rocker, bound with brass end bands.
            hull = soften(.20,.48,pigment[:,0] - pigment[:,2]+.12)
            lines = np.abs(np.sin(y*31 + np.sin(z*4)*.23))
            seam = (1-soften(.065,.24,lines))*hull
            rim = soften(.49,.66,abs(z))*(1-soften(.73,.83,abs(z)))*hull
            remap(hull,pigment,'805232',light,.49)
            remap(rim,pigment,'936b44',light,.35)
            pigment[:] *= (1-.27*seam)[:,None]
            finish(hull, data,.48,leather=.6,dye=.46)
            finish(rim, data,.39,metal=.44,hard=.67,dye=.38)
        elif name == 'hip-hop':
            shell = soften(.08,.26,pigment[:,0] - pigment[:,1]) * soften(.26,.47,abs(z))
            undercarriage = 1-soften(.30,.44,y)
            remap(shell,pigment,'913e45',light,.49)
            finish(shell,data,.36,metal=.39,hard=.93,dye=1)
            finish(undercarriage,data,.68,metal=.26,hard=.64,dye=.21)
            stripe = soften(.010,.023,abs(x)) * (1-soften(.045,.065,abs(x))) * shell
            remap(stripe,pigment,'d2ae72',light,.36)
        return mesh

    hip, neck, h = (rig[k] for k in ('hips','neck','height'))
    shoulder = rig['armX']
    body = soften(.19,.74,joints[:,1] + joints[:,2])
    leg = soften(.28,.78,joints[:,9:15].sum(axis=1))
    arm = soften(.23,.78,joints[:,3:9].sum(axis=1))
    front = soften(0,.07*h,z)
    u, v = x / shoulder, (y - hip) / (neck - hip)
    shoe = (1 - soften(rig['ankle']*.84,rig['ankle']*1.68,y)) * leg
    tread = 1 - soften(.010*h,.027*h,y)
    neck_weight = soften(.72,.98,v) * (1 - soften(.33,.61,abs(u)))

    # Reassert visible leather and soles on small screens without drowning out
    # the palette of armor, creatures, or bare feet.
    if name in {'blockjack','bristle','voidwalker','malgore','pipper','rivet','rumi','mira','zoey',
                'jinu','abby','mystery','romance','baby-saja','nebulo'}:
        point[:,2] += shoe * .042*h * np.sign(z) * soften(.014*h,.085*h,abs(z))
        point[:,0] += shoe * .013*h * np.sign(x-np.sign(x)*rig['legX'])
        remap(shoe*tread, pigment, '272330',light,.14)
        finish(shoe*tread, data,.69,leather=.58,dye=.18)

    if name == 'gammoth':
        green = soften(.025,.13,pigment[:,1] - pigment[:,0])
        traps = oval(u,v,.52,.80,.44,.18) + oval(u,v,-.52,.80,.44,.18)
        point[:,1] += traps * body * .043*h
        point[:,0] *= 1 + body * .094 * oval(u,v,0,.87,1,.19)
        chest = oval(abs(u),v,.41,.63,.42,.24) * front * body
        clavicle = np.exp(-((v-.79+abs(u)*.13)/.046)**2)*soften(.17,.35,abs(u))*(1-soften(.61,.92,abs(u)))
        ribs = (oval(abs(u),v,.67,.46,.22,.09) + oval(abs(u),v,.59,.34,.22,.08)
                + oval(abs(u),v,.50,.25,.19,.07))
        abs_ridge = (oval(abs(u),v,.23,.37,.24,.113) + oval(abs(u),v,.23,.21,.22,.10))
        sternum = oval(u,v,0,.58,.235,.21)
        point[:,2] += (.018*chest+.022*front*body*(ribs + abs_ridge+.68*sternum)-.009*front*body*clavicle)*h
        point[:,0] *= 1 - .055 * neck_weight
        point[:,2] += .020*h*neck_weight*front
        # Match the head's olive skin at the jaw, with warmer joints and
        # wider, cool shadows under the arms and across the back.
        remap(green, pigment, '6a8750',light,.62)
        warm = (chest*.09 + ribs*.048 + soften(.32,.66,arm)*.047) * green * (1-neck_weight)
        pigment += warm[:,None]*[1,.47,-.08]
        remap(green*neck_weight, pigment,'677d51',light,.40)
        finish(green,data,.62,skin=1,dye=1)

        trunks = (1-green)*soften(.57,.76,y/hip)*(1-soften(1.12,1.22,y/hip))
        pleats = np.sin(29*u + v*17 + 2*np.sin(u*2))*.4 + np.sin(71*u-v*9)*.19
        point[:,2] += front * trunks * pleats * .009*h
        remap(trunks,pigment,'4b3551',light,.68)
        finish(trunks,data,.83,dye=.86)
        pigment *= (1 - trunks*.09*pleats)[:,None]
    elif name == 'ironclad':
        # Rebuild the sculpt as a forged body, with darker interlocking
        # joints between harder chest, wrist and boot shells.
        bands = np.zeros(len(x))
        for base,mask in [(hip*.93,body),(rig['elbow'],arm),(rig['knee'],leg)]:
            bands = np.maximum(bands,np.exp(-((y-base)/(.020*h))**2)*mask)
        point[:,2] *= 1 -.065*bands
        point[:,0] *= 1 -.041*bands
        alloy = .56+.22*front*oval(u,v,0,.46,.93,.64)
        remap(np.ones(len(x)),pigment,'8d8a78',light,.58)
        finish(np.ones(len(x)),data,.53,metal=alloy,hard=.92,dye=.96)
        remap(bands,pigment,'4c4841',light,.36)
        finish(bands,data,.74,metal=.28,hard=.56,dye=.44)
    elif name == 'pipper':
        shirt = soften(.08,.27,pigment[:,0] - pigment[:,2]) * (1-neck_weight)
        red = (1-shoe)*arm*(1-soften(.92,1.08,(rig['shoulder']-y)/(rig['shoulder']-rig['wrist'])))
        remap(np.maximum(shirt,red*.93),pigment,'963b3e',light,.38)
        remap(body*neck_weight,pigment,'c69870',light,.31)
        finish(body*neck_weight,data,.68,skin=.91,dye=0)
        pants = np.maximum(body*(1-soften(.09,.32,v)),leg)*(1-shoe)
        # Paint a clean base beneath the raised denim pockets and their seams.
        remap(pants,pigment,'375471',light,.40)
        finish(pants,data,.79,dye=.92)
        remap(shoe*(1-tread),pigment,'7c4b30',light,.37)
        finish(shoe*(1-tread),data,.58,leather=.94,dye=.45)
        point[:,2] += front*(oval(u,v,0,.26,.75,.36)*body*.057+shoe*.037)
        point[:,0] += body * np.sign(x)*oval(u,v,0,.43,.73,.35)*.024
    elif name == 'bolt':
        glove = soften(.65,1.035,(rig['shoulder']-y)/(rig['shoulder']-rig['wrist'])) * arm
        belly = body * front * soften(.20,.90,oval(u,v,0,.44,.66,.45))
        fur = np.maximum.reduce([body,leg,arm])*(1-np.maximum.reduce([shoe,glove,belly]))
        remap(fur,pigment,'345990',light,.36)
        finish(fur,data,.82,dye=1)
        remap(belly,pigment,'be996f',light,.30)
        finish(belly,data,.67,skin=.88,dye=0)
        remap(shoe*(1-tread),pigment,'843b44',light,.41)
        remap(shoe*tread,pigment,'302d3b',light,.33)
        finish(shoe,data,.55,leather=.77,dye=.82)
        boot = shoe * soften(.025,.09,z)
        tongue = oval(x-np.sign(x)*rig['legX'],y,0,.08,.071,.049)
        groove = np.exp(-((np.abs(np.sin(124*z-32*y)))/.39)**2)
        remap(boot*tongue*groove,pigment,'c79d8d',light,.43)
        remap(boot*tread,pigment,'312c35',light,.16)
        point[:,2] += (shoe * .083 + fur*.012) * np.sign(z)
        point[:,2] += front * body * .027 * oval(u,v,0,.075,.86,.14)
        point[:,0] += shoe * .040 * np.sign(x-np.sign(x)*rig['legX'])
        point[:,2] += body * (1-front) * .024 * np.sin(v*np.pi)

    # Edge shading baked into the pigment is strongest in the oldest art.
    # Gentle tonal shaping preserves the sculpture without bleaching dye.
    data[:, 50] = np.maximum(data[:,50], .80 * (1-data[:,51]))
    return mesh


def fitted_costume(name, rig, mesh, project):
    if not rig.get('full'):
        return mesh
    xyz, faces, data = mesh
    hip, neck, h = (rig[k] for k in ('hips','neck','height'))
    width, rise = rig['armX'], neck-hip
    stack = []
    if name in COSTUMES:
        tint, metal, cuts = COSTUMES[name]
        for path in cuts:
            stack.append((path, .019, .009, tint, metal, False))
    elif name == 'gammoth':
        stack.extend([
            ([(-.74,.045),(-.42,.018),(0,.035),(.43,.015),(.77,.075)], .039,.011,'39263d',0,False),
            ([(-.45,.025),(-.17,-.005),(.11,-.015),(.16,-.15)],.019,.014,'a08a8b',0,False),
            ([(-.57,.011),(-.44,-.08),(-.46,-.17)],.014,.009,'543b53',0,False),
            ([(.38,.013),(.36,-.05),(.55,-.12)],.022,.012,'694f69',0,False),
            ([(-.73,.057),(0,.018),(.70,.061)],.034,.009,'49334a',0,True),
        ])
    elif name == 'bolt':
        stack.extend([
            ([(-.70,.67),(-.38,.60),(-.21,.44)],.021,.012,'4279b0',0,True),
            ([(.70,.67),(.38,.60),(.21,.44)],.021,.012,'4279b0',0,True),
        ])
    elif name == 'pipper':
        # The straps travel up onto the shoulders and meet the crossing yoke.
        stack.extend([
            ([(-.43,.35),(-.49,.61),(-.48,.77),(-.39,.91)], .129,.016,'3e6483',0,False),
            ([(.43,.35),(.49,.61),(.48,.77),(.39,.91)], .129,.016,'3e6483',0,False),
            ([(-.39,.91),(-.44,.72),(-.23,.53),(.34,.16)], .106,.017,'355776',0,True),
            ([(.39,.91),(.44,.72),(.23,.53),(-.34,.16)], .106,.019,'406582',0,True),
            ([(-.59,.17),(-.27,.12),(.28,.12),(.60,.19)], .066,.015,'314b62',0,True),
        ])

    patches = {
        'ironclad': [(-.36,.54,.335,.21,.020,'a49e8f',False,.68),
                     (.36,.54,.335,.21,.020,'a49e8f',False,.68),
                     (0,.26,.40,.072,.018,'706f64',False,.41),
                     (0,.48,.46,.28,.014,'7e7b6e',True,.55)],
        'bristle': [(-.37,.47,.22,.16,.017,'896142',False,.25),
                    (.37,.47,.22,.16,.017,'896142',False,.25)],
        'blockjack': [(.31,.35,.125,.107,.012,'476f6e',False,0)],
        'gogo': [(0,.42,.24,.13,.025,'6c6467',False,.53)],
        'malgore': [(0,.50,.46,.095,.009,'795451',False,.41)],
        'rivet': [(-.37,.45,.105,.124,.014,'343945',False,.20),
                  (.33,.61,.15,.052,.017,'946358',False,.30)],
        'brimshell': [(0,.44,.43,.155,.017,'899e92',False,.29)],
        'cinderback': [(0,.55,.33,.08,.018,'82706b',False,.46)],
        'nebulo': [(.00,.40,.21,.106,.014,'6c586c',False,.22)],
        'rumi': [(0,.25,.265,.052,.014,'86704d',False,.35)],
        'zoey': [(.16,.45,.13,.084,.010,'456d6a',False,0)],
        'mira': [(-.07,.45,.30,.042,.011,'736178',False,.35)],
        'jinu': [(.32,.41,.125,.068,.011,'557b99',False,0)],
        'abby': [(-.33,.49,.145,.091,.014,'645f66',False,.35)],
        'romance': [(.35,.38,.13,.075,.012,'8b5d74',False,0)],
        'baby-saja': [(.1,.38,.20,.075,.016,'577d79',False,0)],
    }.get(name, [])
    # The raised bib and layered bellows pocket share the torso's skinning.
    if name=='pipper':
        patches = [
            (.0,.27,.525,.235,.014,'375878',False,0),
            (.03,.253,.285,.113,.027,'527393',False,0),
            (.03,.321,.291,.025,.032,'6f8ca1',False,0),
            (-.45,.486,.077,.044,.032,'b4864e',False,.72),
            (.45,.486,.077,.044,.032,'b4864e',False,.72),
        ]
        stack.append(([(-.215,.313),(-.204,.177),(.029,.159),(.258,.18),(.270,.30)],.026,.031,'a28c62',0,False))
    segments = []
    for side in [False,True]:
        clipped = faces[(xyz[faces,2].min(1)<-.013*h) if side else (xyz[faces,2].max(1)>.025*h)]
        if not len(clipped):
            continue
        surface = xyz
        if side:
            surface = xyz.copy()
            surface[:,2] *= -1
        # Project onto the actual frontmost triangles, inheriting their weights.
        clipped = clipped[(surface[clipped,1].max(1)>hip*.73)&(surface[clipped,1].min(1)<neck)]
        def hit(u,v,lift,tint,metal):
            bound = project((u*width,hip+v*rise),surface,clipped,data)
            if bound is None:
                return None
            p,a=bound
            p[2]=(p[2]+lift*h)*(-1 if side else 1)
            a[45:48]=tint
            a[48:54]=[.44 if metal else .76, metal, .91, 0,.03, .95 if metal else 0]
            a[54]=0
            return p,a
        def panel(rows):
            index, coords, attributes = [],[],[]
            previous = None
            for row in rows:
                if any(a is None for a in row):
                    previous=None
                    continue
                first=len(coords)
                coords.extend(p for p,_ in row)
                attributes.extend(a for _,a in row)
                if previous is not None:
                    for j in range(len(row)-1):
                        index.extend([(previous+j,previous+j+1,first+j+1),(previous+j,first+j+1,first+j)])
                previous=first
            if not index:
                return
            positions=np.array(coords)
            indices=np.array(index)
            p=positions[indices]
            flip=(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,2] > 0)==side
            indices[flip]=indices[flip][:,[0,2,1]]
            segments.append((positions, indices, np.array(attributes)))
        for cx,cy,rx,ry,depth,tint,back,metal in patches:
            if back!=side: continue
            rows=[]
            for t in np.linspace(-1,1,15):
                half=rx*(.67 if metal else .97) + rx*(.33 if metal else .03)*(1-t*t)
                rows.append([hit(cx+s*half,cy+t*ry,depth*(.52+.48*(1-.70*abs(s)**5)*(.94-.31*abs(t)**6)),
                            color(tint)*(1-.16*abs(s)**6-.09*abs(t)**7),metal) for s in np.linspace(-1,1,17)])
            panel(rows)
        for path,thickness,lift,tint,metal,back in stack:
            if back!=side: continue
            positions=[]
            for a,b in zip(path,path[1:]):
                positions.extend(np.linspace(a,b,max(3,int(np.linalg.norm(np.subtract(a,b))*28)),endpoint=False))
            positions.append(path[-1])
            rows=[]
            for i,(u,v) in enumerate(positions):
                delta=np.asarray(positions[min(i+1,len(positions)-1)])-np.asarray(positions[max(0,i-1)])
                cross = np.array([-delta[1],delta[0]]) / np.linalg.norm(delta)
                rows.append([hit(u + t*thickness*cross[0],v+t*thickness*cross[1]*width/rise,
                    lift*(.71+.29*(1-t*t)),color(tint)*(1-.22*abs(t)**3),metal) for t in [-1,-.55,0,.55,1]])
            panel(rows)
    if not segments:
        return mesh
    vertices, new_faces, attributes = [xyz], [faces], [data]
    offset=len(xyz)
    for point,index,attr in segments:
        vertices.append(point)
        new_faces.append(index+offset)
        attributes.append(attr)
        offset+=len(point)
    return np.vstack(vertices),np.vstack(new_faces),np.vstack(attributes)
