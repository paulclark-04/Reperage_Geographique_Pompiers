"""Test de bout en bout de ``eval.evaluate`` sur un répertoire temporaire."""

import json
from datetime import datetime

from eval.evaluate import main

NOW = datetime(2026, 11, 15, 10, 30)
MPP = 0.02  # 1 px = 2 cm


def base(kind, **kw):
    return {"id": f"{kind}-{len(kw)}", "kind": kind, "confidence": 1, "status": "manual",
            "source": "manual", **kw}  # fmt: skip


def annotation(width=1000, height=500):
    """Annotation minimale (coordonnées en mètres)."""
    m = MPP
    elements = [
        base("wall", points=[[100 * m, 100 * m], [900 * m, 100 * m]], thickness=6 * m),
        base("emergencyExit", position=[500 * m, 100 * m]),
        base("equipment", equipmentType="fireExtinguisher", position=[200 * m, 300 * m]),
        base("label", position=[300 * m, 300 * m], text="Salle de réunion"),
        base("evacuationRoute", path=[[100 * m, 250 * m], [900 * m, 250 * m]]),
    ]
    return {
        "schemaVersion": "0.1.0",
        "id": "b1",
        "name": "Test",
        "levels": [
            {
                "id": "l0",
                "label": "RDC",
                "order": 0,
                "source": {
                    "imageId": "img",
                    "fileName": "plans/T.jpg",
                    "width": 4000,
                    "height": 3000,
                    "corners": [[100, 100], [3900, 100], [3900, 2900], [100, 2900]],
                    "homography": [1, 0, 0, 0, 1, 0, 0, 0, 1],
                    "rectifiedWidth": width,
                    "rectifiedHeight": height,
                },
                "scale": {"metersPerPixel": MPP, "method": "scaleBar", "uncertainty": 0.05},
                "elements": elements,
            }
        ],
        "layers": [],
        "metadata": {"createdAt": "", "updatedAt": "", "version": 0, "status": "draft"},
    }


def prediction(width=1000, height=500, total=1234.5):
    """Prédiction en px redressés : mêmes éléments + 1 faux positif."""
    elements = [
        base("wall", points=[[100, 101], [900, 101]], thickness=6),
        base("emergencyExit", position=[502, 100]),
        base("emergencyExit", position=[800, 400]),  # FP
        base("equipment", equipmentType="fireExtinguisher", position=[200, 300]),
        base("label", position=[300, 300], text="salle reunion"),
        base("evacuationRoute", path=[[100, 250], [900, 250]]),
    ]
    return {
        "image": "plans/T.jpg",
        "engineVersion": "0.1.0",
        "createdAt": "2026-11-15T10:00:00.000Z",
        "source": {"width": 4000, "height": 3000},
        "corners": [[103, 104], [3900, 100], [3900, 2900], [100, 2900]],
        "usedAnnotationGeometry": False,
        "rectified": {"width": width, "height": height},
        "homography": [1, 0, 0, 0, 1, 0, 0, 0, 1],
        "scale": {"metersPerPixel": 0.022, "method": "doorWidth", "uncertainty": 0.2},
        "timings": [{"step": "decode", "ms": 120.5}, {"step": "rectify", "ms": 40.2}],
        "totalMs": total,
        "elements": elements,
    }


def setup_dirs(tmp_path, ann=True, pred_kw=None):
    a, p, o = tmp_path / "ann", tmp_path / "pred", tmp_path / "out"
    a.mkdir()
    p.mkdir()
    if ann:
        (a / "T.json").write_text(json.dumps(annotation()), encoding="utf-8")
    (p / "T.json").write_text(json.dumps(prediction(**(pred_kw or {}))), encoding="utf-8")
    return ["--annotations", str(a), "--predictions", str(p), "--out", str(o)], o


def test_end_to_end(tmp_path):
    args, out = setup_dirs(tmp_path)
    assert main(args, now=NOW) == 0
    dated = out / "rapport-2026-11-15-1030.md"
    assert dated.is_file()
    latest = (out / "latest.md").read_text(encoding="utf-8")
    assert latest == dated.read_text(encoding="utf-8")
    assert "Résumé par image" in latest
    # Issues : 1 VP, 1 FP → P = 50 %, R = 100 %.
    assert "| Issues de secours | 1 | 1 | 0 | 50.0 % | 100.0 % | 66.7 % |" in latest
    assert "| Matériel | 1 | 0 | 0 | 100.0 % | 100.0 % | 100.0 % |" in latest
    assert "| Murs — précision pixel | 100.0 % |" in latest
    assert "| OCR — rappel mots | 66.7 % |" in latest  # salle, reunion / salle, de, reunion
    assert "10.0 %" in latest  # erreur d'échelle 0.022 vs 0.02
    assert "decode" in latest and "1234.5" in latest
    assert "Avertissements" not in latest


def test_rescaled_prediction_warns(tmp_path):
    # Prédiction 2× plus petite : coordonnées et échelle ramenées à l'annotation.
    args, out = setup_dirs(tmp_path)
    pred = prediction(width=500, height=250)
    for e in pred["elements"]:
        for k in ("position",):
            if k in e:
                e[k] = [v / 2 for v in e[k]]
        for k in ("points", "path"):
            if k in e:
                e[k] = [[x / 2, y / 2] for x, y in e[k]]
        if "thickness" in e:
            e["thickness"] /= 2
    pred["scale"]["metersPerPixel"] = 0.044
    (tmp_path / "pred" / "T.json").write_text(json.dumps(pred), encoding="utf-8")
    assert main(args, now=NOW) == 0
    latest = (out / "latest.md").read_text(encoding="utf-8")
    assert "taille redressée différente" in latest
    assert "| Issues de secours | 1 | 1 | 0 |" in latest
    assert "Échelle — erreur relative moyenne | 10.0 %" in latest


def test_without_annotation_and_slow(tmp_path):
    args, out = setup_dirs(tmp_path, ann=False, pred_kw={"total": 75_000})
    assert main(args, now=NOW) == 0
    latest = (out / "latest.md").read_text(encoding="utf-8")
    assert "pas de vérité terrain" in latest
    assert "MAXIMUM DÉPASSÉ" in latest
    assert "Agrégat" not in latest


def test_empty_predictions(tmp_path, capsys):
    (tmp_path / "pred").mkdir()
    code = main(["--predictions", str(tmp_path / "pred"), "--out", str(tmp_path / "out")])
    assert code == 0
    assert "Aucune prédiction" in capsys.readouterr().out
    assert not (tmp_path / "out").exists()
