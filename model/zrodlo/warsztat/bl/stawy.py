# polozenia stawow nowej postaci (lewa strona, x>0; y gora, z przod), metry
import json
M=json.load(open('../rig/human-muscle-rig.json'))
C={'root':(0,0,0),'pelvis':(0,.935,-.015),'spine_01':(0,1.0,-.03),'spine_02':(0,1.065,-.03),'spine_03':(0,1.135,-.035),'spine_04':(0,1.215,-.045),'spine_05':(0,1.31,-.06),'neck_01':(0,1.445,-.045),'neck_02':(0,1.495,-.025),'head':(0,1.545,-.01)}
L={'clavicle':(.02,1.41,.03),'scapula':(.05,1.32,-.07),'upper_arm':(.203,1.365,-.027),'forearm':(.288,1.102,-.047),'radius':(.297,1.085,-.04),'hand':(.361,.895,.028),
'index_01':(.376,.825,.090),'index_02':(.371,.772,.097),'index_03':(.362,.747,.097),'middle_01':(.384,.823,.063),'middle_02':(.385,.768,.068),'middle_03':(.372,.740,.068),
'ring_01':(.385,.820,.036),'ring_02':(.386,.772,.034),'ring_03':(.374,.750,.034),'little_01':(.381,.816,.008),'little_02':(.382,.780,.004),'little_03':(.371,.765,.004),
'thumb_01':(.346,.876,.052),'thumb_02':(.327,.838,.093),'thumb_03':(.318,.816,.107),
'thigh':(.095,.905,-.008),'shin':(.113,.512,-.004),'foot':(.140,.085,-.055),'toes':(.152,.025,.075)}
T={'index':(.355,.727,.097),'middle':(.358,.712,.068),'ring':(.357,.727,.033),'little':(.350,.748,.003),'thumb':(.312,.793,.117)}
def poz(n):
    b=n[:-2] if n[-2:] in('_l','_r') else n
    for k in('_ease1','_ease2'): b=b.replace(k,'')
    if b in C: return C[b]
    x,y,z=L[b]; return (x if n.endswith('_l') else -x,y,z)
JN=[j['name'] for j in M['joints']]; PAR=[None if j['parent'] is None else JN.index(j['parent']) for j in M['joints']]
if __name__=='__main__': json.dump({'stawy':{n:poz(n) for n in JN},'konce':T,'AC':(.168,1.425,-.02)},open('stawy.json','w'))
