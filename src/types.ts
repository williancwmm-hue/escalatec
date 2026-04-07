export type Shift = 'Matutino' | 'Vespertino' | 'Noturno';

export interface Professional {
  id: string;
  name: string;
  role: string;
  color: string;
  availableDays?: number[]; // 0-6 (Sunday-Saturday)
  availableShifts?: Shift[];
}

export interface Sector {
  id: string;
  name: string;
}

export interface ScheduleEntry {
  id: string;
  professionalId: string;
  sectorId: string;
  date: string; // ISO string YYYY-MM-DD
  shift: Shift;
}

export interface AppData {
  professionals: Professional[];
  sectors: Sector[];
  entries: ScheduleEntry[];
}
