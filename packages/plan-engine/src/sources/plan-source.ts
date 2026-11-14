/**
 * Enrichissement EN LIGNE (optionnel) : interface de plug-in pour récupérer
 * des données externes quand le réseau est disponible.
 *
 * Implémentations prévues après la démo :
 *  - OpenStreetMap via Overpass (Simple Indoor Tagging, emprise du bâtiment) ;
 *  - IGN BD TOPO / RNB (emprise, hauteur) ;
 *  - plans ETARE des SDIS (si partenariat).
 * Pour l'instant : uniquement l'interface et une implémentation factice.
 */
import type { Point } from "@reperage/plan-schema";

export type BuildingQuery = {
  address?: string;
  /** WGS84 [longitude, latitude] si connu. */
  location?: [number, number];
  name?: string;
};

export type FootprintResult = {
  /** Emprise au sol en WGS84 [lon, lat]. */
  footprint: [number, number][];
  heightMeters?: number;
  levels?: number;
  attribution: string;
};

export type IndoorResult = {
  levelRef: string;
  /** Éléments intérieurs en repère local (mètres), à fusionner après validation humaine. */
  rooms: { name?: string; polygon: Point[] }[];
  attribution: string;
};

export interface PlanSource {
  readonly id: string;
  /** Nom affiché (français). */
  readonly label: string;
  /** Licence des données renvoyées (ex. ODbL pour OSM). */
  readonly license: string;
  /** La source est-elle joignable maintenant ? (réseau, quota…) */
  isAvailable(signal?: AbortSignal): Promise<boolean>;
  getFootprint(query: BuildingQuery, signal?: AbortSignal): Promise<FootprintResult | null>;
  getIndoor?(query: BuildingQuery, signal?: AbortSignal): Promise<IndoorResult[]>;
}

/** Implémentation factice pour la démo et les tests (aucun appel réseau). */
export class MockPlanSource implements PlanSource {
  readonly id = "mock";
  readonly label = "Source de démonstration (factice)";
  readonly license = "CC0";

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async getFootprint(query: BuildingQuery): Promise<FootprintResult | null> {
    if (!query.address && !query.location) return null;
    const [lon, lat] = query.location ?? [-0.4, 44.9];
    const d = 0.0003;
    return {
      footprint: [
        [lon - d, lat - d],
        [lon + d, lat - d],
        [lon + d, lat + d],
        [lon - d, lat + d],
      ],
      heightMeters: 9,
      levels: 3,
      attribution: "Données fictives",
    };
  }

  async getIndoor(): Promise<IndoorResult[]> {
    return [];
  }
}

/** Registre des sources : l'application interroge uniquement celles disponibles. */
export class PlanSourceRegistry {
  private readonly sources = new Map<string, PlanSource>();

  register(source: PlanSource): void {
    this.sources.set(source.id, source);
  }

  list(): PlanSource[] {
    return [...this.sources.values()];
  }

  async available(signal?: AbortSignal): Promise<PlanSource[]> {
    const checks = await Promise.all(
      this.list().map(async (s) => ((await s.isAvailable(signal).catch(() => false)) ? s : null)),
    );
    return checks.filter((s): s is PlanSource => s !== null);
  }
}
