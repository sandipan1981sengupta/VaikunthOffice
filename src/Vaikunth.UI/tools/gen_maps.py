# Builds wwwroot/data/vk-maps.json from Natural Earth GeoJSON (public domain).
# 1) mapshaper ne_10m_admin_0_countries_ind.geojson -filter 'ADM0_A3 != "ATA"' -filter-fields NAME,NAME_LONG,ADMIN,ISO_A2,ISO_A3,ADM0_A3 -simplify 2% keep-shapes -filter-slivers -o format=geojson precision=0.01 world.json
# 2) same file -filter 'ADM0_A3 == "IND"' -simplify 8% -o india_outline.json; India states from ne_10m_admin_1_states_provinces (adm0_a3 IND, name, iso_3166_2) -simplify 4% -o india_s.json
# 3) python3 gen_maps.py <folder with those three files> vk-maps.json
import json, math, sys
src=sys.argv[1]; out=sys.argv[2]
def equal_earth(lon,lat):
    A1,A2,A3,A4=1.340264,-0.081106,0.000893,0.003796
    l=math.radians(lon); p=math.radians(lat); M=math.sqrt(3)/2
    th=math.asin(M*math.sin(p)); t2=th*th; t6=t2*t2*t2
    x=l*math.cos(th)/(M*(A1+3*A2*t2+t6*(7*A3+9*A4*t2)))
    y=th*(A1+A2*t2+t6*(A3+A4*t2))
    return x,y
def path(geom, proj, sx, sy, ox, oy):
    polys = geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]
    d=[]
    for poly in polys:
        for ring in poly:
            pts=[]; last=None
            for lon,lat in ring:
                x,y=proj(lon,lat); X=round((x-ox)*sx,1); Y=round((oy-y)*sy,1)
                if (X,Y)!=last: pts.append((X,Y)); last=(X,Y)
            if len(pts)<3: continue
            s="M%g %g"%pts[0]
            px,py=pts[0]
            for X,Y in pts[1:]:
                s+="l%g %g"%(round(X-px,1),round(Y-py,1)); px,py=X,Y
            d.append(s+"z")
    return "".join(d)
w=json.load(open(src+'/world.json')); w['features']=[f for f in w['features'] if f.get('geometry')]
ee=[equal_earth(lon,lat) for f in w['features'] for poly in (f['geometry']['coordinates'] if f['geometry']['type']=='MultiPolygon' else [f['geometry']['coordinates']]) for ring in poly for lon,lat in ring]
minx=min(p[0] for p in ee); maxx=max(p[0] for p in ee); miny=min(p[1] for p in ee); maxy=max(p[1] for p in ee)
W=1000.0; s=W/(maxx-minx); H=round((maxy-miny)*s,1)
world=[]
for f in w['features']:
    p=f['properties']; world.append([p['NAME'], p.get('ISO_A3') if p.get('ISO_A3') not in (None,'-99') else p['ADM0_A3'], p.get('ISO_A2') if p.get('ISO_A2') not in (None,'-99') else '', p.get('NAME_LONG') or '', path(f['geometry'], equal_earth, s, s, minx, maxy)])
o=json.load(open(src+'/india_outline.json')); st=json.load(open(src+'/india_s.json'))
lat0=math.radians(23)
eq=lambda lon,lat:(lon*math.cos(lat0),lat)
pts=[eq(lon,lat) for poly in (o['features'][0]['geometry']['coordinates']) for ring in poly for lon,lat in ring]
minx=min(p[0] for p in pts); maxx=max(p[0] for p in pts); miny=min(p[1] for p in pts); maxy=max(p[1] for p in pts)
IW=600.0; si=IW/(maxx-minx); IH=round((maxy-miny)*si,1)
india={'vb':[IW,IH],'outline':path(o['features'][0]['geometry'],eq,si,si,minx,maxy),'f':[[f['properties']['name'],(f['properties'].get('iso') or '').replace('IN-',''),path(f['geometry'],eq,si,si,minx,maxy)] for f in st['features']]}
json.dump({'src':'Natural Earth (public domain), borders as India sees them','world':{'vb':[W,H],'f':world},'india':india},open(out,'w'),separators=(',',':'),ensure_ascii=False)
print(len(world), H, IH)
