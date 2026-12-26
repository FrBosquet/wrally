"""Writes specs/form.json of the Predator from the measured curves."""
import json, numpy as np
C = json.load(open('m3/curves.json'))
K = 8
def resample(P, n):
    P = np.array(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
    return [[round(float(np.interp(t, d, P[:, k])), 4) for k in range(P.shape[1])] for t in np.linspace(0, d[-1], n)]
# Plan curves of the cabin: foot and top of the glass, from the centre of the screen round the front pillar. They only ever
# turn one way, or the pillar shows as a fold between screen and side glass (Fran, 2026-12-24)
BASE = [[.819, 0, .776], [.829, .118, .776], [.858, .232, .776], [.904, .341, .778], [.964, .435, .781], [1.045, .511, .784], [1.15, .572, .785], [1.262, .612, .786], [1.385, .645, .7875]]
TOP = [[1.692, 0, 1.1], [1.697, .07, 1.101], [1.707, .138, 1.102], [1.724, .204, 1.101], [1.748, .268, 1.099], [1.779, .325, 1.0955], [1.817, .376, 1.091], [1.863, .418, 1.087], [1.915, .449, 1.085]]
F = {
 '_': 'Metres. s runs aft from the nose, z up from the ground, x is half width. Tables are [position, value].',
 'bottom': .13, 'segments': [12, K], 'core_z': .4,
 'outline_tol': {'headlight': .6, 'headlight_drl': .5, 'taillight_panel': 1.2, 'backlight': .6, 'dlo': .6, 'glass_front': .6, 'glass_quarter': .5, 'windscreen': .4},
 'top_rows': [[.66, 7], [1.385, 8]], 'glass_alpha': .78,
 'edge_z': [[.05, .455], [.15, .508], [.3, .592], [.43, .665], [.545, .727], [.64, .775], [.78, .812], [.92, .822], [1.05, .815], [1.2, .79], [1.385, .765], [1.6, .752], [1.9, .756], [2.2, .778], [2.45, .808], [2.67, .846], [2.8, .868], [2.95, .905], [3.1, .94], [3.3, .968], [3.47, .977], [3.62, .969], [3.75, .943], [3.86, .904], [3.95, .876], [4.045, .858], [4.13, .853], [4.188, .858], [4.25, .872], [4.29, .885]],
 'rows': [0, .2, .42, .58, .68, .78, .87, .94, .972, 1],
 'nose_s': [[0, .062], [.58, .062], [.68, .05], [.78, .016], [.87, .003], [.94, .016], [1, .05]],
 'tail_s': [[0, 4.235], [.2, 4.275], [.42, 4.3], [.58, 4.3], [.68, 4.232], [.78, 4.178], [.87, 4.15], [.94, 4.165], [.972, 4.284], [1, 4.29]],
 'corner_front': {'s': .945, 'n': [[0, 4.6], [.45, 3.2], [.7, 2.5], [.87, 2.15], [1, 1.8]]},
 'corner_rear': {'s': 3.425, 'n': [[0, 2.6], [.42, 2.75], [.58, 3], [.72, 4.2], [.9, 5], [1, 3.9]]},
 'sections': [
  {'s': .55, 'x': [[0, .943], [.25, .937], [.54, .925], [.74, .9], [.87, .872], [.95, .835], [1, .78]]},
  {'s': .945, 'x': [[0, .943], [.25, .968], [.54, .985], [.74, .98], [.87, .935], [.95, .875], [1, .795]]},
  {'s': 2.1, 'x': [[0, .943], [.25, .945], [.6, .944], [.78, .93], [.88, .9], [.95, .85], [1, .775]]},
  {'s': 2.36, 'x': [[0, .948], [.25, .948], [.6, .941], [.78, .926], [.88, .905], [.95, .855], [1, .778]]},
  {'s': 2.66, 'x': [[0, .95], [.25, .938], [.6, .914], [.78, .898], [.88, .87], [.95, .83], [1, .765]]},
  {'s': 2.88, 'x': [[0, .955], [.25, .954], [.51, .947], [.72, .944], [.83, .931], [.95, .876], [1, .772]]},
  {'s': 3.04, 'x': [[0, .962], [.25, .98], [.51, .986], [.72, .986], [.83, .974], [.95, .915], [1, .784]]},
  {'s': 3.425, 'x': [[0, .965], [.27, .99], [.51, 1.0], [.72, 1.003], [.83, .994], [.9, .97], [.95, .93], [1, .792]]},
  {'s': 4.06, 'x': [[0, .965], [.27, .985], [.51, .985], [.68, .985], [.87, .97], [.95, .97], [1, .955]]}],
 'wall_rows': [0, .18, .36, .55, .77, 1],
 'flank_columns': [1.08, 1.18, 1.275, 1.385, 1.46, 1.56, 1.7, 1.86, 2.05, 2.25, 2.45, 2.6, 2.75, 2.95, 3.2],
 'hood_columns': 4,
 'hood_center': [[.05, .455], [.128, .497], [.25, .549], [.4, .616], [.6, .7], [.819, .776]],
 'hood_section': [[0, 0], [.35, -.1], [.55, -.32], [.75, .3], [.9, .85], [1, 1]],
 'cowl': {'center': [.819, .776], 'corner': [1.385, .645, .7875], 'points': BASE},
 'foot': [[1.385, .645, .7875], [1.46, .662, .789], [1.56, .681, .792], [1.75, .703, .804], [2.0, .71, .828], [2.25, .71, .848], [2.45, .702, .863], [2.63, .69, .893], [2.75, .668, .905], [2.88, .64, .9], [3.0, .615, .897], [3.2, .585, .895], [3.4, .56, .893], [3.6, .537, .891], [3.78, .515, .89], [3.88, .5, .885]],
 'shoulder_rows': [0, .3, .65, 1], 'shoulder_bow': [[1.3, .004], [2.0, .01], [2.6, .006], [3.0, .004], [3.6, .004], [4.3, 0]],
 'deck': {'split': .455, 'center': [3.93, .884]},
 'header': {'center': 1.692, 'corner': TOP[-1][:2], 'points': [p[:2] for p in TOP]},
 'rear_header': {'center': 3.9, 'corner': [3.86, .434]},
 'rail': [[*TOP[-1]], [1.975, .472, 1.086], [2.05, .488, 1.0925], [2.25, .5, 1.106], [2.45, .488, 1.112], [2.6, .474, 1.113], [2.69, .474, 1.105], [2.78, .472, 1.089], [2.92, .467, 1.061], [3.1, .4606, 1.024], [3.3, .4536, .983], [3.5, .4466, .943], [3.65, .4414, .916], [3.76, .4375, .899], [3.86, .434, .888]],
 'roof_z': [[1.692, 1.1], [1.827, 1.129], [1.967, 1.147], [2.107, 1.157], [2.26, 1.16], [2.415, 1.159], [2.576, 1.153], [2.7, 1.137], [2.8, 1.06], [2.95, .98], [3.2, .92], [3.4, .888], [3.63, .851]],
 'roof_crown': 2.4, 'blend': [2.5, .3], 'bulge': {'windscreen': .02, 'side': .042, 'one': True},
 'bay': {'lip': 2.69, 'floor': [[2.715, .44, 1.082], [2.8, .44, .95], [2.86, .437, .9], [3.0, .433, .893], [3.2, .425, .88], [3.4, .417, .868], [3.54, .412, .857], [3.83, .405, .79]]},
 'creases': [{'row': 7, 'from': 4.065}, {'row': 8, 'from': 4.065}],
}

# Rear corner: the crest follows the measured one (haunch_crest) up to the tip of the blade, without the bulge that pinched it
def rear_corner(F):
    from math import inf
    sys.path[:0] = ['m3/stub', 'repo/.agents/skills/wrally-car-model/scripts']
    from skin import curve
    b, e, tail = F['corner_rear']['s'], F['corner_rear']['n'], curve(F['tail_s'])
    old = [(q['s'], curve(q['x'])) for q in F['sections']]
    F['corner_rear'] = {'s': b, 'n': [[0, 2.6], [.42, 2.75], [.58, 3], [.72, 4.2], [.87, 4.8], [.94, 4], [.972, 3.5], [1, 3.4]]}
    n = curve(F['corner_rear']['n'])
    want = {3.65: [.97, .922, .874, .79], 3.87: [.93, .888, .857, .815], 4.05: [.86, .861, .862, .858]}
    for s, X in want.items():
        row = [[q, round(curve([[p, f(q)] for p, f in old])(s), 4)] for q in (0, .27, .51, .68, .78)]
        for q, x in zip((.87, .94, .972, 1), X):
            row.append([q, round(x/(1-((s-b)/(tail(q)-b))**n(q))**(1/n(q)), 4)])
        F['sections'] = [k for k in F['sections'] if k['s'] < 4.06 and k['s'] != s]+[{'s': s, 'x': row}]
    F['sections'].sort(key=lambda k: k['s'])
    for k in F['sections']:
        print(k)
# The wings have to cover the tyres all round the opening (Fran, 2026-12-25). Half width wanted at each height, per station
def cover_wheels(F):
    from skin import curve
    edge = curve(F['edge_z'])
    old = [(k['s'], curve(k['x'])) for k in F['sections']]
    b, e, nose = F['corner_front']['s'], curve(F['corner_front']['n']), curve(F['nose_s'])
    Q = (0, .27, .51, .68, .78, .87, .95, 1)
    front = {.5: [.937, .945, .94, .91, .872, .815, .727, .648], .55: [.945, .956, .961, .945, .913, .858, .766, .678], .61: [.945, .96, .968, .964, .942, .895, .805, .71],
             .7: [.945, .963, .974, .976, .968, .938, .85, .748], .8: [.945, .965, .978, .982, .979, .962, .878, .778],
             .945: [.945, .967, .982, .987, .985, .97, .902, .798], 1.1: [.945, .965, .98, .985, .982, .967, .896, .796]}
    new = [{'s': .4, 'x': [[q, round(old[0][1](q), 4)] for q in Q]}]
    for s, X in front.items():
        row = []
        for q, x in zip(Q, X):
            u = max(0, (b-s)/(b-nose(q)))
            row.append([q, round(x/(1-u**e(q))**(1/e(q)), 4)])
        new.append({'s': s, 'x': row})
    n, tail, b = curve(F['corner_rear']['n']), curve(F['tail_s']), F['corner_rear']['s']
    k = next(k for k in F['sections'] if k['s'] == 3.87)
    low = {0: .952, .27: .966, .51: .974, .68: .968, .78: .945}
    k['x'] = [[q, round(low[q]/(1-((3.87-b)/(tail(q)-b))**n(q))**(1/n(q)), 4) if q in low else x] for q, x in k['x']]
    F['sections'] = new+[k for k in F['sections'] if k['s'] > 1.2]
import sys; rear_corner(F); cover_wheels(F)
import sys; sys.path[:0] = ['m3/stub', 'repo/.agents/skills/wrally-car-model/scripts']
import skin as S
U, H = .004, 1.16
E = np.array(S.skin(F, None).grids['lower'][-1])          # the crest
order = np.argsort(E[12:26, 0]); cr = E[12:26][order]
crest = lambda s: (float(np.interp(s, cr[:, 0], cr[:, 1])), float(np.interp(s, cr[:, 0], cr[:, 2])))
def cross(P):       # station where a curve seen from above passes under the crest
    P = np.array(P)
    d = np.array([crest(p[0])[0]-p[1] for p in P])
    i = next(i for i in range(len(d)-1) if d[i]*d[i+1] <= 0)
    return float(P[i, 0]+(P[i+1, 0]-P[i, 0])*d[i]/(d[i]-d[i+1]))
wing, strip, haunch = C['wing_rear'], C['strip_in'], C['haunch_front']
s1, s2 = cross(wing), cross(haunch)
print('crest crossings', s1, crest(s1), s2, crest(s2))
SD = lambda s, z: (s/U, (H-z)/U); TP = lambda s, x: (s/U, x/U)
line = lambda q: 'M'+'L'.join(f'{a:.2f} {b:.2f}' for a, b in q)+'Z'
low = [SD(p[0], min(p[2], crest(p[0])[1]-.004)) for p in wing if p[0] > s1+.02 and crest(p[0])[0] < p[1]-.01]
A = [SD(s1, crest(s1)[1]+.2), SD(s1, crest(s1)[1])]+low+[SD(p[0], p[2]) for p in strip[1:]]+[SD(p[0], p[2]) for p in haunch[1:] if p[2] < crest(s2)[1]-.012]+[SD(s2, crest(s2)[1]), SD(s2, crest(s2)[1]+.2)]
B = [TP(s1, 1.1), TP(s1, crest(s1)[0])]+[TP(p[0], p[1]) for p in wing[::-1] if p[1] < crest(s1)[0]-.012]+[TP(.94, .40), TP(2.61, .4)]+[TP(p[0], p[1]) for p in haunch[::-1] if .63 < p[1] < crest(s2)[0]-.012]+[TP(s2, crest(s2)[0]), TP(s2, 1.1)]
F['edge_look'] = 'graph'
F['sunk'] = {'tol': .45, 'heal': 9e-4, 'side': line(A), 'top': line(B), 'span': [.9, 3.0], 'fade': .07, 'lip': .024,
 'under': [[1.16, 0], [1.3, .05], [1.45, .09], [1.6, .09], [1.75, .03], [1.85, 0], [2.6, 0], [2.72, .06], [2.82, .02]],
 'depth': [
  {'s': .94, 'd': [[.3, 0], [.83, 0]]},
  {'s': 1.05, 'd': [[.3, .1], [.6, .1], [.74, .04], [.79, .013], [.83, .01]]},
  {'s': 1.3, 'd': [[.3, .02], [.4, .1], [.6, .15], [.68, .12], [.74, .045], [.775, .018], [.83, .014]]},
  {'s': 1.65, 'd': [[.3, .02], [.38, .09], [.48, .13], [.6, .15], [.68, .115], [.73, .035], [.77, .005], [.83, 0]]},
  {'s': 2.0, 'd': [[.29, .012], [.35, .05], [.42, .09], [.55, .125], [.66, .115], [.73, .05], [.78, .008], [.85, 0]]},
  {'s': 2.4, 'd': [[.29, .012], [.35, .055], [.42, .09], [.53, .1], [.66, .075], [.74, .055], [.79, .022], [.84, .004], [.9, 0]]},
  {'s': 2.62, 'd': [[.29, .015], [.35, .07], [.42, .1], [.55, .11], [.7, .115], [.79, .08], [.84, .038], [.88, .014], [.92, .004]]},
  {'s': 2.8, 'd': [[.29, .02], [.38, .11], [.55, .16], [.72, .16], [.79, .12], [.84, .07], [.88, .03], [.92, .012]]}]}
# Border between violet and carbon, cut in the mesh (Fran, 2026-12-24: the piece round the front wheel is modelled, not painted)
front = E[:26]; fx = lambda s: float(np.interp(s, front[:, 0], front[:, 1])); fz = lambda s: float(np.interp(s, front[:, 0], front[:, 2]))
NO = lambda s, x, z: ((s+x)/U, (H-z)/U); TA = lambda s, x, z: ((s-x)/U, (H-z)/U)
lamp = np.array(C['lamp_edge']); dense = np.array([[np.interp(t, range(len(lamp)), lamp[:, k]) for k in range(3)] for t in np.linspace(0, len(lamp)-1, 400)])
ia = next(i for i, p in enumerate(dense) if fx(p[0]) < p[1]); sa = float(dense[ia][0]); a = (sa, fx(sa), fz(sa)); at = ia*(len(lamp)-1)/399
print('lamp edge meets the crest at', np.round(a, 3).tolist())
side_pts = [p for i, p in enumerate(C['lamp_edge']) if i > at+.3 and p[2] < fz(p[0])-.006]
nose_low = [(NO(*a)[0], -60), NO(*a)]+[NO(*p) for p in side_pts]+[NO(*p) for p in C['lobe_top'][1:]]+[NO(0, .46, .147), (NO(0, .46, .147)[0]-1, 275), (-90, 275), (-90, -60)]
nose_top = [TP(sa, 1.3), TP(sa, a[1])]+[TP(p[0], p[1]) for i, p in reversed(list(enumerate(C['lamp_edge']))) if i < at-.3]+[TP(p[0], p[1]) for p in C['wing_in'][1:-1]]+[TP(p[0], p[1]) for p in wing if p[1] < crest(s1)[0]-.012]+[TP(1.16, .8), TP(1.6, .8), TP(1.6, -.3), TP(-.3, -.3), TP(-.3, 1.3)]
ft = np.array(F['foot']); hf = np.array(C['haunch_front'])
dn = np.array([[np.interp(t, range(len(hf)), hf[:, k]) for k in range(3)] for t in np.linspace(0, len(hf)-1, 600)])
sf = float(next(p[0] for p in dn if p[1] < np.interp(p[0], ft[:, 0], ft[:, 1]))); zf = float(np.interp(sf, ft[:, 0], ft[:, 2]))
print('haunch meets the foot at', sf, zf)
cab = [SD(sf, zf-.2), SD(sf, zf)]+[SD(p[0], p[2]) for p in C['haunch_front'] if p[2] > zf+.03]+[SD(2.5, 1.3), SD(4.2, 1.3), SD(4.2, zf-.2)]
tail = [(TA(*C['tail_edge'][0])[0], 20)]+[TA(*p) for p in C['tail_edge']]+[TA(*p) for p in C['cut_line'][1:]]+[TA(3.74, .955, .29), TA(3.7, .955, .02), (1300, 285), (1300, 20)]
winglet = [SD(p[0], p[2]) for p in C['strip_out']]+[SD(1.604, .1), SD(1.2, .1), SD(1.05, .6)]
F['panels'] = {'ground': 'weave', 'plain_paint': True, 'arches': True, 'flange': .035, 'cuts': [
 {'tag': 'panel', 'look': 'nose', 'grids': ['lower'], 'span': [-1, 1], 'step': .01, 'd': line(nose_low)},
 {'tag': 'panel', 'look': 'top', 'grids': ['hood', 'fillet', 'shoulder'], 'span': [-1, 1.6], 'step': .01, 'd': line(nose_top)},
 {'tag': 'panel', 'look': 'side', 'grids': ['lower'], 'span': [1, 1.75], 'step': .012, 'd': line(winglet)},
 {'tag': 'panel', 'look': 'tail', 'grids': ['lower'], 'span': [3.6, 5], 'rows': 8, 'd': line(tail)},
 {'tag': 'panel_paint', 'look': 'side', 'grids': ['side'], 'span': [2.3, 5], 'd': line(cab)},
 {'tag': 'panel_paint', 'look': 'top', 'grids': ['roof'], 'span': [2.3, 3], 'd': line([TP(*p) for p in ((2.535, .6), (2.535, .5), (2.53, .478), (2.497, .4), (2.474, .3), (2.458, .2), (2.449, .1), (2.446, 0), (2.446, -.05), (3, -.05), (3, .6))])}]}
# Rear deck. The render shows the joints of the flank; lid joint and louvres are ours, for Fran asked to fill the deck (2026-12-25)
open_ = lambda P: 'M'+'L'.join(f'{a:.2f} {b:.2f}' for a, b in P)
F['draw_seams'] = ['seam_quarter', 'seam_sill']
F['marks'] = {'side': [{'id': 'haunch_joint', 'kind': 'seam', 'width': 1, 'd': 'M905 114.5L1016 114.5'}]}      # level at the corner, where the side view is stretched
slot = lambda s, a, b: {'id': f'louvre_{s}', 'mat': 'jet', 'sym': True, 'd': line([TP(s, a), TP(s, b), TP(s+.024, b), TP(s+.024, a)])}
F['panels']['on_paint'] = {'top': [slot(round(3.24+.056*i, 3), .54-.004*i, .73-.008*i) for i in range(6)]}
F['skip_lines'] = {'front': ['wing_edge'], 'top': ['wing_edge', 'blade_front', 'bay_edge', 'seam_hatch'], 'side': ['arch_lip_front', 'arch_lip_rear'], 'rear': ['blade_edge', 'blade_top', 'tail_corner', 'body_cut', 'bay_edge', 'seam_haunch']}
F['skip_shapes'] = {'side': ['windscreen_seal', 'mouth'], 'top': ['windscreen_seal', 'engine_vents_low', 'bay_wall', 'engine_cover', 'backlight_seal']}
seam = [SD(p[0], p[2]) for p in C['door_back'][:-1]]
F['cuts'] = {
 'hood': line([(20, -10)]+[TP(p[0], p[1]) for p in C['hood_front']]+[TP(p[0], p[1]) for p in C['wing_in'][1:]]+[TP(1.03, .6), TP(1.5, .6), (375, -10)]),
 'bumper_front': line([(-40, 60), (28, 60), (44, 176), (60, 210), (98, 230), (98, 330), (-40, 330)]),
 'bumper_rear': line([(1100, 82), (1060, 82)]+[SD(p[0], p[2]) for p in C['tail_edge']]+[SD(p[0], p[2]) for p in C['cut_line'][1:]]+[(961, 330), (1100, 330)]),
 'hatch_top': line([TP(p[0], p[1]) for p in ((2.88, -.04), (2.88, .39), (2.93, .4), (3.547, .378), (3.547, -.04))]),
 'door_front': line([(362, 97), (338, 106), (300, 130), (300, 215), (420, 194)]+seam[::-1]+[SD(p[0], p[2]) for p in C['b_seam'][::-1][1:]]+[(572, 10), (362, 10)])}
F['belt'] = [[round(a, 1), round(b, 1)] for a, b in (SD(p[0], p[2]) for p in C['win_sill'])]
F.update({
 'sill_fade': [2.2, 2.5], 'rear_glass': 'fixed', 'windscreen': 'grid', 'mirror': {'slim': True, 'at': [1.7, .885, .862], 'size': [.092, .09, .043], 'foot': [1.63, .745, .757], 'stalk': .028},
 'unseen': [['Body', 'Bumper_F', None], ['Body', 'Bumper_R', None]],
 'lamp_depth': .1, 'lamp_aim': [-1, .35, .1],
 'splitter': {'from': 0, 'to': .57, 'out': .058, 'end': .15, 'depth': .1, 'rise': 0, 'top': .148, 'bottom': .122, 'steps': 8},
 'skirt': [[1.33, .955, .86, .146, .118], [2.2, .953, .86, .144, .116], [3.03, .97, .86, .142, .114]],
 'fins': {'depth': .05, 'thick': .01, 'taper': [.06, .8, 1], 'lines': [[[p[1]/U, (H-p[2])/U] for p in C[k]] for k in ('fin_a', 'fin_b')]},
 'skip_wraps': ['taillight'],        # the lamp ends on the corner, the sliver round it was a smear
 'thin': {'mm': 3.8, 'deg': 6},
 'center_tip': {'out': .008},
 'cabin': {'dash': 1.42, 'top': .77, 'floor': .2, 'half_width': .57, 'back': 2.5, 'card': [.74, .45], 'card_to': [2.32, 2.2], 'shelf': [[2.52, .86, .56], [2.84, .87, .43]], 'seat': [1.86, .24, 1.0], 'seat_in': .02},
 'engine_mid': [2.92, 3.44, .84],
 'hinges': {'Door_F': 1.45, 'Door_pivot': [1.2, .8, .7], 'Door_arm': [[1.205, .793, .706], [1.32, .55, .6], [1.76, .735, .54], .03, .018], 'Door_axis': [.65, .6, .45], 'Door_shell': [[[1.5, .70, .765], [1.475, .735, .7], [1.53, .755, .6], [1.62, .775, .5], [1.73, .80, .42]], [[2.36, .69, .83], [2.385, .79, .74], [2.375, .82, .64], [2.32, .815, .53], [2.23, .81, .47]]], 'Tailgate': [2.88, .9]},
})

# Side glass: the drawn opening moved inwards by one width, so its black frame is even
from shapely.geometry import Polygon, LineString
from shapely.ops import split
dlo = Polygon([SD(p[0], p[2]) for p in C['win_top']+C['win_back'][1:]+C['win_sill'][::-1][1:-1]])
seam = LineString([SD(p[0], p[2]) for p in ([2.29, 0, 1.1], *C['b_seam'], [2.392, 0, .83])])
lite = dlo.buffer(-2.6, join_style='mitre').difference(seam.buffer(2.6))
lite = sorted(lite.geoms, key=lambda q: q.centroid.x)
soft = lambda q: line(q.simplify(.25).exterior.coords[:-1])
F['outlines'] = {'side': {'dlo': soft(dlo), 'glass_front': soft(lite[0]), 'glass_quarter': soft(lite[-1])}}
# Tail with a real wing, measured on the rear render through the solved camera: the engine cover falls below the wing and
# ends in the lip, and the light bar floats over it. Fran, 2026-12-25: the sides of the dark part run straight, the wing is a
# slim blade, and it is a part of its own that rises at speed. Points are (s, x, z)
crown = E[12:35][np.argsort(E[12:35, 0])]
ridge = lambda s: [round(float(np.interp(s, crown[:, 0], crown[:, k])), 4) for k in (1, 2)]
side_ = lambda s: round(.47-(s-2.832)*.035, 4)              # straight side of the dark part
nose_ = lambda x: 4.03-.111*x*x                             # front edge of the wing
JOINT = .007
sc = next(s for s in np.arange(3.9, 4.05, .0005) if s >= nose_(ridge(s)[0])); xc, zc = ridge(sc); xb, zb = ridge(sc-JOINT)
grid = np.array(S.skin(F, None).grids['lower'])
def skin_s(x, z):           # station of the tail skin at a point seen from behind
    for i in range(len(grid)-1):
        for j in range(26, grid.shape[1]-1):
            q = grid[i][j], grid[i][j+1], grid[i+1][j+1], grid[i+1][j]
            for a, b, c in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                M = np.array([b[1:]-a[1:], c[1:]-a[1:]]).T
                if abs(np.linalg.det(M)) > 1e-12:
                    u, v = np.linalg.solve(M, [x-a[1], z-a[2]])
                    if min(u, v, 1-u-v) > -1e-6 and a[0] > 3.8:
                        return round(float(a[0]+u*(b[0]-a[0])+v*(c[0]-a[0])), 4)
def skin_x(s, z):           # half width of the skin at a point seen from the side
    for i in range(len(grid)-1):
        for j in range(24, 35):
            q = grid[i][j], grid[i][j+1], grid[i+1][j+1], grid[i+1][j]
            for a, b, c in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                M = np.array([b[[0, 2]]-a[[0, 2]], c[[0, 2]]-a[[0, 2]]]).T
                if abs(np.linalg.det(M)) > 1e-12:
                    u, v = np.linalg.solve(M, [s-a[0], z-a[2]])
                    if min(u, v, 1-u-v) > -1e-6:
                        return round(float(a[1]+u*(b[1]-a[1])+v*(c[1]-a[1])), 4)
def joint(a, b, k):         # point of the skin on the straight joint seen from the side
    s, z = (round(float(a[i]+(b[i]-a[i])*k), 4) for i in (0, 1)); return [s, skin_x(s, z), z]
so = skin_s(.838, .796); print('wing tip', sc, xc, zc, 'joint ends', so)
X = [0, .15, .29, side_(4.0), .58, .72]
walls = [[s, side_(s)] for s in (3.548, 3.70, 3.85, 3.93)]+[[round(nose_(x)-JOINT, 4), x] for x in X[3:]]
F['wing'] = {
 'lift': .1, 'tilt': 10,
 'hole': [[3.548, -.05], *walls, [sc-JOINT, xb], [sc-JOINT, 1], [sc, 1], [sc, xc], *[[round(nose_(x), 4), x] for x in X[::-1]], [4.03, -.05]],
 'slit': [[sc-JOINT, zc+.05], [sc-JOINT, zb], [so-JOINT, .796], [so-JOINT, .793], [so, .793], [so, .796], [sc, zc], [sc, zc+.05]],
 'open': [[-.05, .862], [0, .862], [.15, .861], [.29, .858], [.43, .853], [.58, .842], [.72, .828], [.81, .812], [.838, .796], [.80, .7855], [.752, .7855], [.752, .757], [.744, .735], [.73, .7145], [.657, .701], [.57, .684], [.44, .664], [.34, .652], [.17, .645], [0, .643], [-.05, .643]],
 'thick': .014, 'wall_paint': 7, 'wall_look': 'carbon', 'gutter': 4,
 'front': [*[[round(nose_(x), 4), x] for x in X], [sc, xc, zc], joint((sc, zc), (so, .796), .14), joint((sc, zc), (so, .796), .5), [so, .838, .796]], 'tip': 4,
 'edge': [[0, .862], [.15, .861], [.29, .858], [.43, .853], [.58, .842], [.72, .828], [.79, .815], [.81, .811], [.826, .804], [.838, .796]],
 'wall': [*walls, [sc-JOINT, xb, zb], joint((sc-JOINT, zb), (so-JOINT, .796), .14), joint((sc-JOINT, zb), (so-JOINT, .796), .5), [so-JOINT, .839, .796]],
 'cover': [
  [[3.548, 0, .857], [3.548, .2, .857], [3.548, .378, .857], [3.548, .412, .857]],
  [[3.70, 0, .823], [3.70, .2, .823], [3.70, .374, .822], [3.70, .408, .822]],
  [[3.85, 0, .776], [3.85, .25, .777], [3.85, .37, .786], [3.85, .404, .788]],
  [[3.93, 0, .757], [3.93, .27, .76], [3.93, .368, .779], [3.93, .402, .782]],
  [[3.99, 0, .737], [3.99, .29, .742], [3.985, .39, .772], [3.985, .405, .776]],
  [[4.03, 0, .722], [4.03, .30, .727], [4.02, .405, .77], [3.975, .575, .776]],
  [[4.07, 0, .707], [4.07, .308, .713], [4.045, .418, .768], [3.96, .715, .774]],
  [[4.12, 0, .687], [4.12, .32, .694], [4.07, .43, .767], [3.945, .83, .772]],
  [[4.13, 0, .6825], [4.13, .323, .69], [4.076, .4325, .7665], [3.957, .835, .772]],
  [[4.145, 0, .676], [4.143, .328, .684], [4.085, .4375, .7655], [3.99, .835, .77]],
  [[4.17, 0, .665], [4.165, .335, .674], [4.10, .445, .764], [4.035, .832, .768]]],
 'sill': [[[4.17, 0, .665], [4.1675, .1675, .6695], [4.165, .335, .674]], [[0, .643], [.17, .645], [.34, .652]]],
 'mesh': [[[4.165, .335, .674], [4.10, .445, .764], [4.0757, .59, .7655], [4.0622, .67, .7663], [4.0488, .75, .7672]], [[.34, .652], [.44, .664], [.57, .684], [.657, .701], [.73, .7145]]],
 'bar': {'red': .21, 'depth': .045, 'taper': .003, 'at': [[0, .763, .786, .775], [.21, .763, .786, .7757], [.40, .762, .786, .7722], [.6, .760, .786, .7672], [.752, .757, .7855, .758]]},
 'stays': [{'x': .47, 'thick': .022, 'at': [[3.96, .645, 4.03, .858], [4.035, .645, 4.14, .847]]}]}
# Only the corner lamp keeps the drawing of the lamp panel. The bar has its own mesh and the lip below is carbon
sys.path.insert(0, 'repo/.agents/skills/wrally-car-assets/scripts')
import build
from shapely.geometry import box
car = json.load(open('cand/predator/design/car.json'))
whole = Polygon(build.sample(build.named(car, 'rear')['taillight_panel'], 12)[0]).buffer(0)
F['outlines']['rear'] = {'taillight_panel': soft(whole.intersection(box(.735/U, (H-.80)/U, .9/U, (H-.70)/U)))}
json.dump(F, open('cand/predator/specs/form.json', 'w'), indent=1)
