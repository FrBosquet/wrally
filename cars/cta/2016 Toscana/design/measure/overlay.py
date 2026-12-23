"""Cross check: outlines traced on one render, projected on the other one."""
from lift import *
import subprocess
def path(v,L3,cl): 
    q=[P(v,c[v],w)[0] for w in L3 if not np.isnan(w[0])];return 'M'+'L'.join(f'{a:.1f} {b:.1f}' for a,b in q)+('Z' if cl else '')
cl={'headlight','grille','dlo','dlo_front','vent','sill','catch_low','handle','blade','tl_loop','tl_house','bumper_vent','reflector','exhaust','louvre'}
for v,img in(('F','../../../../../concepts/cta/2016 toscana/front.webp'),('B','../../../../../concepts/cta/2016 toscana/back.webp')):
    b=''
    err=[]
    for k,(w,f,L) in tr_.items():
        X3=[hit(w,q,f) for q in L]
        if w!=v and k in('dlo','door','sill','handle','blade','seam_quarter','catch_low','catch_top','dlo_front'): b+=f'<path d="{path(v,X3,k in cl)}" fill="none" stroke="#ff2bd6" stroke-width="1.6"/>'
        # own trace mirrored to the far flank: tests the symmetry plane
        if w==v and k in('headlight','cheek','tl_loop','corner','seam_hood','exhaust','reflector','valance','backlight','grille'): b+=f'<path d="{path(v,[q*np.array([1,-1,1]) for q in X3],k in cl)}" fill="none" stroke="#ffe600" stroke-width="1.6"/>'
    open(f'o{v}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1344" height="756">{b}</svg>')
    subprocess.run(['sips','-s','format','png',f'o{v}.svg','--out',f'o{v}.png'],capture_output=True,check=True)
    subprocess.run(['magick',img,f'o{v}.png','-composite',f'over_{v}.png'],check=True)
