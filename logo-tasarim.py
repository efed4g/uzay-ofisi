#!/usr/bin/env python3
"""Uzay ofisi kedi logosu: parametrik geometri ve SVG ciktilari.

Tum kenarlar dogru parcalari ve cember yaylarindan olusur. Ardisik parcalar
teget baglanir (G1); bilincli sivri koseler 'K' dugumleriyle isaretlenir.
Koordinat birimi, referans gorselin 1254 px tuvalidir; y asagi dogru artar,
aci (derece) ekran koordinatinda atan2(dy, dx) ile olculur.
Kullanim: py -3 logo-tasarim.py [cikti_klasoru]
"""
import json
import math
import os
import sys

# ---------------------------------------------------------------- parametreler
PRM = {
    "renk": {"turuncu": "#F47F3E", "krem": "#FCE6BF", "lacivert": "#0A1022"},
    "g": 17.0,                      # ortak kesik genisligi (kuyruk halkalari)
    "kuyruk": {
        "Co": [681.0, 733.5, 514.0],    # dis kenar cemberi: merkez x, y, yaricap
        "Ci": [722.0, 779.0, 495.2],    # ic kenar cemberi
        "uc_aci_Ci": -70.9,             # uc noktasinin Ci merkezine gore acisi
        "theta_t": -83.0,               # uc cemberinin Co'ya teget oldugu aci
        "halka_r": 52.0,                # halka kesigi ic yay yaricapi
        "halka_rq": 463.8,              # halka merkezlerinin Co merkezine uzakligi
        "halka_aci": [-94.85, -87.85, -82.25],
        "halka_renk": ["turuncu", "turuncu", "krem", "krem"],
    },
    "yildiz": {"c": [598.0, 453.0], "s": 67.0, "uc_yari_aci": 11.0, "ic_r": 12.0},
    "goz": {"c": [937.5, 453.0], "yari_boy": 18.5, "yari_en": 7.0, "aci": 8.5},
    # Kucuk boy (48 px ve alti): daha iri ve dolgun yildiz.
    "kucuk_boy_yildiz": {"c": [585.0, 470.0], "s": 92.0, "uc_yari_aci": 18.0, "ic_r": 20.0},
}

# ---------------------------------------------------------------- vektor araclari


def v_add(a, b): return (a[0] + b[0], a[1] + b[1])
def v_sub(a, b): return (a[0] - b[0], a[1] - b[1])
def v_mul(a, k): return (a[0] * k, a[1] * k)
def dot(a, b): return a[0] * b[0] + a[1] * b[1]
def cross(a, b): return a[0] * b[1] - a[1] * b[0]
def norm(a): return math.hypot(a[0], a[1])
def hv(h): return (math.cos(math.radians(h)), math.sin(math.radians(h)))
def ang(v): return math.degrees(math.atan2(v[1], v[0]))
def wrap(a): return (a + 180.0) % 360.0 - 180.0
def on_circle(c, r, a): return v_add(c[:2], v_mul(hv(a), r))


def circle_x(c1, r1, c2, r2):
    """Iki cemberin kesisim noktalarini dondurur."""
    d = norm(v_sub(c2, c1))
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
    h = math.sqrt(max(r1 * r1 - a * a, 0.0))
    u = v_mul(v_sub(c2, c1), 1 / d)
    m = v_add(c1, v_mul(u, a))
    p = (-u[1], u[0])
    return [v_add(m, v_mul(p, h)), v_sub(m, v_mul(p, h))]

# ---------------------------------------------------------------- parca ureticileri


def seg_line(p0, p1):
    return {"t": "L", "p0": p0, "p1": p1, "h0": ang(v_sub(p1, p0)), "h1": ang(v_sub(p1, p0))}


def seg_arc_from(p, h, q):
    """p noktasindan h yonuyle cikip q'ya giden tek yay (gerekirse dogru)."""
    t = hv(h)
    c = v_sub(q, p)
    n = (-t[1], t[0])
    nc = dot(n, c)
    cc = dot(c, c)
    dev = wrap(ang(c) - h)
    if abs(dev) < 0.05:
        return seg_line(p, q)
    s = cc / (2 * nc)
    ctr = v_add(p, v_mul(n, s))
    return {"t": "A", "p0": p, "p1": q, "c": ctr, "r": abs(s),
            "sweep": 1 if cross(t, c) > 0 else 0, "large": 1 if abs(2 * dev) > 180 else 0,
            "h0": h, "h1": h + 2 * dev}


def seg_on_circle(p0, p1, ctr, sweep):
    """Verilen cember uzerinde p0'dan p1'e yay; sweep=1 aci artarak (ekranda saat yonu)."""
    r = norm(v_sub(p0, ctr))
    r1 = norm(v_sub(p1, ctr))
    assert abs(r - r1) < 0.05 * max(1.0, r) + 0.2, (r, r1)
    a0, a1 = ang(v_sub(p0, ctr)), ang(v_sub(p1, ctr))
    span = (a1 - a0) % 360 if sweep else (a0 - a1) % 360
    h0 = a0 + 90 if sweep else a0 - 90
    h1 = a1 + 90 if sweep else a1 - 90
    return {"t": "A", "p0": p0, "p1": p1, "c": ctr, "r": r, "sweep": sweep,
            "large": 1 if span > 180 else 0, "h0": h0, "h1": h1}


def biarc(p0, h0, p1, h1, tol=0.6):
    """Iki teget yayla (gerekirse tek yay ya da dogru) G1 baglanti."""
    v = v_sub(p1, p0)
    phi = ang(v)
    if abs(wrap(phi - h0)) < 0.05 and abs(wrap(phi - h1)) < 0.05:
        return [seg_line(p0, p1)]
    if abs(wrap(h0 + 2 * wrap(phi - h0) - h1)) < tol:
        return [seg_arc_from(p0, h0, p1)]
    t0, t1 = hv(h0), hv(h1)
    tt = v_add(t0, t1)
    cth = dot(t0, t1)
    vt, vv = dot(v, tt), dot(v, v)
    if abs(1 - cth) < 1e-9:
        d = vv / (4 * dot(v, t1))
    else:
        d = (-vt + math.sqrt(vt * vt + 2 * (1 - cth) * vv)) / (2 * (1 - cth))
    assert d > 0, ("biarc", p0, h0, p1, h1)
    q0, q1 = v_add(p0, v_mul(t0, d)), v_sub(p1, v_mul(t1, d))
    j = v_mul(v_add(q0, q1), 0.5)
    return [seg_arc_from(p0, h0, j), seg_arc_from(j, ang(v_sub(q1, q0)), p1)]

# ---------------------------------------------------------------- dugum zinciri
# P(x, y, h): teget gecis noktasi.  K(x, y, giris, cikis): bilincli kose.
# V(x, y, r): iki dogru arasindaki kose, r yaricapli teget pahla yuvarlanir.
# 'nxt' alani bir sonraki dugume giden parcayi zorlar: 'line', 'arc' ya da
# ('circ', merkez, sweep).


TOL_TEK_YAY = float(os.environ.get("TOL_TEK_YAY", "4.0"))   # tek yaya izin verilen yon sapmasi (derece)


def P(x, y, h, nxt="auto"): return {"k": "P", "p": (x, y), "hin": h, "hout": h, "nxt": nxt}
def K(x, y, hin, hout, nxt="auto"): return {"k": "K", "p": (x, y), "hin": hin, "hout": hout, "nxt": nxt}
def V(x, y, r): return {"k": "V", "p": (x, y), "r": r}


def expand(nodes):
    out = []
    n = len(nodes)
    for i, nd in enumerate(nodes):
        if nd["k"] != "V":
            out.append(nd)
            continue
        if nd["r"] == 0:                       # yuvarlatilmamis kose
            vtx, prv, nxt = nd["p"], nodes[i - 1]["p"], nodes[(i + 1) % n]["p"]
            out.append(K(*vtx, ang(v_sub(vtx, prv)), ang(v_sub(nxt, vtx)), nxt="line"))
            continue
        vtx, prv, nxt = nd["p"], nodes[i - 1]["p"], nodes[(i + 1) % n]["p"]
        u1 = v_mul(v_sub(vtx, prv), 1 / norm(v_sub(vtx, prv)))
        u2 = v_mul(v_sub(nxt, vtx), 1 / norm(v_sub(nxt, vtx)))
        defl = abs(wrap(ang(u2) - ang(u1)))
        dd = nd["r"] * math.tan(math.radians(defl) / 2)
        t1, t2 = v_sub(vtx, v_mul(u1, dd)), v_add(vtx, v_mul(u2, dd))
        out.append(P(t1[0], t1[1], ang(u1), nxt="arc"))
        out.append(P(t2[0], t2[1], ang(u2), nxt="line"))
    return out


def chain(nodes, closed=True, name=""):
    nodes = expand(nodes)
    segs, kinks = [], []
    n = len(nodes)
    carry = None
    last = n if closed else n - 1
    for i in range(last):
        a, b = nodes[i], nodes[(i + 1) % n]
        # P dugumunde bir onceki parcanin bitis yonu devralinir; boylece tek yayla
        # gecilen yerlerde de teget sureklilik korunur (dugum yonu yalniz hedeftir).
        h0 = a["hout"] if (a["k"] == "K" or carry is None) else carry
        nx = a["nxt"]
        if nx == "line":
            s = [seg_line(a["p"], b["p"])]
            if a["k"] == "P" and abs(wrap(s[0]["h0"] - h0)) > 0.5:
                kinks.append((name, i, a["p"], "line", round(wrap(s[0]["h0"] - h0), 2)))
        elif nx == "arc":
            s = [seg_arc_from(a["p"], h0, b["p"])]
        elif isinstance(nx, tuple) and nx[0] == "circ":
            s = [seg_on_circle(a["p"], b["p"], nx[1], nx[2])]
        else:
            s = biarc(a["p"], h0, b["p"], b["hin"], tol=TOL_TEK_YAY)
        segs += s
        carry = s[-1]["h1"]
        if b["k"] == "K" and abs(wrap(carry - b["hin"])) > TOL_TEK_YAY + 0.1:
            kinks.append((name, i + 1, b["p"], "in", round(wrap(carry - b["hin"]), 2)))
    return segs, kinks


def d_of(segs, prec=2):
    f = lambda v: f"{v:.{prec}f}".rstrip("0").rstrip(".")
    out = [f"M{f(segs[0]['p0'][0])} {f(segs[0]['p0'][1])}"]
    for s in segs:
        x, y = s["p1"]
        if s["t"] == "L":
            out.append(f"L{f(x)} {f(y)}")
        else:
            out.append(f"A{f(s['r'])} {f(s['r'])} 0 {s['large']} {s['sweep']} {f(x)} {f(y)}")
    return " ".join(out) + "Z"

# ---------------------------------------------------------------- kuyruk


def tail_geometry():
    k = PRM["kuyruk"]
    g = PRM["g"]
    Co, Ci = k["Co"], k["Ci"]
    T = on_circle(Ci, Ci[2], k["uc_aci_Ci"])
    # Uc cemberi: Co'ya theta_t acisinda icten teget ve T'den gecer.
    u = hv(k["theta_t"])
    D = v_add(v_sub(Co[:2], T), v_mul(u, Co[2]))
    Rt = dot(D, D) / (2 * dot(D, u))
    Ot = v_add(Co[:2], v_mul(u, Co[2] - Rt))
    Tt = on_circle(Co, Co[2], k["theta_t"])          # Co -> uc cemberi gecis noktasi
    Cot = [Ot[0], Ot[1], Rt]

    def outer_hit(c, r):
        """Halka cemberinin dis kenarla (Co ya da uc cemberi) uca yakin kesisimi."""
        best = max(circle_x(Co[:2], Co[2], c, r), key=lambda p: ang(v_sub(p, Co[:2])))
        if ang(v_sub(best, Co[:2])) > k["theta_t"]:
            best = max(circle_x(Ot, Rt, c, r), key=lambda p: ang(v_sub(p, Co[:2])))
        return best

    def inner_hit(c, r):
        return max(circle_x(Ci[:2], Ci[2], c, r), key=lambda p: ang(v_sub(p, Co[:2])))

    rings = []
    for a in k["halka_aci"]:
        Q = on_circle(Co, k["halka_rq"], a)
        r0, r1 = k["halka_r"], k["halka_r"] + g
        rings.append({"Q": Q, "r0": r0, "r1": r1,
                      "o0": outer_hit(Q, r0), "i0": inner_hit(Q, r0),
                      "o1": outer_hit(Q, r1), "i1": inner_hit(Q, r1)})
    return {"T": T, "Cot": Cot, "Tt": Tt, "rings": rings}


def outer_run(p_from, p_to, toward_tip, geo):
    """Dis kenar boyunca yay(lar): Co ile uc cemberi arasindaki gecisi boler."""
    Co = PRM["kuyruk"]["Co"]
    th = PRM["kuyruk"]["theta_t"]
    Ot = geo["Cot"][:2]
    af, at = ang(v_sub(p_from, Co[:2])), ang(v_sub(p_to, Co[:2]))
    sw = 1 if toward_tip else 0
    center = lambda a: Co[:2] if a <= th + 1e-9 else Ot
    if (af - th) * (at - th) < 0:
        return [seg_on_circle(p_from, geo["Tt"], center(af), sw),
                seg_on_circle(geo["Tt"], p_to, center(at), sw)]
    return [seg_on_circle(p_from, p_to, center((af + at) / 2), sw)]


def ring_arc(p0, p1, Q):
    """Halka kesigi yayi: iki kenar arasinda, uc tarafina dogru kisa yay."""
    a0, a1 = ang(v_sub(p0, Q)), ang(v_sub(p1, Q))
    sw = 1 if wrap(a1 - a0) > 0 else 0
    return seg_on_circle(p0, p1, Q, sw)


def tail_pieces(geo, body_hidden, rings=None, colors=None):
    """Kuyruk ana parcasi ve uc halkalari; hepsi ayni donus yonunde."""
    k = PRM["kuyruk"]
    Co, Ci = k["Co"], k["Ci"]
    r = rings if rings is not None else geo["rings"]
    colors = colors or k["halka_renk"]
    pieces = []
    # Ana parca: dis kenar uctan uzaklasarak, alt kivrim, gizli kapanis, ic kenar.
    x1o, x1i = r[0]["o0"], r[0]["i0"]
    a_left = -150.0
    pL = on_circle(Co, Co[2], a_left)
    ci_join = on_circle(Ci, Ci[2], -147.0)
    H = body_hidden["H"]
    nodes = [
        K(*x1o, 0, ang(v_sub(x1o, Co[:2])) - 90, nxt=("circ", Co[:2], 0)),
        P(*pL, a_left - 90),
        P(183, 680, 90),
        P(235, 851, 57),
        P(334, 944, 29),
        P(406, 965, 0),
        P(460, 939, -48),
        K(500, 893, -55, 0, nxt="line"),
        K(*H, 0, 0, nxt="line"),
        P(355, 912, ang(v_sub((355, 912), H))),
        P(287, 852, -126),
        P(253, 780, -106),
        P(243, 705, -90),
        P(*ci_join, -147.0 + 90, nxt=("circ", Ci[:2], 1)),
        K(*x1i, 0, 0, nxt="ring0"),
    ]
    segs, kinks = chain_with_rings(nodes, r, "kuyruk-ana")
    pieces.append({"ad": "kuyruk-ana", "renk": colors[0], "segs": segs, "kinks": kinks})
    # Halkalar
    for j in range(len(r)):
        start = r[j]
        if j + 1 < len(r):
            end = r[j + 1]
            s = outer_run(end["o0"], start["o1"], False, geo)
            s.append(ring_arc(start["o1"], start["i1"], start["Q"]))
            s.append(seg_on_circle(start["i1"], end["i0"], Ci[:2], 1))
            s.append(ring_arc(end["i0"], end["o0"], end["Q"]))
        else:
            T = geo["T"]
            s = outer_run(T, start["o1"], False, geo)
            s.append(ring_arc(start["o1"], start["i1"], start["Q"]))
            s.append(seg_on_circle(start["i1"], T, Ci[:2], 1))
        pieces.append({"ad": f"kuyruk-halka-{j + 1}", "renk": colors[j + 1], "segs": s, "kinks": []})
    return pieces


def chain_with_rings(nodes, rings, name):
    """Son dugumden ilk dugume halka yayiyla kapanan zincir."""
    body = [dict(n) for n in nodes]
    body[-1]["nxt"] = "auto"
    segs, kinks = chain(body[:-1], closed=False, name=name)
    last = body[-2]
    segs.append(seg_on_circle(last["p"], body[-1]["p"], last["nxt"][1], last["nxt"][2])
                if isinstance(last["nxt"], tuple) else biarc(last["p"], segs[-1]["h1"], body[-1]["p"], 0)[0])
    segs.append(ring_arc(body[-1]["p"], body[0]["p"], rings[0]["Q"]))
    return segs, kinks

# ---------------------------------------------------------------- govde


HEEL = (441.0, 988.0)   # arka ayak topugu kosesi; A noktasi bu dogrunun uzerinde


def body_nodes(A, sade=False):
    heel = HEEL
    nodes = [
        K(*A, 0, 118, nxt="line"),
        V(*heel, 16),                       # arka ayak topugu
        P(699, 988, 0), P(711, 977, -92), P(700, 960, -136), P(682, 950, -162), P(664, 947, -178),   # arka ayak parmagi
        P(610, 952, 173),
        K(556, 961, 172, -30),              # ayak ile uyluk arasindaki centik
        P(598, 929, -38), P(631, 897, -53), P(650, 861, -72), P(654.5, 834, -90),
        P(638, 790, -133), P(603, 771, -169), P(567, 771, 171), P(549, 776, 162), P(513, 794, 147),
        K(494, 807, 147, -55),              # uyluk kesiginin baslangic ucu
        P(522, 779, -35), P(540, 768, -27), P(594, 755, 0), P(648, 774, 43), P(669, 822, 90),
        K(667, 846, 100, -40),              # kesik karin boslugunda acilir
        P(708, 816, -40), P(718, 808, -42), P(726, 794, -68), P(758, 740, -49),
        K(789, 716, -38, 124),              # dirsek kesiginin ucu
        P(760, 754, 118), P(745, 790, 103), P(756.4, 844, 69.9),
        V(808.8, 988, 12),                  # arkadaki on ayagin topugu
        P(858, 988, 0), P(868.5, 979, -85), P(859, 966, -136), P(841, 958, -163), P(827, 945, -112),
        K(813, 887, -104, 62),              # on bacaklar arasi boslugun ucu
        P(838, 935, 62), P(862, 962, 57),
        V(878.9, 988, 6),                   # ondeki ayagin topugu
        P(922, 988, 0), P(933, 979, -90), P(915, 959, -157), P(897, 956, 180),
        P(866, 930, -114), P(846, 880, -108), P(837, 826, -88),
        P(868, 755, -50), P(880, 741, -48), P(911, 701, -61), P(923, 656, -90),
        P(916, 611, -105), P(909, 575, -91), P(919, 539, -56), P(953, 513, -24),
        P(975, 505, -18), P(990, 500, -30), P(1002, 484, -74),
        K(1006, 458, -86, -150),            # burun
        P(982, 449, -168), P(955, 437, -153),
        K(911, 425, -170, -117.2, nxt="line"),   # on kulak: duz on kenar
        K(884, 373, -117.2, 106),           # on kulak ucu
        K(872, 430, 97, -117.6, nxt="line"),     # iki kulak arasi; arka kulagin duz kenari
        K(837, 363, -117.6, 117),           # arka kulak ucu
        P(819, 400, 111), P(809, 436, 98), P(808, 454, 84), P(812, 472, 70),
        P(819.5, 490, 88),                  # ense girintisi
        P(808, 526, 106), P(797, 562, 108), P(780, 598, 125), P(764, 616, 139),
        P(657, 644, 180, nxt=("circ", (657.0, 938.0), 0)),   # sirt ve kalca: tek cember
        P(380.73, 837.45, 110), P(370, 885, 90),
        K(376, 940, 80, 0, nxt="line"),     # kuyruk altinda gizli kapanis (tamamen kuyrugun icinde)
    ]
    if not sade:
        return nodes
    # Kucuk boy: uyluk kesigi, dirsek kesigi ve on bacak arasi bosluk kapatilir.
    def idx(x, y):
        return next(i for i, n in enumerate(nodes) if n["p"] == (x, y))
    a, b = idx(650, 861), idx(708, 816)          # uyluk kesigi
    nodes[a + 1:b] = [K(667, 846, -50, -40)]
    a, b = idx(718, 808), idx(756.4, 844)        # dirsek kesigi
    nodes[a + 1:b] = [K(734, 796, -45, 75)]
    a, b = idx(858, 988), idx(922, 988)          # on bacak arasi bosluk
    nodes[a + 1:b] = []
    return nodes


def build(sade=False):
    geo = tail_geometry()
    H = (355 + 40 * math.cos(math.radians(27)), 912 + 40 * math.sin(math.radians(27)))
    if sade:
        pieces = tail_pieces(geo, {"H": H}, rings=[geo["rings"][1]], colors=["turuncu", "krem"])
    else:
        pieces = tail_pieces(geo, {"H": H})
    # A: kuyruk alt kivriminin arka ayak cizgisiyle kesistigi centik ucu.
    A = None
    heel_dir = hv(-62)
    for s in pieces[0]["segs"]:
        if s["t"] != "A":
            continue
        # Dogru: p = V + t*heel_dir, V topuk; cember ile kesisim.
        Vh = HEEL
        f = v_sub(Vh, s["c"])
        b = 2 * dot(f, heel_dir)
        cc = dot(f, f) - s["r"] ** 2
        disc = b * b - 4 * cc
        if disc < 0:
            continue
        for t in ((-b - math.sqrt(disc)) / 2, (-b + math.sqrt(disc)) / 2):
            p = v_add(Vh, v_mul(heel_dir, t))
            if 900 < p[1] < 960 and 440 < p[0] < 500:
                a0, a1, ap = ang(v_sub(s["p0"], s["c"])), ang(v_sub(s["p1"], s["c"])), ang(v_sub(p, s["c"]))
                lo, hi = (a0, a1) if s["sweep"] else (a1, a0)
                if (ap - lo) % 360 <= (hi - lo) % 360:
                    A = p
    assert A, "centik noktasi bulunamadi"
    bsegs, bk = chain(body_nodes(A, sade), closed=True, name="govde")
    body = {"ad": "govde", "renk": "turuncu", "segs": bsegs, "kinks": bk}
    return geo, pieces, body, A


def star_geo(st=None):
    """Yildiz olculeri: ic kose uzakligi v ve bel (merkezden ic yaya uzaklik)."""
    st = st or PRM["yildiz"]
    tb = math.tan(math.radians(st["uc_yari_aci"]))
    v = math.sqrt(2) * st["s"] * tb / (1 + tb)          # uc kenari ic koseye bu acida varir
    wedge = 90 + 2 * st["uc_yari_aci"]                 # ic kosedeki bos kama acisi
    waist = v + st["ic_r"] / math.sin(math.radians(wedge / 2)) - st["ic_r"]
    return st, v, waist


def star_segs(st=None):
    """Dort uclu yildiz: duz kenarli kollar, sivri uclar, ic koseler ic_r ile yuvarlatilir."""
    st, v, _ = star_geo(st)
    c = st["c"]
    nodes = []
    for q in range(4):                       # sag, alt, sol, ust (ekranda saat yonu)
        a = 90 * q
        nodes.append(V(*v_add(c, v_mul(hv(a), st["s"])), 0))
        nodes.append(V(*v_add(c, v_mul(hv(a + 45), v)), st["ic_r"]))
    segs, _ = chain(nodes, closed=True, name="yildiz")
    return reverse_segs(segs)               # govdeyle ayni donus yonu


def reverse_segs(segs):
    """Kapali zincirin yonunu cevirir (yaylarin sweep bayragi da doner)."""
    out = []
    for sg in reversed(segs):
        r = dict(sg)
        r["p0"], r["p1"] = sg["p1"], sg["p0"]
        r["h0"], r["h1"] = sg["h1"] + 180, sg["h0"] + 180
        if sg["t"] == "A":
            r["sweep"] = 1 - sg["sweep"]
        out.append(r)
    return out


def star_d(st=None):
    return d_of(star_segs(st)), None


def eye_d():
    e = PRM["goz"]
    L, h = e["yari_boy"], e["yari_en"]
    Re = (L * L + h * h) / (2 * h)
    c = e["c"]
    u = hv(e["aci"])
    p1 = v_add(c, v_mul(u, L))
    p2 = v_sub(c, v_mul(u, L))
    d = (f"M{p1[0]:.2f} {p1[1]:.2f} A{Re:.2f} {Re:.2f} 0 0 1 {p2[0]:.2f} {p2[1]:.2f} "
         f"A{Re:.2f} {Re:.2f} 0 0 1 {p1[0]:.2f} {p1[1]:.2f}Z")
    return d, {"Re": Re}


# ---------------------------------------------------------------- cikti yardimcilari


def sample(seg, n=24):
    """Parcayi kirik cizgiye cevirir (sinir ve alan hesaplari icin)."""
    if seg["t"] == "L":
        return [seg["p0"], seg["p1"]]
    c, r = seg["c"], seg["r"]
    a0, a1 = ang(v_sub(seg["p0"], c)), ang(v_sub(seg["p1"], c))
    d = (a1 - a0) % 360 if seg["sweep"] else -((a0 - a1) % 360)
    return [on_circle(c, r, a0 + d * k / n) for k in range(n + 1)]


def poly(segs):
    pts = []
    for sg in segs:
        pts += sample(sg)[:-1]
    return pts


def signed_area(pts):
    return 0.5 * sum(pts[i][0] * pts[i - 1][1] - pts[i - 1][0] * pts[i][1] for i in range(len(pts)))


def mark_parts(sade=False):
    """Logonun tum parcalari: (ad, rol, d). Rol renk eslemesinde kullanilir."""
    geo, pieces, body, A = build(sade)
    st_segs = star_segs(PRM["kucuk_boy_yildiz"] if sade else None)
    sd = d_of(st_segs)
    ed, _ = eye_d()
    parts = [("govde", "turuncu", d_of(body["segs"]), body["segs"])]
    for pc in pieces:
        parts.append((pc["ad"], pc["renk"], d_of(pc["segs"]), pc["segs"]))
    parts.append(("yildiz", "krem", sd, st_segs))
    if not sade:
        parts.append(("goz", "goz", ed, None))
    return geo, pieces, body, A, parts


def bounds(parts):
    xs, ys = [], []
    for _, _, _, segs in parts:
        if segs:
            for p in poly(segs):
                xs.append(p[0]); ys.append(p[1])
    st = PRM["yildiz"]
    xs += [st["c"][0] - st["s"], st["c"][0] + st["s"]]
    ys += [st["c"][1] - st["s"], st["c"][1] + st["s"]]
    return min(xs), min(ys), max(xs), max(ys)


def reversed_eye_d():
    e = PRM["goz"]
    L, h = e["yari_boy"], e["yari_en"]
    Re = (L * L + h * h) / (2 * h)
    u = hv(e["aci"])
    p1, p2 = v_add(e["c"], v_mul(u, L)), v_sub(e["c"], v_mul(u, L))
    return (f"M{p1[0]:.2f} {p1[1]:.2f} A{Re:.2f} {Re:.2f} 0 0 0 {p2[0]:.2f} {p2[1]:.2f} "
            f"A{Re:.2f} {Re:.2f} 0 0 0 {p1[0]:.2f} {p1[1]:.2f}Z")


def mark_group(parts, palette, mono=None):
    """Logo gruplari. mono verilirse tek renkli tek yol; goz bosluk olarak oyulur."""
    if mono:
        ds = [d for ad, _, d, _ in parts if ad != "goz"]
        # Goz, govdenin tersi yonde cizilir; nonzero kuralinda gercek bosluk olur.
        if any(ad == "goz" for ad, _, _, _ in parts):
            ds.append(reversed_eye_d() if GOZ_YONU > 0 else eye_d()[0])
        return f'<path fill="{mono}" fill-rule="nonzero" d="{" ".join(ds)}"/>'
    out = []
    for ad, rol, d, _ in parts:
        col = palette["krem"] if rol == "goz" else palette[rol]
        out.append(f'<path id="{ad}" fill="{col}" d="{d}"/>')
    return "".join(out)


GOZ_YONU = 1


def svg_doc(w, h, vb, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb}" '
            f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n')


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def main(out):
    global GOZ_YONU
    os.makedirs(out, exist_ok=True)
    geo, pieces, body, A, parts = mark_parts()
    # Yon kontrolu: govde ve kuyruk parcalari ayni yonde olmali (birlesim icin).
    areas = {ad: signed_area(poly(sg)) for ad, _, _, sg in parts if sg}
    signs = {ad: (a > 0) for ad, a in areas.items()}
    assert len(set(signs.values())) == 1, ("yon uyumsuz", areas)
    GOZ_YONU = 1 if list(signs.values())[0] is False else -1
    for kk in body["kinks"] + pieces[0]["kinks"]:
        print("bilincli kose/gizli gecis:", kk[0], [round(v, 1) for v in kk[2]])
    x0, y0, x1, y1 = bounds(parts)
    X = PRM["g"]                      # modul: ortak kesik genisligi
    pad = 4 * X
    vb = (x0 - pad, y0 - pad, (x1 - x0) + 2 * pad, (y1 - y0) + 2 * pad)
    vbs = " ".join(f"{v:.1f}" for v in vb)
    col = PRM["renk"]
    pal_koyu = {"turuncu": col["turuncu"], "krem": col["krem"]}
    pal_acik = {"turuncu": col["turuncu"], "krem": col["lacivert"]}
    W = 1024
    H = round(W * vb[3] / vb[2])
    files = {
        "uzay-kedisi-renkli.svg": svg_doc(W, H, vbs, mark_group(parts, pal_koyu), "Uzay Kedisi logosu"),
        "uzay-kedisi-acik-zemin.svg": svg_doc(W, H, vbs, mark_group(parts, pal_acik), "Uzay Kedisi logosu"),
        "uzay-kedisi-tek-renk-beyaz.svg": svg_doc(W, H, vbs, mark_group(parts, None, "#FFFFFF"), "Uzay Kedisi logosu"),
        "uzay-kedisi-tek-renk-lacivert.svg": svg_doc(W, H, vbs, mark_group(parts, None, col["lacivert"]), "Uzay Kedisi logosu"),
    }
    # Uygulama ikonu: lacivert yuvarlak kare, logo genisligin %70'i, sinir kutusu ortada.
    S = 1024
    sc = 0.70 * S / max(x1 - x0, y1 - y0)
    tx = S / 2 - sc * (x0 + x1) / 2
    ty = S / 2 - sc * (y0 + y1) / 2
    icon = (f'<rect width="{S}" height="{S}" rx="{0.225 * S:.0f}" fill="{col["lacivert"]}"/>'
            f'<g transform="translate({tx:.2f} {ty:.2f}) scale({sc:.5f})">{mark_group(parts, pal_koyu)}</g>')
    files["uzay-kedisi-uygulama-ikonu.svg"] = svg_doc(S, S, f"0 0 {S} {S}", icon, "Uzay Kedisi uygulama ikonu")
    # Kucuk boy ikonu (favicon): sade geometri, logo kutunun %84'u.
    _, _, sbody, _, sparts = mark_parts(sade=True)
    sx0, sy0, sx1, sy1 = bounds(sparts)
    ssc = 0.84 * S / max(sx1 - sx0, sy1 - sy0)
    stx = S / 2 - ssc * (sx0 + sx1) / 2
    sty = S / 2 - ssc * (sy0 + sy1) / 2
    sicon = (f'<rect width="{S}" height="{S}" rx="{0.225 * S:.0f}" fill="{col["lacivert"]}"/>'
             f'<g transform="translate({stx:.2f} {sty:.2f}) scale({ssc:.5f})">{mark_group(sparts, pal_koyu)}</g>')
    files["uzay-kedisi-kucuk-boy-ikon.svg"] = svg_doc(S, S, f"0 0 {S} {S}", sicon, "Uzay Kedisi kucuk boy ikon")
    print("kucuk boy parca sayisi", {ad: len(sg) for ad, _, _, sg in sparts if sg})
    for name, text in files.items():
        write(os.path.join(out, name), text)
    # Karsilastirma icin orijinal tuval koordinatinda kopya.
    os.makedirs(os.path.join(out, "kontrol"), exist_ok=True)
    write(os.path.join(out, "kontrol", "karsilastirma-1254.svg"),
          svg_doc(1254, 1254, "0 0 1254 1254", mark_group(parts, pal_koyu), "karsilastirma"))
    # Parametreler ve yay tablosu: yeniden kurulum ve denetim icin.
    arcs = []
    for ad, _, _, sg in parts:
        for s_ in sg or []:
            if s_["t"] == "A":
                arcs.append({"parca": ad, "merkez": [round(s_["c"][0], 2), round(s_["c"][1], 2)], "r": round(s_["r"], 2)})
    meta = {"parametreler": PRM, "modul_x": X, "sinir_kutusu": [round(v, 2) for v in (x0, y0, x1, y1)],
            "uc_noktasi_T": [round(v, 2) for v in geo["T"]], "uc_cemberi": [round(v, 2) for v in geo["Cot"]],
            "centik_A": [round(v, 2) for v in A],
            "halka_merkezleri": [[round(v, 2) for v in r["Q"]] for r in geo["rings"]],
            "parca_sayisi": {ad: len(sg) for ad, _, _, sg in parts if sg}, "yaylar": arcs}
    write(os.path.join(out, "parametreler.json"), json.dumps(meta, ensure_ascii=False, indent=1))
    print("sinir kutusu", [round(v, 1) for v in (x0, y0, x1, y1)], "genislik", round(x1 - x0, 1), "yukseklik", round(y1 - y0, 1))
    print("parca sayisi", meta["parca_sayisi"])
    write_sheet(out, geo, parts, (x0, y0, x1, y1))
    return geo, parts, (x0, y0, x1, y1)


def write_sheet(out, geo, parts, bb):
    """Yapim cizimi: ayni parcalar, gercek yapi cemberleri, kilavuz cizgiler ve olculer."""
    x0, y0, x1, y1 = bb
    X = PRM["g"]
    k = PRM["kuyruk"]
    gri, koyu, vurgu = "#B7B2A8", "#4A5064", "#D2602A"
    o = []
    o.append('<defs><pattern id="tarama" width="7" height="7" patternUnits="userSpaceOnUse" '
             'patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="#C9C4BA" stroke-width="2.2"/>'
             '</pattern><clipPath id="kirp"><rect x="40" y="60" width="1440" height="1110"/></clipPath></defs>')
    o.append('<rect x="40" y="60" width="1440" height="1110" fill="#F4F2EE"/>')

    def t(x, y, s_, size=15, fill=koyu, anchor="start", w=400):
        return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="Segoe UI, Arial, sans-serif" font-size="{size}" '
                f'font-weight="{w}" fill="{fill}" text-anchor="{anchor}" paint-order="stroke" stroke="#F4F2EE" '
                f'stroke-width="4" stroke-linejoin="round">{s_}</text>')

    def line(a, b, c=gri, w=1, dash=""):
        return (f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{c}" '
                f'stroke-width="{w}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")

    def circ(c, r, col=koyu, w=1, dash="5 5"):
        return (f'<circle cx="{c[0]:.2f}" cy="{c[1]:.2f}" r="{r:.2f}" fill="none" stroke="{col}" '
                f'stroke-width="{w}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")

    def cross(c, col=koyu):
        return line((c[0] - 7, c[1]), (c[0] + 7, c[1]), col, 1.2) + line((c[0], c[1] - 7), (c[0], c[1] + 7), col, 1.2)

    # Kilavuz cizgiler: gercek uc noktalar ve eksenler.
    st = PRM["yildiz"]
    guides = [((60, y0), (1290, y0), f"kuyruk üstü"), ((60, 363), (1290, 363), "kulak ucu"),
              ((60, y1), (1290, y1), "zemin"), ((x0, 150), (x0, 1080), ""), ((x1, 150), (x1, 1080), ""),
              ((420, st["c"][1]), (780, st["c"][1]), ""), ((st["c"][0], 330), (st["c"][0], 580), "")]
    for a, b, lab in guides:
        o.append(line(a, b, "#D8D3C9", 1))
        if lab:
            o.append(t(1296, a[1] + 5, lab, 13, "#8B8F9A"))
    # Logo: once kalin kontur, sonra duz dolgu (ic ve gizli cizgileri ortter), en ustte tarama.
    for ad, _, d, _ in parts:
        o.append(f'<path d="{d}" fill="none" stroke="#6E7487" stroke-width="2.6"/>')
    for ad, _, d, _ in parts:
        o.append(f'<path d="{d}" fill="#ECE8E0"/>')
    for ad, _, d, _ in parts:
        o.append(f'<path d="{d}" fill="url(#tarama)"/>')
    # Yapi cemberleri.
    Co, Ci, Cot = k["Co"], k["Ci"], geo["Cot"]
    o.append('<g clip-path="url(#kirp)">')
    o.append(circ(Co[:2], Co[2], koyu, 1.1))
    o.append(cross(Co[:2]))
    pc = on_circle(Co, Co[2], -24)
    o.append(t(pc[0] + 10, pc[1], f"Co  R {Co[2]:g}", 14, koyu, w=600))
    o.append(t(Co[0] + 9, Co[1] - 9, "Co", 11, koyu, w=600))
    o.append(circ(Ci[:2], Ci[2], koyu, 1.1))
    o.append(cross(Ci[:2]))
    pc = on_circle(Ci, Ci[2], -12)
    o.append(t(pc[0] + 10, pc[1] + 4, f"Ci  R {Ci[2]:g}", 14, koyu, w=600))
    o.append(t(Ci[0] + 9, Ci[1] + 18, "Ci", 11, koyu, w=600))
    o.append(circ(Cot[:2], Cot[2], vurgu, 1.1))
    o.append(cross(Cot[:2], vurgu))
    o.append(t(640, 578, f"Uç çemberi R {Cot[2]:.1f}", 12, vurgu, w=600))
    o.append(t(640, 594, f"Co'ya {k['theta_t']:g}°'de içten teğet", 12, vurgu))
    rump = (657.0, 938.0, 294.0)
    o.append(circ(rump[:2], rump[2], koyu, 1.1))
    o.append(cross(rump[:2]))
    o.append(t(928, 1080, "Sırt–kalça R 294", 14, koyu, w=600))
    o.append("</g>")
    for r in geo["rings"]:
        o.append(circ(r["Q"], r["r0"], vurgu, 0.9, "3 3"))
        o.append(circ(r["Q"], r["r1"], vurgu, 0.9, "3 3"))
        o.append(f'<circle cx="{r["Q"][0]:.2f}" cy="{r["Q"][1]:.2f}" r="3" fill="{vurgu}"/>')
    o.append(t(905, 196, f"Halka kesikleri: R {k['halka_r']:g} / R {k['halka_r'] + X:g}", 13, vurgu, w=600))
    o.append(t(905, 213, "aynı merkezli yay çifti; aralık = 1x", 12, vurgu))
    T = geo["T"]
    o.append(f'<circle cx="{T[0]:.2f}" cy="{T[1]:.2f}" r="4" fill="{vurgu}"/>')
    o.append(t(T[0] + 12, T[1] + 6, "T: uç noktası (Ci ile uç çemberinin kesişimi)", 12, vurgu))
    # Yildiz ve goz cemberleri.
    ssg = star_segs()
    _, sv, swaist = star_geo()
    for sg_ in ssg:
        if sg_["t"] == "A":
            o.append(circ(sg_["c"], sg_["r"], "#8B8F9A", 0.8, "3 3"))
    for q in range(4):                        # duz kenarlarin uzantisi: uc -> ic kose
        tip = v_add(st["c"], v_mul(hv(90 * q), st["s"]))
        for a2 in (90 * q + 45, 90 * q - 45):
            o.append(line(tip, v_add(st["c"], v_mul(hv(a2), sv)), "#B5B0A6", 0.8, "2 3"))
    o.append(t(380, 578, f"Yıldız: düz kenarlı 4 kol, iç köşe R {st['ic_r']:g}", 12, koyu, w=600))
    o.append(t(380, 594, f"uç {st['s']:g}, uç açısı {2 * st['uc_yari_aci']:g}°, bel {swaist:.1f}", 12, koyu))
    e = PRM["goz"]
    _, em = eye_d()
    nrm = hv(e["aci"] + 90)
    for sg in (1, -1):
        cc = v_add(e["c"], v_mul(nrm, sg * (em["Re"] - e["yari_en"])))
        o.append(circ(cc, em["Re"], "#8B8F9A", 0.7, "2 3"))
    o.append(t(1030, 470, f"Göz: iki çember, R {em['Re']:.1f}", 12, koyu))
    # Parca birlesim noktalari: teget gecis (nokta) ve bilincli kose (elmas).
    polys = {ad: poly(sg) for ad, _, _, sg in parts if sg}

    def inside(pt, pts):
        c_ = False
        for i_ in range(len(pts)):
            (xa, ya), (xb, yb_) = pts[i_ - 1], pts[i_]
            if (ya > pt[1]) != (yb_ > pt[1]) and pt[0] < xa + (pt[1] - ya) * (xb - xa) / (yb_ - ya):
                c_ = not c_
        return c_

    for ad, _, _, segs in parts:
        if not segs:
            continue
        for a_, b_ in zip(segs, segs[1:] + segs[:1]):
            pnt = b_["p0"]
            if any(inside(pnt, pp) for n_, pp in polys.items() if n_ != ad):
                continue   # baska parcanin icinde kalan gizli gecis
            if abs(wrap(a_["h1"] - b_["h0"])) > 1.0:
                o.append(f'<rect x="{pnt[0] - 3.2:.2f}" y="{pnt[1] - 3.2:.2f}" width="6.4" height="6.4" '
                         f'transform="rotate(45 {pnt[0]:.2f} {pnt[1]:.2f})" fill="{koyu}"/>')
            else:
                o.append(f'<circle cx="{pnt[0]:.2f}" cy="{pnt[1]:.2f}" r="1.9" fill="{koyu}"/>')
    # Olculer.
    yb = y1 + 50
    o.append(line((x0, yb), (x1, yb), koyu, 1))
    o.append(line((x0, yb - 8), (x0, yb + 8), koyu, 1) + line((x1, yb - 8), (x1, yb + 8), koyu, 1))
    o.append(t((x0 + x1) / 2, yb - 8, f"{x1 - x0:.0f} birim = {(x1 - x0) / X:.1f}x", 14, koyu, "middle", 600))
    xr = x1 + 70
    o.append(line((xr, y0), (xr, y1), koyu, 1))
    o.append(line((xr - 8, y0), (xr + 8, y0), koyu, 1) + line((xr - 8, y1), (xr + 8, y1), koyu, 1))
    ym = (y0 + y1) / 2
    o.append(f'<text x="{xr + 18}" y="{ym:.1f}" font-family="Segoe UI, Arial, sans-serif" font-size="14" '
             f'font-weight="600" fill="{koyu}" transform="rotate(90 {xr + 18} {ym:.1f})" text-anchor="middle">'
             f'{y1 - y0:.1f} birim = {(y1 - y0) / X:.1f}x</text>')
    # Baslik ve aciklama.
    o.append(t(70, 102, "Uzay Kedisi · yapım çizimi", 24, "#1B2236", w=700))
    o.append(t(70, 128, f"x = {X:g} birim: halka kesiği genişliği (bu çalışmada tanımlandı). Koruma boşluğu her yanda 4x.", 14, koyu))
    n_govde = next(len(p_[3]) for p_ in parts if p_[0] == "govde")
    leg = [("Kesikli çember", "kenarı üreten yapı çemberi"), ("Nokta", "teğet geçiş (G1)"),
           ("Elmas", "bilinçli köşe: kulak ucu, burun, kesik uçları"),
           ("Gövde", f"{n_govde} teğet yay ve doğru; tam tablo parametreler.json dosyasında")]
    yy = 1098
    o.append(f'<rect x="58" y="{yy - 18}" width="470" height="{18 * len(leg) + 8}" fill="#F4F2EE" opacity="0.94"/>')
    for a_, b_ in leg:
        o.append(t(70, yy, f'<tspan font-weight="700">{a_}:</tspan> {b_}', 13, koyu))
        yy += 18
    svg = svg_doc(1440, 1110, "40 60 1440 1110", "".join(o), "Uzay Kedisi yapim cizimi")
    write(os.path.join(out, "yapim-cizimi.svg"), svg)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "logo")
