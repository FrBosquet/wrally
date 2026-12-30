"""Overlay of every curve on both renders. Near side magenta, far side yellow."""
import sys; from cam import *
sys.path.insert(0,str(W/'cand/predator/design/measure')); import curves
import subprocess
skip={'front':set(),'rear':set()}
def draw(v,out,names=None,k=2,box=None):
    b=''
    for n,P in curves.C.items():
        if names and n not in names: continue
        for side,col in ((1,'#ff2bd6'),(-1,'#ffe600')):
            q=proj(v,np.array(P,float)*[1,side,1])*k; dd=m.path([tuple(a) for a in q])
            b+=f'<path d="{dd}" fill="none" stroke="{col}" stroke-width="{1.1*k**.5}" opacity=".85"/>'
    open(W/'ov.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{1344*k}" height="{756*k}">{b}</svg>')
    subprocess.run(['sips','-s','format','png',str(W/'ov.svg'),'--out',str(W/'ov.png')],check=True,capture_output=True)
    subprocess.run(['magick',str(W/f'cand/predator/design/render_{v}_ns.png'),'-resize',f'{k*100}%',str(W/'ov.png'),'-composite',*(['-crop',box,'+repage'] if box else []),str(out)],check=True)
F0=['wing_in','wing_rear','wing_crest','lamp_edge','lobe_top','lamp','drl','hood_front','rib','nose_lip','mouth_top','fin_lead','fin_back','splitter','screen_base','screen_side','screen_top','win_top','win_back','win_sill','b_seam','door_back','sill_seam','strip_in','haunch_front','strip_out','sill_low','intake_in','side_crease','shoulder','low_crease','haunch_crest','wing_seam','haunch_seam','cut_line']
R0=['win_top','win_back','win_sill','b_seam','door_back','sill_seam','strip_in','haunch_front','strip_out','sill_low','outlet','bay','roof_lip','haunch_crest','blade','blade_low','tail_bar','tail_lip','tail_edge','cut_line','haunch_seam','red','mesh_up','vent','mouth_rear','plate','mesh_rear','diffuser','fin_a','fin_b','exhaust','reverse','wing_crest','wing_rear','wing_seam','side_crease','roof_mid']
if __name__=='__main__':
    draw('front',W/'crops/cf.png',F0,2,'2140x800+290+490'); draw('rear',W/'crops/cr.png',R0,2,'2140x800+310+490')
