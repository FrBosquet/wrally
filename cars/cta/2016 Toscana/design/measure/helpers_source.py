import json, math
def S(id,mat,d,**k): return {"id":id,"mat":mat,"d":d,**k}
def Ln(id,d,kind=None,**k):
    o={"id":id,"d":d,**k}
    if kind:o["kind"]=kind
    return o
def Lt(d,v,blur,**k): return {"d":d,"v":v,"blur":blur,**k}
f=lambda n:('%.2f'%n).rstrip('0').rstrip('.')
def circ(r,cx=0,cy=0):
    k=r*.5523
    return f"M{f(cx-r)} {f(cy)}C{f(cx-r)} {f(cy-k)} {f(cx-k)} {f(cy-r)} {f(cx)} {f(cy-r)}C{f(cx+k)} {f(cy-r)} {f(cx+r)} {f(cy-k)} {f(cx+r)} {f(cy)}C{f(cx+r)} {f(cy+k)} {f(cx+k)} {f(cy+r)} {f(cx)} {f(cy+r)}C{f(cx-k)} {f(cy+r)} {f(cx-r)} {f(cy+k)} {f(cx-r)} {f(cy)}Z"
def ribbon(pts,ws):
    L,R=[],[]
    for i,(x,y) in enumerate(pts):
        a=pts[max(0,i-1)];b=pts[min(len(pts)-1,i+1)]
        dx,dy=b[0]-a[0],b[1]-a[1];n=math.hypot(dx,dy);w=ws[i]/2
        L.append((x-dy/n*w,y+dx/n*w));R.append((x+dy/n*w,y-dx/n*w))
    return "M"+"L".join(f"{f(x)} {f(y)}" for x,y in L+R[::-1])+"Z"
AX=(235,920); AY=234.5
def arch(cx,r,foot=300):
    k=r*.5523
    return f"{f(cx-r+3)} {foot}L{f(cx-r)} {f(AY)}C{f(cx-r)} {f(AY-k)} {f(cx-k)} {f(AY-r)} {f(cx)} {f(AY-r)}C{f(cx+k)} {f(AY-r)} {f(cx+r)} {f(AY-k)} {f(cx+r)} {f(AY)}L{f(cx+r-3)} {foot}"
side_lamp="M16 183C32 162 78 138 128 130Q160 126 164 134C162 146 128 168 92 179Q46 191 16 183Z"
side={
"tone":[[0,190],[.12,165],[.3,172],[.4,150],[.55,122],[.7,112],[.8,122],[.9,84],[1,60]],
"shapes":[
S("silhouette","paint","M10 291L3 274L0 226Q-1 200 10 186C28 164 72 134 128 115C168 102 208 96 246 96C304 96 356 95 408 88C462 54 524 17 590 5Q626 0 662 0C752 0 834 20 902 46C958 68 1000 84 1054 91L1148 96Q1163 97 1168 105L1176 119L1180.25 132L1178 148C1170 162 1167 178 1170 196L1177 212L1174 234L1160 262L1134 287L1015 291H145Z"),
S("splitter","carbon","M2 279L60 283L143 281V293H8Z"),
S("splitter_edge","edge","M3 279L60 283L143 281V282.6L60 284.8L4 281Z"),
S("grille_lower","jet","M-3 212C8 220 20 244 24 266L22 280H0Z"),
S("cheek_slot","jet","M20 203C40 200 58 200 68 206C78 214 72 238 48 268L40 270C58 240 66 222 58 214Q48 206 21 208Z"),
S("windscreen","glass","M409 90L406 86C460 52 522 14 588 2L584 12C530 23 476 54 424 88Z"),
S("dlo","jet","M416 97C462 62 520 29 578 18C626 10 690 10 736 21C784 32 822 48 843 65Q847 70 838 73C812 82 776 88 730 91L470 100Q424 102 416 97Z"),
S("glass_front","glass","M430 95C472 63 524 34 580 23C622 15 664 14 697 17L727 87C640 92 540 95 470 97Q440 98 430 95Z"),
S("glass_front_shine","glaze","M560 29C606 18 664 15 697 17L704 34C650 32 560 42 492 70Q524 44 560 29Z"),
S("glass_quarter","glass","M707 18C756 24 806 43 834 64Q838 68 832 70C806 79 776 83 737 86Z"),
S("glass_quarter_shine","glaze","M707 18C756 24 800 40 826 58Q770 38 714 34Z"),
S("backlight","glass","M812 14C880 32 950 60 1012 84L1012 89L998 88C940 70 880 46 812 25Z"),
S("louvre","jet","M786 20C850 36 920 64 984 86L966 85C900 64 850 44 790 25Z"),
S("vent","jet","M326 142Q328 130 344 128L374 126Q381 128 380 140C378 170 378 212 386 246Q388 256 380 257L364 258Q354 256 352 244C350 210 346 176 326 158Z"),
S("vent_wall","vent","M341 137L371 134C369 170 369 214 375 249L366 250C360 214 360 172 341 150Z"),
S("blade","jet","M334 116L344 108.5L375 104.5L371 111L338 118Z"),
S("blade_light","silver","M338 115.4L346 110L371 106.6L368.6 109.8L341 116Z"),
S("sill","carbon","M328 277L560 272L836 262L836 293H326Z"),
S("sill_edge_light","edge","M328 276.4L560 271.4L836 261.4V264L560 274L328 279Z"),
S("sill_facet","graph","M352 283L600 276L834 269V274L600 282L352 288Z"),
S("headlight","jet",side_lamp),
S("headlight_inner","lens","M25 180.5C42 162 82 142 128 134.5Q152 131 158 135.5C152 146 124 163 90 174Q50 184.5 25 180.5Z"),
S("headlight_drl","led_w","M19 182.5C56 190 94 180 122 164C146 151 160 142 161 134.5L156 135.5C152 143 140 150 118 161C90 174 56 184 19 182.5Z"),
S("headlight_projector","dark",circ(8.5,119,150)),
S("headlight_eye","led_w",circ(5.6,119,150)),
S("taillight","jet","M1081 122Q1084 116 1094 116L1182 117V148L1092 147Q1080 146 1080 136Z"),
S("taillight_bar","red_l","M1086 125Q1088 120.5 1095 120.5L1182 121V125L1096 125Q1091 125 1091 130V136Q1091 140 1096 140L1182 141V145L1094 144Q1086 143 1086 136Z"),
S("taillight_cells","redcell","M1094 128H1182V137.5H1094Z"),
S("bumper_vent","jet","M1140 184L1178 182V203L1156 202Q1144 196 1140 184Z"),
S("valance","carbon","M1010 292C1052 280 1082 256 1108 237Q1118 230 1132 229L1182 224V292Z"),
S("valance_edge_light","edge","M1024 286C1060 272 1086 250 1110 236.4Q1120 230 1133 229L1182 224V226L1134 231.4Q1120 233 1112 239C1088 254 1062 277 1024 288Z"),
S("reflector","reflex","M1128 238L1172 231L1170 236L1130 243Z"),
S("handle_shade","shade","M734 116L770 113Q770 124 764 125L740 126.5Q734 126 734 116Z"),
S("handle","handle","M734 113.5Q735 111 739 111L766 109Q770 109 769.5 112L768.6 118Q768 121 764 121L738 122.5Q733 122.5 733.4 119Z",edge="#0c2529"),
],
"lines":[
Ln("seam_hood","M32 172C70 144 120 122 180 112Q300 104 408 90"),
Ln("seam_door_front","M396 98C388 130 386 200 393 240Q397 262 418 265"),
Ln("door_floor","M418 265C520 262 620 262 690 254"),
Ln("seam_door_rear","M690 254C748 246 772 206 782 162Q790 122 764 106Q746 98 738 90"),
Ln("belt","M396 98L470 100L730 91L843 68",draw=False),
Ln("character","M400 128C500 122 620 120 720 108C780 98 840 90 930 88Q1040 94 1080 114",draw=False),
Ln("haunch","M772 104C826 88 900 86 960 94Q1040 104 1082 121","crease",draw=False),
Ln("scallop","M398 256C480 246 580 246 700 214","crease",width=.8),
Ln("seam_bumper_front","M66 215L143 209",width=.7),
Ln("seam_bumper_rear","M1006 152L1082 146",width=.7),
Ln("seam_quarter","M776 212L828 204",width=.7),
Ln("fuel_cap",circ(14,1034,124),width=.7),
Ln("arch_lip_front","M"+arch(235,98,276),"crease",width=.8),
Ln("arch_lip_rear","M"+arch(920,99,276),"crease",width=.8),
Ln("cheek_lip","M20 201C42 197 62 197 72 204C82 214 76 238 52 268","crease",width=.7),
Ln("deck_lip","M1054 91L1148 97Q1164 99 1174 116","ledge",width=.7),
Ln("bumper_ledge","M1182 206L1156 205Q1140 200 1134 184","ledge",width=.7),
Ln("vent_lip","M326 141Q328 128 344 126L376 124","crease",width=.7),
],
"cut":[{"id":"arch_front","d":"M"+arch(235,93,320)+"Z"},{"id":"arch_rear","d":"M"+arch(920,94,320)+"Z"}],
"light":[
Lt("M150 124C200 104 300 102 404 98C300 118 216 114 150 124Z",.75,4),
Lt("M610 3C700 -1 790 10 880 42C790 18 700 8 610 5Z",.6,2.5),
Lt("M776 106C840 84 920 84 976 94L1086 116C1000 106 890 98 776 130Z",.62,6),
Lt("M400 104L720 95L740 102L400 114Z",.32,4),
Lt("M402 136C520 128 660 128 770 122L770 180C640 196 520 200 402 196Z",-.24,14),
Lt("M396 262C470 244 590 244 700 220C650 252 560 258 440 262Z",.62,4),
Lt("M396 248C470 234 590 232 700 206L700 216C590 242 470 242 396 256Z",-.3,4),
Lt("M2 200Q40 196 140 176Q90 202 2 208Z",.5,4),
Lt("M82 222Q110 216 138 218Q110 236 76 250Z",.2,7),
Lt("M1014 168L1140 160L1150 186L1100 222L1022 236Z",-.22,9),
Lt("M1020 164Q1090 152 1172 152Q1100 160 1020 164Z",.45,3),
Lt("M1086 226Q1130 206 1178 206V214Q1130 216 1086 226Z",.45,3),
Lt("M142 190C156 150 190 128 235 128S318 150 330 190L324 192C312 156 280 138 235 138S160 156 150 192Z",.28,4),
Lt("M826 190C840 150 875 126 920 126S1000 150 1014 190L1008 192C996 156 960 137 920 137S846 156 834 192Z",.3,4),
],
"front":[
S("mirror_foot","jet","M424 98L452 97L462 90L440 86Z"),
S("mirror","body","M432 84C430 74 446 68 466 69Q484 70 487 78Q488 86 480 89Q458 94 440 91Q433 89 432 84Z"),
S("mirror_base","jet","M434 87.5Q460 91 486 83Q486 88 480 90Q458 95 440 92Q435 90 434 87.5Z"),
S("mirror_light","bodylight","M440 77Q456 71 476 74Q460 75 442 81Z")]}
lampF="M108 189C124 164 164 139 202 134Q222 132 224 143C222 158 200 176 172 184Q136 194 108 189Z"
def frontsil():
    h=[]
    r="Q92 0 118 8C140 16 160 58 174 88Q180 98 192 99C214 101 228 118 233 142Q238.12 164 238.12 188L236 236L229 280L214 291H"
    return "M0 0"+r+"-214L-229 280L-236 236L-238.12 188Q-238.12 164 -233 142C-228 118 -214 101 -192 99Q-180 98 -174 88C-160 58 -140 16 -118 8Q-92 0 0 0Z"
mF=[S("mirror_foot","jet","M178 97L196 93L214 88L222 94L198 103L180 104Z",sym=True),
S("mirror","body","M206 84C206 73 222 67 240 69Q260 71 262 81Q262 91 250 93Q226 97 212 94Q206 92 206 84Z",sym=True),
S("mirror_light","bodylight","M214 78Q230 71 252 75Q234 76 216 83Z",sym=True)]
front={
"tone":[[0,185],[.25,165],[.45,172],[.6,150],[.75,120],[.9,95],[1,60]],
"shapes":[S("silhouette","paint",frontsil()),
S("windscreen_seal","jet","M-168 93C-152 60 -134 28 -118 17Q0 5 118 17C134 28 152 60 168 93Q0 104 -168 93Z"),
S("windscreen","glass","M-160 90C-146 60 -130 32 -115 21Q0 10 115 21C130 32 146 60 160 90Q0 99 -160 90Z"),
S("windscreen_shine","glaze","M-114 22.5Q0 12 114 22.5Q126 34 134 47Q0 30 -134 47Q-126 34 -114 22.5Z"),
S("wipers","jet","M-120 91Q-40 82 20 91L18 94Q-40 86 -118 95ZM8 92Q70 82 126 90L126 94Q70 86 8 96Z"),
S("grille_lower","mesh","M-166 262C-140 226 -80 212 0 212S140 226 166 262Q168 272 154 274Q80 281 0 281T-154 274Q-168 272 -166 262Z",edge="#07090b"),
S("cheek_slot","jet","M136 206C168 199 198 198 212 204C224 212 216 242 194 274L186 275C204 244 210 222 202 213Q190 206 137 210Z",sym=True),
S("splitter","carbon","M0 286Q120 287 170 283L232 274L230 292H0Z",sym=True),
S("splitter_edge","edge","M0 285.4Q120 286.4 170 282.4L232 273.4V275.4L170 284.4Q120 288 0 287.4Z",sym=True),
S("headlight","jet",lampF,sym=True),
S("headlight_inner","lens","M116 186.5C132 166 166 144 202 138.5Q216 137 219 144C216 156 196 171 170 179.5Q138 189 116 186.5Z",sym=True),
S("headlight_fin","glaze","M134 182L172 160L186 164L164 177Z",sym=True),
S("headlight_drl","led_w","M112 188.4C146 192 182 182 202 168C218 157 223 146 218 139L213.5 139.5C217 147 211 155 198 164.5C178 178 146 187.5 112 188.4Z",sym=True),
S("headlight_projector","dark",circ(12.5,188,156),sym=True),
S("headlight_ring","silver",circ(10.5,188,156),sym=True),
S("headlight_eye","led_w",circ(8,188,156),sym=True),
S("badge","silver",circ(6.5,0,196)),S("badge_core","graph",circ(4.6,0,196)),
S("sensor","jet",circ(2.4,0,222))],
"lines":[
Ln("seam_hood","M0 181C52 181 88 176 122 171M174 92Q196 110 204 134",sym=True),
Ln("rib_outer","M118 99C108 124 100 146 92 170","crease",sym=True,width=.9),
Ln("rib_inner","M64 100C58 124 46 150 40 168","crease",sym=True,width=.6),
Ln("cheek","M132 203C168 195 202 194 215 201C230 211 222 244 198 276","crease",sym=True),
Ln("grille_brow","M0 209C84 209 144 223 171 261",'ledge',sym=True,width=.8),
Ln("seam_bumper","M216 214L238 209",sym=True,width=.7)],
"light":[
Lt("M-40 100H40L26 172H-26Z",-.16,10),
Lt("M72 100L118 99Q104 134 86 172Q66 168 58 150Z",.36,6,sym=True),
Lt("M122 101L170 98Q150 130 104 164L96 168Z",-.24,5,sym=True),
Lt("M176 102Q204 104 218 124L200 130Q160 134 118 164Q150 122 176 102Z",.62,5,sym=True),
Lt("M-110 186Q0 190 110 186L130 196Q0 212 -130 196Z",.5,6),
Lt("M-120 212Q0 198 120 212L150 232Q100 208 0 206T-150 232Z",-.2,4),
Lt("M160 218Q184 212 198 217Q198 240 184 264Q182 236 160 218Z",.32,4,sym=True),
Lt("M222 150L236 150V250L226 262Z",-.25,6,sym=True),
Lt("M-150 277Q0 285 150 277V281Q0 288 -150 281Z",.5,1.5),
Lt("M-100 3Q0 -2 100 3V7Q0 2 -100 7Z",.6,2)],
"behind":[S("tyre","tyre","M168 282H229.5V312Q229.5 320 222 320H176Q168 320 168 312Z",sym=True),S("tread","jet","M182 288H184V320H182ZM197 288H199V320H197ZM212 288H214V320H212Z",sym=True)],
"front":mF}
def rearsil():
    r="Q88 0 112 8C132 16 152 52 166 80Q174 93 192 95C216 97 230 112 235 138Q238.12 158 238.12 184L236 236L228 280L214 291H"
    return "M0 0"+r+"-214L-228 280L-236 236L-238.12 184Q-238.12 158 -235 138C-230 112 -216 97 -192 95Q-174 93 -166 80C-152 52 -132 16 -112 8Q-88 0 0 0Z"
louv="".join(f"M{f(110+4.6*i)} {f(29+9*i)}L{f(121+4.8*i)} {f(32+9*i)}L{f(122.6+4.8*i)} {f(35.6+9*i)}L{f(111.4+4.6*i)} {f(33+9*i)}Z" for i in range(6))
rear={
"tone":[[0,185],[.22,160],[.3,175],[.45,150],[.6,128],[.75,105],[1,60]],
"shapes":[S("silhouette","paint",rearsil()),
S("backlight_seal","jet","M-106 21Q0 13 106 21Q122 24 130 40L152 80Q154 86 146 87Q0 94 -146 87Q-154 86 -152 80L-130 40Q-122 24 -106 21Z"),
S("backlight","glass","M-100 26Q0 18 100 26L124 82Q0 89 -124 82Z"),
S("backlight_shine","glaze","M-99 27Q0 19 99 27L108 45Q0 34 -108 45Z"),
S("louvres","graph",louv,sym=True),
S("taillight_panel","jet","M0 119H110L130 115L222 113Q234 114 235 124L234 140Q232 148 222 148L146 147Q132 146 118 138L104 133H0Z",sym=True),
S("tail_bar","edge","M0 126H112V127.6H0Z",sym=True),
S("tail_lip","graph","M0 119H112V121H0Z",sym=True),
S("taillight","redcell","M90 121.5L222 116Q230 117 230.5 125L231 138Q229 144 222 144L146 143Q138 142 130 135L118 126H90Z",sym=True),
S("taillight_cells","reflex","".join(f"M{f(150+6*i)} 130H{f(153+6*i)}L{f(151+6*i)} 137H{f(148+6*i)}Z" for i in range(12)),sym=True),
S("taillight_bar","red_l",ribbon([(88,122.6),(140,121.4),(218,119.2),(225.5,120.6),(228,126),(228,136),(225,140.6),(219,141.6),(148,140.4),(138,137),(122,124)],[4.4,5,5.6,5.6,5.6,5.6,5.6,5.6,5.4,5.2,4.6]),sym=True),
S("taillight_glow","red_h",ribbon([(94,122.3),(140,121),(218,118.8),(225,120.4)],[.8,1.7,1.7,1]),sym=True),
S("taillight_glow_low","red_h",ribbon([(220,142),(148,140.8),(138,137.2)],[1,1.6,1]),sym=True),
S("badge","silver",circ(6.5,0,152)),S("badge_core","graph",circ(4.6,0,152)),
S("bumper_vent","mesh","M160 184L229 178Q230 196 220 203L182 204Q168 198 160 184Z",sym=True,edge="#07090b"),
S("valance","carbon","M0 226H156Q184 225 200 238Q216 256 232 286V292H0Z",sym=True),
S("valance_edge_light","edge","M0 225.4H156Q185 224.4 201 237.4Q217 255 232 284V287Q214 256 199 240Q184 228 156 228H0Z",sym=True),
S("reflector","reflex","M104 234H176L186 240H110Z",sym=True),
S("diffuser","jet","M0 236H92L104 246H186L206 278L200 292H0Z",sym=True),
S("diffuser_step","carbon","M150 241H186L200 262L196 266L182 246H150Z",sym=True),S("diffuser_fins","graph","M104 246H109L116 292H107ZM136 246H141L151 292H142ZM168 246H173L187 292H178Z",sym=True),
S("exhaust_surround","carbon","M0 238H72Q80 239 78 246L66 276Q63 281 56 281H0Z",sym=True),
S("exhaust_tip","silver","M4 244H64Q71 244 69 251L61 270Q59 275 53 275H10Q4 275 4 269Z",sym=True),
S("exhaust_hole","jet","M8.4 248H60Q65 248 63.6 252L57 267.6Q55.6 271 51.6 271H12.6Q8.4 271 8.4 267Z",sym=True),
S("exhaust_depth","graph","M12 262H56.4L55 266Q54 268.6 51 268.6H14Q12 268.6 12 266Z",sym=True)],
"lines":[
Ln("seam_boot","M154 84Q170 96 172 114M0 113H172",sym=True,width=.8),
Ln("deck_lip","M0 107H150Q190 106 226 112","crease",sym=True,width=.8),
Ln("plate_recess","M0 164H80Q88 164 92 170L102 192Q104 198 96 198H0",'ledge',sym=True,width=.8),
Ln("bumper_ledge","M0 208H150Q206 210 224 201Q233 190 234 147","crease",sym=True),
Ln("vent_brow","M154 182Q190 178 232 174",'ledge',sym=True,width=.7),
Ln("seam_bumper","M231 146L238 147",sym=True,width=.7)],
"light":[
Lt("M-150 92Q0 98 150 92L160 104H-160Z",.42,4),
Lt("M174 98Q206 96 224 112L178 110Z",.7,4,sym=True),
Lt("M112 14Q138 36 164 82L156 80Q134 36 112 14Z",.45,2.5,sym=True),
Lt("M-220 151H220V160H-220Z",.34,4),
Lt("M-90 168H90L98 194H-98Z",-.28,6),
Lt("M104 168L160 166L176 200H112Z",-.14,8,sym=True),
Lt("M-190 209Q0 211 190 209L200 217H-200Z",.45,4),
Lt("M206 212L234 206L232 262Q220 244 206 232Z",-.18,6,sym=True),
Lt("M-100 3Q0 -2 100 3V7Q0 2 -100 7Z",.6,2)],
"behind":[S("tyre","tyre","M160.5 284H234.5V312Q234.5 320 227 320H168Q160.5 320 160.5 312Z",sym=True),S("tread","jet","M176 288H178V320H176ZM196 288H198V320H196ZM216 288H218V320H216Z",sym=True)],
"front":mF}
# the lamp loop needs its mirrored copy and an even-odd hole
for s in rear["shapes"]:
    if s.pop("rule",0): s["sym"]=True
topsil=lambda:"M0 0C0 -92 8 -140 40 -178C72 -214 136 -234 230 -235C330 -235 400 -224 520 -221C640 -219 740 -224 820 -234Q870 -238.12 930 -238.12C1040 -238 1110 -226 1146 -196Q1180.25 -160 1180.25 0Q1180.25 160 1146 196C1110 226 1040 238 930 238.12Q870 238.12 820 234C740 224 640 219 520 221C400 224 330 235 230 235C136 234 72 214 40 178C8 140 0 92 0 0Z"
tl="".join(f"M{f(836+27*i)} {f(110+3.6*i)}L{f(853+27*i)} {f(112.4+3.6*i)}L{f(849+27*i)} {f(121+4.4*i)}L{f(832+27*i)} {f(118+4.4*i)}Z" for i in range(1,6))
top={
"tone":[[0,120],[.12,150],[.5,160],[.88,150],[1,120]],
"shapes":[S("silhouette","paint",topsil()),
S("windscreen_seal","jet","M424 176C384 120 372 60 372 0S384 -120 424 -176Q500 -150 580 -122C562 -80 556 -40 556 0S562 80 580 122Q500 150 424 176Z"),
S("windscreen","glass","M428 167C391 114 380 58 380 0S391 -114 428 -167Q500 -143 570 -118C554 -78 549 -40 549 0S554 78 570 118Q500 143 428 167Z"),
S("windscreen_shine","glaze","M568 -117C553 -78 548 -40 548 0S553 78 568 117L536 128C516 84 510 40 510 0S516 -84 536 -128Z"),
S("wipers","jet",ribbon([(389,-10),(393,-60),(405,-105),(424,-146)],[4,4,3.4,2.4])+ribbon([(414,128),(400,90),(393,50),(390,8)],[4,4,3.4,2.4])),
S("backlight_seal","jet","M812 -106Q802 0 812 106Q826 118 1000 152Q1014 150 1016 140Q1026 0 1016 -140Q1014 -150 1000 -152Q826 -118 812 -106Z"),
S("backlight","glass","M818 -100Q810 0 818 100L1006 124Q1016 0 1006 -124Z"),
S("backlight_shine","glaze","M819 -99Q811 0 819 99L856 104Q846 0 856 -104Z"),
S("louvres","graph",tl,sym=True),
S("dlo","jet","M418 180C500 154 580 134 660 132C740 132 800 150 844 176Q780 192 700 194Q540 198 418 184Z",sym=True),
S("glass_front","glass","M432 181C510 157 590 139 690 137L722 189Q560 194 432 181Z",sym=True),
S("glass_quarter","glass","M701 138C750 142 796 156 832 174Q790 185 733 188Z",sym=True),
S("headlight","jet","M15 112C32 136 70 160 110 178Q150 196 166 212Q150 218 118 212C70 202 34 176 15 112Z",sym=True),
S("headlight_inner","lens","M23 126C42 146 76 166 108 181Q142 196 156 210Q140 212 118 207C74 197 40 172 23 126Z",sym=True),
S("headlight_drl","led_w","M17 118C34 176 72 202 118 210Q146 215 162 211L156 208Q142 210 120 205C76 196 41 172 17 118Z",sym=True),
S("headlight_projector","dark",circ(9,118,194),sym=True),
S("headlight_eye","led_w",circ(6,118,194),sym=True),
S("tail_bar","jet","M1164 0V104L1172 104Q1177 60 1177 0Z",sym=True),
S("taillight","red_l","M1082 224Q1128 214 1148 190Q1168 164 1172 100L1164 104Q1158 160 1140 182Q1118 206 1082 218Z",sym=True),
S("blade_light","silver","M340 228L372 223V226L342 231Z",sym=True)],
"lines":[
Ln("seam_hood","M42 0C42 60 46 96 60 132M166 210C240 214 340 206 420 182",sym=True),
Ln("rib_outer","M62 98C170 112 300 126 398 128","crease",sym=True,width=.9),
Ln("rib_inner","M70 44C170 52 280 62 378 66","crease",sym=True,width=.6),
Ln("seam_door_front","M418 182L396 226",sym=True),
Ln("seam_door_rear","M736 190L764 206L782 230",sym=True),
Ln("roof_edge","M582 124C660 116 740 112 806 108",sym=True,width=.6),
Ln("seam_boot","M1010 151Q1060 164 1100 168Q1140 170 1158 166M1160 0V166",sym=True,width=.8),
Ln("deck_lip","M1148 0Q1148 110 1134 180","crease",sym=True,width=.7)],
"light":[
Lt("M60 104C170 118 300 132 396 136L404 152Q240 160 90 138Z",-.26,6,sym=True),
Lt("M60 72C170 70 290 76 372 76L388 122Q240 114 60 72Z",.4,6,sym=True),
Lt("M56 -36H372V36H56Z",-.12,14),
Lt("M120 176C200 200 300 196 400 178L400 190C300 212 220 214 160 204Z",.62,6,sym=True),
Lt("M16 -110Q6 0 16 110Q30 0 16 -110Z",.6,5),
Lt("M584 96Q700 104 804 94Q700 60 584 96Z",.6,6,sym=True),
Lt("M780 214C870 184 990 184 1096 204C990 206 880 210 780 214Z",.8,5,sym=True),
Lt("M850 160C920 170 1000 176 1100 176L1090 190C1000 184 920 184 850 186Z",-.2,6,sym=True),
Lt("M1026 138Q1090 150 1138 132Q1146 80 1146 40Q1110 110 1026 118Z",.45,6,sym=True)],
"behind":[],
"front":[S("mirror_foot","jet","M428 186L450 188L458 214L442 214Z",sym=True),
S("mirror","body","M434 212C444 204 474 206 486 214Q488 240 478 254Q466 266 450 260Q434 246 434 212Z",sym=True),
S("mirror_light","bodylight","M442 218Q440 238 454 254Q444 236 448 218Z",sym=True)]}
# wheel: five arms, each a straight blade and a cranked one that meet at the hub
blade=[(-1.8,-12),(-4,-28),(-8.5,-47),(-13.5,-65.6)]
crank=[(2.6,-12),(3.4,-24),(7,-34),(14.5,-43),(20.5,-53),(25.5,-62)]
bridge=[(7.8,-17.5),(9.6,-15.6),(12.4,-14.6)]
def smooth(p,n=5):
    o=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for k in range(n):
            t=k/n;o.append(tuple(.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in(0,1)))
    return o+[p[-1]]
def arm(p,w0,w1):
    q=smooth(p);return ribbon(q,[w0+(w1-w0)*i/(len(q)-1) for i in range(len(q))])
W=[S("tyre","tyre",circ(85.5)),S("tyre_wall","tyrewall",circ(80)),S("tyre_bead","tyre",circ(72)),S("rim","silver",circ(69.5)),S("rim_in","graph",circ(67.4)),S("barrel","jet",circ(65)),
S("disc","disc",circ(47)),S("disc_ring","dark",circ(27)),S("disc_hole","jet",circ(1.3,0,-41)+circ(1.3,7,-34),repeat=12),
S("caliper","graph","M30 -36Q48 -18 48 0T32 34L24 26Q34 14 34 0T22 -28Z")]
W+=[S("arm_side","vent",arm(crank,11,9)+arm(blade,11,9),repeat=5),S("crank_edge","graph",arm(crank,6.4,7.2),repeat=5),S("blade_edge","graph",arm(blade,6.4,7.2),repeat=5),
S("crank","silver",arm(crank,2.4,4.2),repeat=5),S("blade","silver",arm(blade,2.4,4.2),repeat=5)]
W+=[S("hub","vent",circ(14.5)),S("bolt","jet",circ(1.9,0,-10.4),repeat=5),S("cap","jet",circ(6.6)),S("cap_ring","silver",circ(5)),S("cap_core","graph",circ(4))]
A="2026-12-23"
F=lambda v:{"value":v,"source":"Fran","asked":A}
car={"name":"CTA Toscana","year":2016,"body":"coupe2","unit_mm":4,"fuel_side":"right","colors":96,"paint":"#17616a",
"dims":{"length":4721,"width":1905,"height":1280,"wheelbase":2740,"front_overhang":940,"rear_overhang":1041,"front_track":1590,"rear_track":1580,"tyre_diameter":684,"tyre_width":245,"rear_tyre_width":295,"pillar_b":40},
"decisions":{"wheel_flares":F("none, integrated arch lips on both axles"),"headlight":F("modelled hollow, projector inside a real recess under a flush clear cover, nothing stands proud"),"taillight":F("painted flush"),
"size":{"value":"Aston Martin DBS V12 coupe","source":"Carried over from the design made earlier the same day, which credits Fran","asked":A},
"modelled":{"value":"Not asked yet. Settle before modelling","source":"open"}},
"volume":{"source":"estimated from the renders, [height, half width] mm",
"front_axle":[[832,0],[836,180],[850,330],[838,470],[858,600],[880,720],[866,800],[810,870],[720,920],[600,940],[480,942]],
"b_pillar":[[1278,0],[1268,250],[1236,430],[1190,505],[1080,580],[960,660],[925,745],[880,820],[790,865],[660,884],[480,872],[320,850],[180,860]],
"rear_axle":[[1090,0],[1080,240],[1040,420],[960,560],[930,660],[938,760],[905,850],[820,915],[700,946],[560,952]],
"notes":["The bonnet sinks between two ribs and rises again to the wing crowns.","A tall vent behind the front wheel opens into the hollow of the door.","The cabin tapers in plan and the haunches swell out beside it.","The tail is hollow between the lamp band and the bumper."]},
"views":{"side":side,"front":front,"rear":rear,"top":top},
"parts":{"headlight_front":{"from":"front","box":[104,130,124,64],"clip":["headlight"]},"headlight_side":{"from":"side","box":[20,124,148,66],"clip":["headlight"]},
"taillight_rear":{"from":"rear","box":[0,110,238,41],"clip":["taillight_panel"]},"taillight_side":{"from":"side","box":[1077,113,104,38],"clip":["taillight"]},
"wheel":{"box":[-87,-87,174,174],"shapes":W}},
"density":{"side":128,"top":128,"front":192,"rear":192},
"absent":{"glass_rear":"Two-door coupe. The fixed quarter glass follows the door glass","seam_door_split":"One door per side, closed by seam_door_rear","seam_hatch":"Separate boot lid under a fixed rear glass, see seam_boot"},
"sources":{"dimensions":"Aston Martin DBS V12 coupe, 4721 x 1905 x 1280 mm without mirrors","assumptions":"Axle position, pillar, tyre diameter and volume sections are estimates","fuel_cap":"Neither concept shows one on either flank. Its place on the right rear wing is a proposal"},
"materials":{"jet":"#090c10","glass":"#1f2a33","glaze":"#465662","lens":"#7d8a94","led_w":"#f6fcff","dark":"#1c2229","silver":"#c3cad0","graph":"#33383e","carbon":"#1a1d21","edge":"#737a81","vent":"#1d2429","red_l":"#ff3426","red_h":"#ff9a80","redcell":"#4a0d13","reflex":"#8a1b1e","tyre":"#17191b","tyrewall":"#26282b","disc":"#5c6167","body":"#a6a6a6","bodylight":"#e2e2e2"}}
import re
def expand(d):
    """Write smooth S curves as plain C, the only cubic the skill reads."""
    t=re.findall(r'[A-Za-z]|-?\d*\.?\d+',d);out=[];i=0;p=(0,0);c=None;cmd=None
    n={"M":2,"L":2,"H":1,"V":1,"C":6,"S":4,"Q":4,"T":2,"Z":0}
    while i<len(t):
        if t[i].isalpha(): cmd=t[i];i+=1
        a=[float(q) for q in t[i:i+n[cmd]]];i+=n[cmd];k=cmd
        if cmd=="S":
            r=(2*p[0]-c[0],2*p[1]-c[1]) if c else p
            a=[*r,*a];k="C"
        out.append(k+" ".join(map(f,a)))
        c=(a[2],a[3]) if k=="C" else None
        if k=="H":p=(a[0],p[1])
        elif k=="V":p=(p[0],a[0])
        elif a:p=(a[-2],a[-1])
        if cmd=="M":cmd="L"
    return "".join(out)
def walk(o):
    for v in (o.values() if isinstance(o,dict) else o):
        if isinstance(v,(dict,list)): walk(v)
    if isinstance(o,dict) and "d" in o: o["d"]=expand(o["d"])
walk(car["views"]);walk(car["parts"])
json.dump(car,open("car.json","w"),indent=1)
