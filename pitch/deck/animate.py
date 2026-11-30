"""Add slide transitions and object animations to the deck built by build_deck.js.

pptxgenjs can't write animations, so this step edits the slide XML directly:
  * transitions: Morph (the radar motif glides between slides) and PowerPoint 2010+ effects
    (Fly Through, Gallery, Ripple, Conveyor, Prism, Reveal, Window, Vortex), each wrapped in
    mc:AlternateContent with a plain Fade fallback for older viewers;
  * object animations: entrance effects (fade, float, rise, fly, zoom, wipe) that play
    automatically with staggered delays when the slide appears, plus emphasis effects
    (a radar sweep that spins forever, pulses on the headline numbers).

    python animate.py            # reads build/deck_static.pptx + build/anims.json
                                 # writes ../MidsemRadar_Pitch.pptx
"""
from __future__ import annotations

import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "build" / "deck_static.pptx"
SPEC = HERE / "build" / "anims.json"
OUT = HERE.parent / "MidsemRadar_Pitch.pptx"

P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main"
P159 = "http://schemas.microsoft.com/office/powerpoint/2015/09/main"
MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"


# ------------------------------------------------------------------ transitions
def transition_xml(t: dict) -> str:
    kind = t.get("type", "fade")
    if kind == "fade":
        thru = ' thruBlk="1"' if t.get("thruBlk") else ""
        return f'<p:transition spd="slow"><p:fade{thru}/></p:transition>'
    fallback = '<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback>'
    if kind == "morph":
        return (f'<mc:AlternateContent xmlns:mc="{MC}">'
                f'<mc:Choice xmlns:p159="{P159}" Requires="p159">'
                f'<p:transition xmlns:p14="{P14}" spd="slow" p14:dur="1500"><p159:morph option="byObject"/></p:transition>'
                f'</mc:Choice>{fallback}</mc:AlternateContent>')
    attrs = {"flythrough": ' dir="in"', "gallery": ' dir="l"', "ripple": ' dir="center"', "conveyor": ' dir="l"',
             "prism": ' dir="l"', "reveal": ' dir="l"', "window": ' dir="vert"', "vortex": ' dir="r"'}[kind]
    dur = {"vortex": 2400, "ripple": 1600, "flythrough": 1200}.get(kind, 1400)
    return (f'<mc:AlternateContent xmlns:mc="{MC}">'
            f'<mc:Choice xmlns:p14="{P14}" Requires="p14">'
            f'<p:transition spd="slow" p14:dur="{dur}"><p14:{kind}{attrs}/></p:transition>'
            f'</mc:Choice>{fallback}</mc:AlternateContent>')


# ------------------------------------------------------------------ effect builders
class Ids:
    def __init__(self, start: int):
        self.n = start

    def __call__(self) -> int:
        self.n += 1
        return self.n


def tgt(spid: str) -> str:
    return f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'


def b_set_visible(ids, spid) -> str:
    return (f'<p:set><p:cBhvr><p:cTn id="{ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
            f'{tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
            f'<p:to><p:strVal val="visible"/></p:to></p:set>')


def b_effect(ids, spid, dur, flt) -> str:
    return (f'<p:animEffect transition="in" filter="{flt}"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>{tgt(spid)}'
            f'</p:cBhvr></p:animEffect>')


def b_anim(ids, spid, dur, attr, frm, to, decel=False) -> str:
    accel = ' decel="100000"' if decel else ""
    return (f'<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">'
            f'<p:cTn id="{ids()}" dur="{dur}" fill="hold"{accel}/>{tgt(spid)}'
            f'<p:attrNameLst><p:attrName>{attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>'
            f'<p:tav tm="0"><p:val><p:strVal val="{frm}"/></p:val></p:tav>'
            f'<p:tav tm="100000"><p:val><p:strVal val="{to}"/></p:val></p:tav></p:tavLst></p:anim>')


# fx -> (presetClass, presetID, presetSubtype, behaviours builder)
def effect(fx, ids, spid, dur):
    v = lambda: b_set_visible(ids, spid)
    if fx == "fade":
        return "entr", 10, 0, v() + b_effect(ids, spid, dur, "fade")
    if fx in ("float", "rise"):
        off = "0.05" if fx == "float" else "0.08"
        return "entr", 42, 0, (v() + b_effect(ids, spid, dur, "fade")
                               + b_anim(ids, spid, dur, "ppt_y", f"#ppt_y+{off}", "#ppt_y", decel=True))
    if fx == "fly":
        return "entr", 2, 4, v() + b_anim(ids, spid, dur, "ppt_y", "1+#ppt_h/2", "#ppt_y", decel=True)
    if fx == "fly_down":
        return "entr", 2, 1, v() + b_anim(ids, spid, dur, "ppt_y", "0-#ppt_h/2", "#ppt_y", decel=True)
    if fx == "fly_left":
        return "entr", 2, 8, v() + b_anim(ids, spid, dur, "ppt_x", "0-#ppt_w/2", "#ppt_x", decel=True)
    if fx == "fly_right":
        return "entr", 2, 2, v() + b_anim(ids, spid, dur, "ppt_x", "1+#ppt_w/2", "#ppt_x", decel=True)
    if fx == "zoom":
        return "entr", 53, 16, (v() + b_effect(ids, spid, dur, "fade")
                                + b_anim(ids, spid, dur, "ppt_w", "0", "#ppt_w", decel=True)
                                + b_anim(ids, spid, dur, "ppt_h", "0", "#ppt_h", decel=True))
    if fx == "wipe":
        return "entr", 22, 8, v() + b_effect(ids, spid, dur, "wipe(left)")
    if fx == "wipe_up":
        return "entr", 22, 4, v() + b_effect(ids, spid, dur, "wipe(down)")
    if fx == "spin":
        return "emph", 8, 0, (f'<p:animRot by="21600000"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}" fill="hold"/>'
                              f'{tgt(spid)}<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>')
    if fx == "pulse":
        return "emph", 6, 0, (f'<p:animScale><p:cBhvr><p:cTn id="{ids()}" dur="{dur}" autoRev="1" fill="hold"/>'
                              f'{tgt(spid)}</p:cBhvr><p:by x="110000" y="110000"/></p:animScale>')
    raise ValueError(f"unknown effect {fx}")


def timing_xml(anims: list[dict], shapes: dict[str, tuple[str, str]]) -> str:
    ids = Ids(4)
    pars, bld = [], {}
    for a in sorted(anims, key=lambda a: a["delay"]):
        if a["name"] not in shapes:
            raise KeyError(f"no shape named {a['name']!r}")
        spid, kind = shapes[a["name"]]
        par_id = ids()
        cls, pid, sub, behaviours = effect(a["fx"], ids, spid, a["dur"])
        grp = a.get("grp", 1 if cls == "emph" else 0)
        repeat = ' repeatCount="indefinite"' if a.get("repeat") == "indefinite" else ""
        pars.append(
            f'<p:par><p:cTn id="{par_id}" presetID="{pid}" presetClass="{cls}" presetSubtype="{sub}"{repeat} '
            f'fill="hold" grpId="{grp}" nodeType="withEffect"><p:stCondLst><p:cond delay="{a["delay"]}"/></p:stCondLst>'
            f'<p:childTnLst>{behaviours}</p:childTnLst></p:cTn></p:par>')
        if kind == "sp":
            bld[(spid, grp)] = f'<p:bldP spid="{spid}" grpId="{grp}" animBg="1"/>'
        elif kind == "graphicFrame":
            bld[(spid, grp)] = f'<p:bldGraphic spid="{spid}" grpId="{grp}"><p:bldAsOne/></p:bldGraphic>'
    seq = (
        '<p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
        '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
        '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>'
        '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
        '<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        + "".join(pars) +
        '</p:childTnLst></p:cTn></p:par>'
        '</p:childTnLst></p:cTn></p:par>'
        '</p:childTnLst></p:cTn>'
        '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
        '</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>')
    bld_xml = f"<p:bldLst>{''.join(bld.values())}</p:bldLst>" if bld else ""
    return f"<p:timing>{seq}{bld_xml}</p:timing>"


# ------------------------------------------------------------------ slide XML plumbing
SHAPE_RE = re.compile(r"<p:(sp|pic|graphicFrame)>.*?</p:\1>", re.S)
NVPR_RE = re.compile(r'<p:cNvPr id="(\d+)" name="([^"]*)"')


def shape_map(xml: str) -> dict[str, tuple[str, str]]:
    out = {}
    for m in SHAPE_RE.finditer(xml):
        nv = NVPR_RE.search(m.group(0))
        if nv:
            name = nv.group(2).replace("&amp;", "&")
            out.setdefault(name, (nv.group(1), m.group(1)))
    return out


def main() -> None:
    spec = json.loads(SPEC.read_text(encoding="utf-8"))
    tmp = HERE / "build" / "unpacked"
    if tmp.exists():
        shutil.rmtree(tmp)
    with zipfile.ZipFile(SRC) as z:
        z.extractall(tmp)
        order = z.namelist()

    total = 0
    for n, s in spec.items():
        f = tmp / "ppt" / "slides" / f"slide{n}.xml"
        xml = f.read_text(encoding="utf-8")
        assert "<p:timing" not in xml and "<p:transition" not in xml, f"slide {n} already animated"
        shapes = shape_map(xml)
        extra = transition_xml(s["transition"]) + (timing_xml(s["anims"], shapes) if s["anims"] else "")
        xml, k = re.subn(r"(</p:clrMapOvr>)", lambda m: m.group(1) + extra, xml, count=1)
        if k != 1:  # no clrMapOvr: put it right after cSld
            xml, k = re.subn(r"(</p:cSld>)", lambda m: m.group(1) + extra, xml, count=1)
        assert k == 1, f"could not place timing on slide {n}"
        f.write_text(xml, encoding="utf-8")
        total += len(s["anims"])
        print(f"slide {n:>2}: {s['transition']['type']:<10} {len(s['anims']):>3} animations")

    if OUT.exists():
        OUT.unlink()
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for name in order:  # keep [Content_Types].xml first, as written by pptxgenjs
            p = tmp / name
            if p.is_file():
                z.write(p, name)
    shutil.rmtree(tmp)
    print(f"wrote {OUT} ({total} animations)")


if __name__ == "__main__":
    sys.exit(main())
