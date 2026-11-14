"""Tests unitaires des métriques sur de petits cas synthétiques."""

import math

import numpy as np
import pytest

from eval.formats import image_stem, transform_element
from eval.metrics import (
    corner_error,
    dilate,
    equipment_breakdown,
    greedy_match,
    mask_iou,
    match_kind,
    normalize_text,
    polygon_centroid,
    rasterize_routes,
    rasterize_walls,
    route_iou,
    scale_error,
    text_score,
    wall_mask_score,
    wall_score,
)

SIZE = (300, 400)  # diagonale = 500 → tolérance par défaut 7.5 px


def exit_at(x, y):
    return {"kind": "emergencyExit", "position": [x, y]}


def test_perfect_match():
    pts = [(10, 10), (100, 100), (200, 50)]
    r = greedy_match(pts, pts, tol=1.0)
    assert (r.tp, r.fp, r.fn) == (3, 0, 0)
    assert r.precision == r.recall == r.f1 == 1.0


def test_one_false_positive():
    gt = [exit_at(10, 10), exit_at(100, 100)]
    pred = [*gt, exit_at(250, 300)]
    r, _, _ = match_kind(pred, gt, "emergencyExit", SIZE)
    assert (r.tp, r.fp, r.fn) == (2, 1, 0)
    assert r.precision == pytest.approx(2 / 3)
    assert r.recall == 1.0


def test_one_false_negative():
    gt = [exit_at(10, 10), exit_at(100, 100)]
    r, _, _ = match_kind(gt[:1], gt, "emergencyExit", SIZE)
    assert (r.tp, r.fp, r.fn) == (1, 0, 1)
    assert r.f1 == pytest.approx(2 / 3)


def test_tolerance_edge():
    gt = [exit_at(100, 100)]
    # tolérance = 0.015 × 500 = 7.5 px
    inside, _, _ = match_kind([exit_at(107.4, 100)], gt, "emergencyExit", SIZE)
    outside, _, _ = match_kind([exit_at(107.6, 100)], gt, "emergencyExit", SIZE)
    assert inside.tp == 1
    assert outside.tp == 0 and outside.fp == 1 and outside.fn == 1


def test_one_to_one_matching():
    # Deux prédictions proches d'une seule GT : une seule est VP.
    r = greedy_match([(0, 0), (1, 0)], [(0.5, 0)], tol=2)
    assert (r.tp, r.fp, r.fn) == (1, 1, 0)


def test_empty_sets():
    r = greedy_match([], [], tol=1)
    assert r.precision is None and r.recall is None and r.f1 is None


def test_stair_uses_centroid():
    square = [[0, 0], [20, 0], [20, 20], [0, 20]]
    assert polygon_centroid(square) == pytest.approx((10, 10))
    gt = [{"kind": "stair", "polygon": square}]
    pred = [{"kind": "stair", "polygon": [[2, 2], [22, 2], [22, 22], [2, 22]]}]
    r, _, _ = match_kind(pred, gt, "stair", SIZE)
    assert r.tp == 1


def test_equipment_type_accuracy():
    gt = [
        {"kind": "equipment", "equipmentType": "fireExtinguisher", "position": [10, 10]},
        {"kind": "equipment", "equipmentType": "manualCallPoint", "position": [100, 100]},
    ]
    pred = [
        {"kind": "equipment", "equipmentType": "fireExtinguisher", "position": [11, 10]},
        {"kind": "equipment", "equipmentType": "fireExtinguisher", "position": [100, 101]},
    ]
    overall, _, _ = match_kind(pred, gt, "equipment", SIZE)
    assert overall.tp == 2
    b = equipment_breakdown(pred, gt, SIZE)
    assert b.matched == 2 and b.type_correct == 1 and b.type_accuracy == 0.5
    assert b.per_type["fireExtinguisher"].tp == 1
    assert b.per_type["fireExtinguisher"].fp == 1
    assert b.per_type["manualCallPoint"].fn == 1


def test_wall_mask_and_tolerance():
    gt_wall = {"kind": "wall", "points": [[10, 50], [90, 50]], "thickness": 3}
    gt = rasterize_walls([gt_wall], (100, 100))
    assert gt.shape == (100, 100)
    assert gt[50, 50] and not gt[10, 50]
    perfect = wall_mask_score(gt, gt)
    assert perfect.precision == perfect.recall == 1.0
    # Décalage de 2 px : dans la tolérance de 3 px.
    shifted = {**gt_wall, "points": [[10, 52], [90, 52]]}
    s = wall_score([shifted], [gt_wall], (100, 100))
    assert s.precision == 1.0 and s.recall == 1.0
    # Décalage de 20 px : hors tolérance.
    far = {**gt_wall, "points": [[10, 80], [90, 80]]}
    s = wall_score([far], [gt_wall], (100, 100))
    assert s.precision == 0.0 and s.recall == 0.0


def test_dilate_disk():
    m = np.zeros((9, 9), dtype=bool)
    m[4, 4] = True
    d = dilate(m, 2)
    assert d[4, 6] and d[2, 4] and not d[2, 2]
    assert d.sum() == 13


def test_iou():
    a = np.zeros((10, 10), dtype=bool)
    b = np.zeros((10, 10), dtype=bool)
    a[:, :6] = True
    b[:, 4:] = True
    assert mask_iou(a, b).iou == pytest.approx(20 / 100)


def test_route_iou_polygon_and_path():
    poly = {"kind": "evacuationRoute", "polygon": [[0, 0], [50, 0], [50, 99], [0, 99]]}
    s = route_iou([poly], [poly], (100, 100))
    assert s.iou == 1.0
    path = {"kind": "evacuationRoute", "path": [[10, 50], [90, 50]]}
    mask = rasterize_routes([path], (100, 100))
    assert mask[50, 50] and not mask[10, 50]
    assert route_iou([], [], (100, 100)).iou is None


def test_normalize_text():
    assert normalize_text("Bureau  Direction") == "bureau direction"
    assert normalize_text("Salle d'Été — N°2104 !") == "salle d ete n 2104"
    assert normalize_text("ÉLÉVATEUR") == "elevateur"


def test_text_score():
    gt = [
        {"kind": "label", "text": "Salle de réunion"},
        {"kind": "room", "name": "Bureau 12"},
    ]
    pred = [{"kind": "label", "text": "salle reunion"}, {"kind": "label", "text": "bureau x"}]
    s = text_score(pred, gt)
    assert (s.pred_words, s.gt_words, s.common) == (4, 5, 3)
    assert s.precision == 0.75 and s.recall == 0.6


def test_scale_error():
    assert scale_error(0.022, "scaleBar", 0.02) == pytest.approx(0.1)
    assert scale_error(0.02, "provisional", 0.02) is None
    assert scale_error(None, "manual", 0.02) is None


def test_corner_error():
    gt = [[0, 0], [10, 0], [10, 10], [0, 10]]
    pred = [[3, 4], [10, 0], [10, 10], [0, 10]]
    assert corner_error(pred, gt) == pytest.approx(5 / 4)
    assert corner_error(None, gt) is None


def test_transform_element_and_stem():
    wall = {"kind": "wall", "points": [[1, 2], [3, 4]], "thickness": 0.2}
    out = transform_element(wall, 10, 10)
    assert out["points"] == [[10, 20], [30, 40]]
    assert out["thickness"] == pytest.approx(2.0)
    assert wall["points"] == [[1, 2], [3, 4]]  # original intact
    assert image_stem("plans/R.jpg") == "R"
    assert image_stem("plans\\IMG_01.png") == "IMG_01"
    assert math.isclose(transform_element({"position": [1, 1]}, 2, 3)["position"][1], 3)
