import sys, types
mu=types.ModuleType('mathutils'); mu.Vector=tuple; mg=types.ModuleType('mathutils.geometry'); mg.delaunay_2d_cdt=None
sys.modules['mathutils']=mu; sys.modules['mathutils.geometry']=mg
