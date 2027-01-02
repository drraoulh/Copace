export type RecordType = 'producer' | 'plot' | 'family' | 'worker' | 'purchase' | 'lot' | 'child' | 'action' | 'training' | 'advance' | 'stock' | 'inspection' | 'correction';
export type Values = Record<string, unknown>;

/**
 * draft    : jamais enregistrée, incomplète
 * pending  : enregistrée, en attente d'envoi
 * synced   : identique au serveur
 * error    : refusée par le serveur
 * conflict : un collègue a modifié la même fiche entre-temps
 */
export type Status = 'draft' | 'pending' | 'synced' | 'error' | 'conflict';

export type RemoteCopy = { data: Values; version: number; deleted: boolean };

export type Rec = {
  id: string;
  type: RecordType;
  parentId: string | null;
  /** Dernière version validée par l'agent ; null tant que la fiche est un brouillon. */
  data: Values | null;
  /** Saisie en cours, sauvegardée à chaque frappe. */
  draft: Values | null;
  status: Status;
  error: string | null;
  deleted: boolean;
  /** Version serveur sur laquelle se base `data` ; 0 si jamais envoyée. */
  serverVersion: number;
  /** Version du serveur reçue pendant que la fiche locale avait des modifications. */
  remote: RemoteCopy | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

export type Role = 'agent' | 'superviseur' | 'admin';
export type Profile = { id: string; name: string; role: Role; sectors: string[]; demo: boolean };

export type LatLng = { lat: number; lng: number; acc?: number | null };
export type GpsValue = LatLng & { alt?: number | null; at: string; source?: 'saisie' };
export type PolygonValue = {
  points: LatLng[];
  areaHa: number;
  perimeterM: number;
  /** « saisie » : points tapés depuis un GPS de terrain. Sinon, GPS du téléphone. */
  method: 'marche' | 'points' | 'saisie';
  at: string;
};
export type PhotoValue = { file: string; remotePath?: string };
export type SignatureValue = { paths: string[]; width: number; height: number; at: string };
