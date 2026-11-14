"""Chargement des annotations (plan-schema v0.1.0) et des prédictions du moteur.

Toutes les géométries sont ramenées dans le repère de l'image redressée de
l'annotation, en pixels (x vers la droite, y vers le bas).

- Annotation : coordonnées en mètres = px redressés × metersPerPixel → on divise
  par metersPerPixel.
- Prédiction : coordonnées déjà en px redressés ; si la taille redressée diffère
  de celle de l'annotation, on les met à l'échelle proportionnellement.
"""

from __future__ import annotations

import copy
import json
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Any

# Champs ponctuels / polylignes / polygones des éléments (cf. packages/plan-schema).
_POINT_FIELDS = ("position",)
_POINT_LIST_FIELDS = ("points", "polygon", "path")
# Longueurs scalaires (mètres côté annotation, px côté prédiction).
_LENGTH_FIELDS = ("thickness", "width", "height")


@dataclass
class Prediction:
    """Sortie du moteur pour une image."""

    path: Path
    stem: str
    image: str
    engine_version: str
    created_at: str
    rectified_size: tuple[int, int] | None
    corners: list[list[float]] | None
    used_annotation_geometry: bool
    meters_per_pixel: float | None
    scale_method: str | None
    timings: list[dict[str, Any]]
    total_ms: float | None
    elements: list[dict[str, Any]]


@dataclass
class GroundTruth:
    """Niveau annoté, géométrie convertie en px de l'image redressée."""

    path: Path
    stem: str
    rectified_size: tuple[int, int] | None
    meters_per_pixel: float
    scale_method: str | None
    corners: list[list[float]] | None
    elements: list[dict[str, Any]]
    warnings: list[str] = field(default_factory=list)


def image_stem(file_name: str) -> str:
    """Radical du nom de fichier image (``plans/R.jpg`` → ``R``), séparateurs / ou \\."""
    return PurePosixPath(file_name.replace("\\", "/")).stem


def transform_element(element: dict[str, Any], sx: float, sy: float) -> dict[str, Any]:
    """Copie d'un élément avec ses coordonnées multipliées par (sx, sy).

    Les longueurs scalaires (épaisseur, largeur, hauteur) sont multipliées par la
    moyenne géométrique des deux facteurs.
    """
    out = copy.deepcopy(element)
    for key in _POINT_FIELDS:
        if key in out and out[key] is not None:
            x, y = out[key]
            out[key] = [x * sx, y * sy]
    for key in _POINT_LIST_FIELDS:
        if key in out and out[key] is not None:
            out[key] = [[x * sx, y * sy] for x, y in out[key]]
    s = (abs(sx * sy)) ** 0.5
    for key in _LENGTH_FIELDS:
        if isinstance(out.get(key), int | float):
            out[key] = out[key] * s
    return out


def load_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as fh:
        return json.load(fh)


def load_prediction(path: Path) -> Prediction:
    """Lit un fichier ``data/predictions/<stem>.json``."""
    data = load_json(path)
    rect = data.get("rectified") or {}
    rect_size = (int(rect["width"]), int(rect["height"])) if "width" in rect else None
    scale = data.get("scale") or {}
    image = data.get("image") or path.name
    return Prediction(
        path=path,
        stem=path.stem,
        image=image,
        engine_version=str(data.get("engineVersion", "inconnue")),
        created_at=str(data.get("createdAt", "")),
        rectified_size=rect_size,
        corners=data.get("corners"),
        used_annotation_geometry=bool(data.get("usedAnnotationGeometry", False)),
        meters_per_pixel=scale.get("metersPerPixel"),
        scale_method=scale.get("method"),
        timings=list(data.get("timings") or []),
        total_ms=data.get("totalMs"),
        elements=list(data.get("elements") or []),
    )


def select_level(building: dict[str, Any], stem: str) -> dict[str, Any] | None:
    """Niveau dont ``source.fileName`` a le radical ``stem``, sinon le premier."""
    levels = building.get("levels") or []
    for level in levels:
        file_name = (level.get("source") or {}).get("fileName")
        if file_name and image_stem(file_name) == stem:
            return level
    return levels[0] if levels else None


def load_ground_truth(path: Path, stem: str | None = None) -> GroundTruth | None:
    """Lit une annotation ``Building`` et convertit le niveau retenu en px redressés."""
    building = load_json(path)
    stem = stem or path.stem
    level = select_level(building, stem)
    if level is None:
        return None
    warnings: list[str] = []
    scale = level.get("scale") or {}
    mpp = float(scale.get("metersPerPixel") or 0.0)
    if mpp <= 0:
        raise ValueError(f"{path.name} : metersPerPixel absent ou nul")
    source = level.get("source") or {}
    rect_size = None
    if "rectifiedWidth" in source and "rectifiedHeight" in source:
        rect_size = (int(source["rectifiedWidth"]), int(source["rectifiedHeight"]))
    else:
        warnings.append(
            f"Annotation {path.name} : `source` absent, taille redressée de la prédiction utilisée."
        )
    inv = 1.0 / mpp
    elements = [transform_element(e, inv, inv) for e in level.get("elements") or []]
    return GroundTruth(
        path=path,
        stem=stem,
        rectified_size=rect_size,
        meters_per_pixel=mpp,
        scale_method=scale.get("method"),
        corners=source.get("corners"),
        elements=elements,
        warnings=warnings,
    )


def align_prediction(pred: Prediction, gt: GroundTruth) -> tuple[list[dict[str, Any]], list[str]]:
    """Ramène les éléments prédits dans l'espace px de l'annotation.

    Renvoie (éléments, avertissements). Si les tailles redressées diffèrent, mise à
    l'échelle proportionnelle par axe.
    """
    warnings: list[str] = []
    if gt.rectified_size is None or pred.rectified_size is None:
        return pred.elements, warnings
    pw, ph = pred.rectified_size
    aw, ah = gt.rectified_size
    if (pw, ph) == (aw, ah):
        return pred.elements, warnings
    sx, sy = aw / pw, ah / ph
    warnings.append(
        f"{pred.stem} : taille redressée différente (prédiction {pw}×{ph}, annotation {aw}×{ah})"
        f" — coordonnées prédites mises à l'échelle (×{sx:.3f}, ×{sy:.3f})."
    )
    return [transform_element(e, sx, sy) for e in pred.elements], warnings


def prediction_mpp_in_gt_space(pred: Prediction, gt: GroundTruth) -> float | None:
    """metersPerPixel prédit exprimé dans l'espace px de l'annotation."""
    if pred.meters_per_pixel is None:
        return None
    mpp = float(pred.meters_per_pixel)
    if gt.rectified_size and pred.rectified_size:
        pw, ph = pred.rectified_size
        aw, ah = gt.rectified_size
        # 1 px annotation = (pw/aw) px prédiction (moyenne géométrique des axes).
        mpp *= ((pw / aw) * (ph / ah)) ** 0.5
    return mpp
